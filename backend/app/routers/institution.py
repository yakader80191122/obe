"""Universal Institution Config & Dynamic Role Builder (RBAC) Router.

Endpoints:
1. GET  /institution/presets - Preview School, Arts & Science, Engineering, and University templates
2. GET  /institution/config  - Fetch active tenant institution config (terminology, flags, custom fields)
3. PUT  /institution/config  - Update institution type, labels, module flags, or custom student fields
4. GET  /institution/permissions - List full granular RBAC permission catalog
5. GET  /institution/roles   - List tenant dynamic roles with assigned user counts
6. POST /institution/roles   - Create a custom dynamic role
7. PUT  /institution/roles/{role_id} - Update dynamic role name/scope/permissions
8. DELETE /institution/roles/{role_id} - Delete custom dynamic role
9. POST /institution/roles/seed-presets - Seed recommended roles for School or College
10. POST /institution/users/{user_id}/assign-role - Bind user to a custom dynamic role (or clear to legacy)
"""
from __future__ import annotations

from copy import deepcopy
from typing import Any
from fastapi import APIRouter, Depends, HTTPException, Query, status
from pydantic import BaseModel, Field
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.auth import get_current_user
from app.db import get_session
from app.enums import Role
from app.models import Department, Student, User
from app.models.institution import TenantInstitutionConfig, TenantRole, UserRoleAssignment
from app.schemas.org import InstitutionConfigUpdateIn
from app.services.institution import (
    INSTITUTION_PRESETS,
    PERMISSIONS_CATALOG,
    apply_institution_config_updates,
    get_or_create_institution_config,
    seed_recommended_roles,
    serialize_institution_config,
)
from app.tenancy import get_tenant_id, require_owned, require_permission, require_roles, scoped

router = APIRouter(prefix="/institution", tags=["institution"])


class TenantRoleIn(BaseModel):
    code: str = Field(..., min_length=2, max_length=60)
    display_name: str = Field(..., min_length=2, max_length=120)
    description: str | None = Field(default=None, max_length=255)
    portal_scope: str = Field(default="CUSTOM_STAFF")
    permissions: list[str] = Field(default_factory=list)


class TenantRoleUpdateIn(BaseModel):
    display_name: str | None = Field(default=None, min_length=2, max_length=120)
    description: str | None = Field(default=None, max_length=255)
    portal_scope: str | None = None
    permissions: list[str] | None = None


class AssignUserRoleIn(BaseModel):
    tenant_role_id: int | None = None
    department_id: int | None = None
    linked_student_id: int | None = None


@router.get("/presets")
async def list_institution_presets(
    _: User = Depends(get_current_user),
):
    """Return available institution templates (School K-12, Arts & Science, Engineering, University)."""
    return [
        {
            "institution_type": key,
            "label": val["label"],
            "description": val["description"],
            "terminology": val["terminology"],
            "enabled_modules": val["enabled_modules"],
            "student_custom_fields": val["student_custom_fields"],
            "portal_settings": val["portal_settings"],
        }
        for key, val in INSTITUTION_PRESETS.items()
    ]


@router.get("/config")
async def get_institution_config(
    tenant_id: int = Depends(get_tenant_id),
    session: AsyncSession = Depends(get_session),
    _: User = Depends(get_current_user),
):
    """Return active dynamic configuration for the caller's school/college tenant."""
    cfg = await get_or_create_institution_config(session, tenant_id)
    return serialize_institution_config(cfg)


@router.put("/config")
async def update_institution_config(
    body: InstitutionConfigUpdateIn,
    tenant_id: int = Depends(get_tenant_id),
    session: AsyncSession = Depends(get_session),
    caller: User = Depends(require_permission("institution.config.manage")),
):
    """Update tenant terminology, student custom fields, and portal preferences.

    Changing Institution Mode or licensed modules is restricted to Platform Super Admin.
    """
    if caller.role != Role.SUPER_ADMIN and (
        body.institution_type is not None or body.enabled_modules is not None
    ):
        raise HTTPException(
            status.HTTP_403_FORBIDDEN,
            "Only Super Admin can change Institution Mode or licensed modules.",
        )

    cfg = await get_or_create_institution_config(session, tenant_id)
    try:
        apply_institution_config_updates(
            cfg,
            institution_type=body.institution_type,
            apply_preset_defaults=body.apply_preset_defaults,
            terminology=body.terminology,
            enabled_modules=body.enabled_modules,
            student_custom_fields=body.student_custom_fields,
            portal_settings=body.portal_settings,
        )
    except ValueError as exc:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, str(exc)) from exc

    await session.commit()
    await session.refresh(cfg)
    return serialize_institution_config(cfg)


