"""Alumni Network, Cohort Migration, Event RSVP & NAAC 5.4 Export Service."""
from __future__ import annotations

import io
from datetime import date
from typing import Any

from openpyxl import Workbook
from openpyxl.styles import Alignment, Font, PatternFill
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.enums import SurveyKind
from app.models import Program, Regulation, Student, Survey
from app.models.alumni import (
    AlumniContribution,
    AlumniEvent,
    AlumniEventRegistration,
    AlumniProfile,
)
from app.tenancy import require_owned, scoped


async def migrate_cohort_to_alumni(
    session: AsyncSession,
    tenant_id: int,
    regulation_id: int,
    graduation_year: int,
    chapter: str | None = None,
) -> dict[str, Any]:
    """Idempotently migrate graduated students from a Regulation cohort into AlumniProfile."""
    reg = await require_owned(session, Regulation, regulation_id, tenant_id)
    prog = await session.get(Program, reg.program_id)
    prog_label = f"{prog.degree + ' ' if prog and prog.degree else ''}{prog.name if prog else reg.code}".strip()

    students = (
        await session.execute(
            scoped(select(Student), Student, tenant_id).where(Student.regulation_id == reg.id)
        )
    ).scalars().all()

    existing_stu_ids = set(
        (
            await session.execute(
                scoped(select(AlumniProfile.student_id), AlumniProfile, tenant_id).where(
                    AlumniProfile.student_id.is_not(None)
                )
            )
        ).scalars().all()
    )

    migrated = 0
    skipped = 0
    created_ids: list[int] = []
    for st in students:
        if st.id in existing_stu_ids:
            skipped += 1
            continue
        prof = AlumniProfile(
            tenant_id=tenant_id,
            student_id=st.id,
            roll_no=st.roll_no,
            full_name=st.name,
            email=st.email,
            phone=st.phone,
            graduation_year=graduation_year,
            program_or_grade=prog_label,
            chapter=chapter,
            is_verified=True,
        )
        session.add(prof)
        await session.flush()
        created_ids.append(prof.id)
        migrated += 1

    if migrated:
        await session.commit()
    return {
        "regulation_code": reg.code,
        "program_label": prog_label,
        "migrated_count": migrated,
        "skipped_existing_count": skipped,
        "created_ids": created_ids,
    }


async def rsvp_alumni_event(
    session: AsyncSession,
    tenant_id: int,
    event: AlumniEvent,
    alumni: AlumniProfile,
    rsvp_status: str = "GOING",
    notes: str | None = None,
) -> AlumniEventRegistration:
    st_val = rsvp_status.upper().strip()
    reg = (
        await session.execute(
            scoped(select(AlumniEventRegistration), AlumniEventRegistration, tenant_id).where(
                AlumniEventRegistration.event_id == event.id,
                AlumniEventRegistration.alumni_id == alumni.id,
            )
        )
    ).scalar_one_or_none()

    if reg is None:
        reg = AlumniEventRegistration(
            tenant_id=tenant_id,
            event_id=event.id,
            alumni_id=alumni.id,
            rsvp_status=st_val,
            notes=notes,
        )
        session.add(reg)
    else:
        reg.rsvp_status = st_val
        reg.notes = notes
    await session.commit()
    await session.refresh(reg)
    return reg


