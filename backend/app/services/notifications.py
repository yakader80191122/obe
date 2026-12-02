"""Transactional Notifications Engine (SMTP + Outbox Log Fallback)."""
from __future__ import annotations

import asyncio
from email.message import EmailMessage
import smtplib

from sqlalchemy.ext.asyncio import AsyncSession

from app.config import get_settings
from app.models.saas import NotificationLog


def _smtp_send_sync(
    *,
    host: str,
    port: int,
    user: str | None,
    password: str | None,
    from_email: str,
    recipient: str,
    subject: str,
    body: str,
) -> None:
    msg = EmailMessage()
    msg["From"] = from_email
    msg["To"] = recipient
    msg["Subject"] = subject
    msg.set_content(body)

    with smtplib.SMTP(host, port, timeout=5) as server:
        server.starttls()
        if user and password:
            server.login(user, password)
        server.send_message(msg)


async def send_notification(
    session: AsyncSession,
    *,
    recipient: str,
    subject: str,
    body: str,
    college_id: int | None = None,
    channel: str = "EMAIL",
    commit: bool = False,
) -> NotificationLog:
    """Deliver email via configured SMTP or record gracefully in NotificationLog outbox."""
    settings = get_settings()
    delivery_status = "LOGGED"
    provider_message = "SMTP not configured; captured in NotificationLog outbox"

    if channel.upper() == "EMAIL" and settings.smtp_host:
        try:
            await asyncio.to_thread(
                _smtp_send_sync,
                host=settings.smtp_host,
                port=settings.smtp_port,
                user=settings.smtp_user,
                password=settings.smtp_password,
                from_email=settings.smtp_from_email,
                recipient=recipient,
                subject=subject,
                body=body,
            )
            delivery_status = "SENT"
            provider_message = f"Delivered via {settings.smtp_host}:{settings.smtp_port}"
        except Exception as exc:
            delivery_status = "FAILED"
            provider_message = f"SMTP error: {str(exc)[:180]}"

    log = NotificationLog(
        college_id=college_id,
        channel=channel.upper(),
        recipient=recipient.strip()[:255],
        subject=subject.strip()[:255],
        body_preview=body[:1000],
        delivery_status=delivery_status,
        provider_message=provider_message,
    )
    session.add(log)
    await session.flush()
    if commit:
        await session.commit()
        await session.refresh(log)
    return log