@router.get("/permissions")
async def list_permissions_catalog(
    _: User = Depends(require_roles(Role.IQAC, Role.HOD, perm="institution.roles.manage")),
):
    """Return full list of granular module permissions for Role Builder UI."""
    return PERMISSIONS_CATALOG


@router.get("/roles")
async def list_tenant_roles(
    tenant_id: int = Depends(get_tenant_id),
    session: AsyncSession = Depends(get_session),
    _: User = Depends(require_roles(Role.IQAC, Role.HOD, perm="institution.roles.manage")),
):
    """List all custom dynamic roles configured in this institution."""
    roles = (
        await session.execute(
            scoped(select(TenantRole), TenantRole, tenant_id).order_by(TenantRole.id)
        )
    ).scalars().all()

    counts_res = await session.execute(
        scoped(
            select(UserRoleAssignment.tenant_role_id, func.count(UserRoleAssignment.id)),
            UserRoleAssignment,
            tenant_id,
        ).group_by(UserRoleAssignment.tenant_role_id)
    )
    count_map = {row[0]: row[1] for row in counts_res.all()}

    return [
        {
            "id": r.id,
            "code": r.code,
            "display_name": r.display_name,
            "description": r.description,
            "portal_scope": r.portal_scope,
            "is_system": r.is_system,
            "permissions": list(r.permissions or []),
            "assigned_users_count": count_map.get(r.id, 0),
        }
        for r in roles
    ]


@router.post("/roles", status_code=status.HTTP_201_CREATED)
async def create_tenant_role(
    body: TenantRoleIn,
    tenant_id: int = Depends(get_tenant_id),
    session: AsyncSession = Depends(get_session),
    _: User = Depends(require_permission("institution.roles.manage")),
):
    """Create a dynamic custom role with selected module permissions."""
    valid_scopes = {"ADMIN", "FACULTY", "CUSTOM_STAFF", "STUDENT", "PARENT"}
    if body.portal_scope not in valid_scopes:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, "Invalid portal_scope")

    clean_code = body.code.strip().upper().replace(" ", "_")
    dup = (
        await session.execute(
            scoped(select(TenantRole), TenantRole, tenant_id).where(TenantRole.code == clean_code)
        )
    ).scalar_one_or_none()
    if dup is not None:
        raise HTTPException(status.HTTP_409_CONFLICT, f"Role code '{clean_code}' already exists")

    role_obj = TenantRole(
        tenant_id=tenant_id,
        code=clean_code,
        display_name=body.display_name.strip(),
        description=body.description,
        portal_scope=body.portal_scope,
        is_system=False,
        permissions=body.permissions,
    )
    session.add(role_obj)
    await session.commit()
    await session.refresh(role_obj)
    return {
        "id": role_obj.id,
        "code": role_obj.code,
        "display_name": role_obj.display_name,
        "description": role_obj.description,
        "portal_scope": role_obj.portal_scope,
        "is_system": role_obj.is_system,
        "permissions": list(role_obj.permissions or []),
        "assigned_users_count": 0,
    }


@router.put("/roles/{role_id}")
async def update_tenant_role(
    role_id: int,
    body: TenantRoleUpdateIn,
    tenant_id: int = Depends(get_tenant_id),
    session: AsyncSession = Depends(get_session),
    _: User = Depends(require_permission("institution.roles.manage")),
):
    """Update a dynamic role's label, scope, or permission checkboxes."""
    role_obj = await require_owned(session, TenantRole, role_id, tenant_id)
    if body.display_name is not None:
        role_obj.display_name = body.display_name.strip()
    if body.description is not None:
        role_obj.description = body.description
    if body.portal_scope is not None:
        if body.portal_scope not in {"ADMIN", "FACULTY", "CUSTOM_STAFF", "STUDENT", "PARENT"}:
            raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, "Invalid portal_scope")
        role_obj.portal_scope = body.portal_scope
    if body.permissions is not None:
        role_obj.permissions = body.permissions

    await session.commit()
    await session.refresh(role_obj)
    return {
        "id": role_obj.id,
        "code": role_obj.code,
        "display_name": role_obj.display_name,
        "description": role_obj.description,
        "portal_scope": role_obj.portal_scope,
        "is_system": role_obj.is_system,
        "permissions": list(role_obj.permissions or []),
    }