async def get_alumni_analytics(session: AsyncSession, tenant_id: int) -> dict[str, Any]:
    profiles = (await session.execute(scoped(select(AlumniProfile), AlumniProfile, tenant_id))).scalars().all()
    events = (await session.execute(scoped(select(AlumniEvent), AlumniEvent, tenant_id))).scalars().all()
    contribs = (await session.execute(scoped(select(AlumniContribution), AlumniContribution, tenant_id))).scalars().all()
    alumni_surveys = (
        await session.execute(
            scoped(select(func.count(Survey.id)), Survey, tenant_id).where(Survey.kind == SurveyKind.ALUMNI)
        )
    ).scalar_one()

    chapters = {p.chapter for p in profiles if p.chapter}
    return {
        "total_alumni": len(profiles),
        "verified_alumni": sum(1 for p in profiles if p.is_verified),
        "mentor_volunteers": sum(1 for p in profiles if p.is_mentor_volunteer),
        "referral_volunteers": sum(1 for p in profiles if p.referral_open),
        "total_chapters": len(chapters),
        "upcoming_events": sum(1 for e in events if e.status == "UPCOMING"),
        "total_contributions": len(contribs),
        "total_endowment_amount": round(sum(c.amount_value for c in contribs), 2),
        "alumni_surveys_count": alumni_surveys,
    }


def build_naac_metric_54_excel_bytes(
    college_name: str,
    profiles: list[AlumniProfile],
    contribs: list[AlumniContribution],
    events: list[AlumniEvent],
) -> bytes:
    """Build multi-sheet NAAC Criterion 5.4 Alumni Engagement & Endowment Workbook."""
    wb = Workbook()
    header_fill = PatternFill(start_color="312E81", end_color="312E81", fill_type="solid")
    header_font = Font(color="FFFFFF", bold=True, size=11)

    def _style_sheet(ws, title_text: str, headers: list[str], widths: list[int]) -> None:
        ws["A1"] = f"{college_name} — {title_text}"
        ws["A1"].font = Font(bold=True, size=13, color="1E1B4B")
        ws.append([])
        ws.append(headers)
        for idx in range(1, len(headers) + 1):
            c = ws.cell(row=3, column=idx)
            c.fill = header_fill
            c.font = header_font
            c.alignment = Alignment(horizontal="center")
        for idx, w in enumerate(widths, start=1):
            ws.column_dimensions[chr(64 + idx)].width = w

    by_id = {p.id: p for p in profiles}

    ws_dir = wb.active
    ws_dir.title = "5.4.1 Alumni Directory"
    _style_sheet(
        ws_dir,
        "NAAC 5.4 Alumni Association Directory",
        ["Batch", "Roll No", "Full Name", "Program/Class", "Company", "Designation", "City", "Chapter", "Higher Studies", "Mentor Volunteer"],
        [10, 14, 24, 22, 22, 20, 16, 18, 26, 16],
    )
    for p in profiles:
        ws_dir.append([
            p.graduation_year, p.roll_no or "", p.full_name, p.program_or_grade or "",
            p.current_company or "", p.designation or "", p.city or "", p.chapter or "",
            p.higher_studies or "", "Yes" if p.is_mentor_volunteer else "No",
        ])

    ws_c = wb.create_sheet("5.4.2 Contributions")
    _style_sheet(
        ws_c,
        "NAAC 5.4.2 Alumni Contributions & Endowments",
        ["Date", "Academic Year", "Alumnus Name", "Contribution Type", "Title / Details", "Value (₹)", "Remarks"],
        [14, 14, 24, 22, 32, 16, 28],
    )
    for c in contribs:
        alm = by_id.get(c.alumni_id)
        ws_c.append([
            c.contribution_date.isoformat(), c.academic_year,
            alm.full_name if alm else "", c.contribution_type,
            c.title, c.amount_value, c.remarks or "",
        ])

    ws_ev = wb.create_sheet("Alumni Events & Talks")
    _style_sheet(
        ws_ev,
        "Alumni Chapter Meets, Career Talks & Heritage Events",
        ["Date", "Event Type", "Title", "Chapter", "Location / Link", "Status", "RSVPs"],
        [14, 20, 32, 18, 28, 14, 10],
    )
    for ev in events:
        ws_ev.append([
            ev.event_date.isoformat(), ev.event_type, ev.title,
            ev.chapter or "All", ev.location_or_link, ev.status, len(ev.registrations or []),
        ])

    buf = io.BytesIO()
    wb.save(buf)
    return buf.getvalue()