@router.delete("/roles/{role_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_tenant_role(
    role_id: int,
    tenant_id: int = Depends(get_tenant_id),
    session: AsyncSession = Depends(get_session),
    _: User = Depends(require_permission("institution.roles.manage")),
):
    """Remove a custom role (blocked if currently assigned to active users)."""
    role_obj = await require_owned(session, TenantRole, role_id, tenant_id)
    assigned_count = (
        await session.execute(
            scoped(select(func.count(UserRoleAssignment.id)), UserRoleAssignment, tenant_id).where(
                UserRoleAssignment.tenant_role_id == role_id
            )
        )
    ).scalar_one()
    if assigned_count > 0:
        raise HTTPException(
            status.HTTP_409_CONFLICT,
            f"Cannot delete role '{role_obj.display_name}' while assigned to {assigned_count} user(s).",
        )
    await session.delete(role_obj)
    await session.commit()


@router.post("/roles/seed-presets")
async def seed_role_presets_endpoint(
    institution_type: str | None = Query(default=None),
    tenant_id: int = Depends(get_tenant_id),
    session: AsyncSession = Depends(get_session),
    _: User = Depends(require_permission("institution.roles.manage")),
):
    """Populate recommended dynamic roles tailored to the institution type (School vs College)."""
    cfg = await get_or_create_institution_config(session, tenant_id)
    target_type = institution_type or cfg.institution_type
    roles = await seed_recommended_roles(session, tenant_id, target_type)
    return {
        "institution_type": target_type,
        "seeded_count": len(roles),
        "roles": [
            {
                "id": r.id,
                "code": r.code,
                "display_name": r.display_name,
                "portal_scope": r.portal_scope,
                "permissions": list(r.permissions or []),
            }
            for r in roles
        ],
    }


@router.post("/users/{user_id}/assign-role")
async def assign_dynamic_role_to_user(
    user_id: int,
    body: AssignUserRoleIn,
    tenant_id: int = Depends(get_tenant_id),
    session: AsyncSession = Depends(get_session),
    _: User = Depends(require_permission("institution.roles.manage")),
):
    """Assign (or clear) a dynamic TenantRole on a user account in the same tenant."""
    target_user = (
        await session.execute(
            select(User).where(User.id == user_id, User.college_id == tenant_id)
        )
    ).scalar_one_or_none()
    if target_user is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "User not found")

    existing = (
        await session.execute(
            scoped(select(UserRoleAssignment), UserRoleAssignment, tenant_id).where(
                UserRoleAssignment.user_id == user_id
            )
        )
    ).scalar_one_or_none()

    if body.tenant_role_id is None:
        if existing is not None:
            await session.delete(existing)
            await session.commit()
        return {"user_id": user_id, "custom_role_id": None, "status": "cleared"}

    role_obj = await require_owned(session, TenantRole, body.tenant_role_id, tenant_id)
    if body.department_id is not None:
        await require_owned(session, Department, body.department_id, tenant_id)
    if body.linked_student_id is not None:
        await require_owned(session, Student, body.linked_student_id, tenant_id)

    if role_obj.portal_scope in ("STUDENT", "PARENT") and body.linked_student_id is None:
        raise HTTPException(
            status.HTTP_422_UNPROCESSABLE_CONTENT,
            "Student/Parent portal roles require selecting a linked student record.",
        )

    if existing is None:
        existing = UserRoleAssignment(
            tenant_id=tenant_id,
            user_id=user_id,
            tenant_role_id=role_obj.id,
            department_id=body.department_id,
            linked_student_id=body.linked_student_id,
        )
        session.add(existing)
    else:
        existing.tenant_role_id = role_obj.id
        existing.department_id = body.department_id
        existing.linked_student_id = body.linked_student_id

    await session.commit()
    await session.refresh(existing)
    return {
        "user_id": user_id,
        "custom_role_id": role_obj.id,
        "custom_role_code": role_obj.code,
        "custom_role_name": role_obj.display_name,
        "portal_scope": role_obj.portal_scope,
        "linked_student_id": existing.linked_student_id,
        "department_id": existing.department_id,
    }

