from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.db import get_session
from app.enums import Role
from app.models import Department, Student, User
from app.models.hr import EmployeeProfile
from app.models.institution import TenantRole, UserRoleAssignment
from app.schemas.users import UserCreateIn, UserOut, UserPatchIn
from app.security import hash_password
from app.services.hr import create_hr_profile_from_user, ensure_hr_defaults
from app.tenancy import get_tenant_id, require_owned, require_permission, require_roles, scoped

router = APIRouter(prefix="/users", tags=["users"])
_managers = require_roles(Role.IQAC, Role.HOD, perm="institution.roles.manage")

_CAN_CREATE: dict[Role, set[Role]] = {
    Role.IQAC: {Role.HOD, Role.MODULE_COORDINATOR, Role.BOS, Role.FACULTY},
    Role.HOD: {Role.MODULE_COORDINATOR, Role.BOS, Role.FACULTY},
    Role.SUPER_ADMIN: {Role.IQAC, Role.HOD, Role.MODULE_COORDINATOR, Role.BOS, Role.FACULTY},
}

_TEXT_PROFILE_FIELDS = (
    "full_name",
    "phone",
    "employee_code",
    "designation",
    "highest_qualification",
    "specialization",
)


def _clean_str(val: str | None) -> str | None:
    if val is None:
        return None
    stripped = val.strip()
    return stripped or None


def _format_user_row(
    u: User,
    assignment: UserRoleAssignment | None,
    emp: EmployeeProfile | None,
    dept_map: dict[int, str],
) -> dict:
    tr = assignment.tenant_role if assignment else None
    dept_id = (
        u.department_id
        if u.department_id is not None
        else (
            assignment.department_id
            if assignment and assignment.department_id is not None
            else (emp.department_id if emp else None)
        )
    )
    return {
        "id": u.id,
        "email": u.email,
        "role": u.role,
        "college_id": u.college_id,
        "is_active": u.is_active,
        "custom_role_id": tr.id if tr else None,
        "custom_role_name": tr.display_name if tr else None,
        "custom_role_code": tr.code if tr else None,
        "portal_scope": tr.portal_scope if tr else None,
        "department_id": dept_id,
        "department_name": dept_map.get(dept_id) if dept_id is not None else None,
        "linked_student_id": assignment.linked_student_id if assignment else None,
        "full_name": u.full_name if u.full_name is not None else (emp.full_name if emp else None),
        "phone": u.phone if u.phone is not None else (emp.phone if emp else None),
        "employee_code": u.employee_code if u.employee_code is not None else (emp.employee_code if emp else None),
        "designation": u.designation if u.designation is not None else (emp.designation if emp else None),
        "highest_qualification": (
            u.highest_qualification
            if u.highest_qualification is not None
            else (emp.highest_qualification if emp else None)
        ),
        "specialization": u.specialization if u.specialization is not None else (emp.specialization if emp else None),
        "experience_years": (
            u.experience_years
            if u.experience_years is not None
            else (emp.experience_years if emp else None)
        ),
        "date_of_joining": (
            u.date_of_joining
            if u.date_of_joining is not None
            else (emp.date_of_joining if emp else None)
        ),
        "phd_awarded": bool(u.phd_awarded or (emp.phd_awarded if emp else False)),
        "net_set_qualified": bool(u.net_set_qualified or (emp.net_set_qualified if emp else False)),
        "bed_ctet_qualified": bool(u.bed_ctet_qualified or (emp.bed_ctet_qualified if emp else False)),
    }


async def _serialize_user_with_assignment(session: AsyncSession, u: User, tenant_id: int) -> dict:
    assignment = (
        await session.execute(
            scoped(select(UserRoleAssignment), UserRoleAssignment, tenant_id).where(
                UserRoleAssignment.user_id == u.id
            )
        )
    ).scalar_one_or_none()
    emp = (
        await session.execute(
            scoped(select(EmployeeProfile), EmployeeProfile, tenant_id).where(
                EmployeeProfile.user_id == u.id
            )
        )
    ).scalar_one_or_none()
    dept_id = (
        u.department_id
        if u.department_id is not None
        else (
            assignment.department_id
            if assignment and assignment.department_id is not None
            else (emp.department_id if emp else None)
        )
    )
    dept_map: dict[int, str] = {}
    if dept_id is not None:
        dept = (await session.execute(select(Department).where(Department.id == dept_id))).scalar_one_or_none()
        if dept is not None:
            dept_map[dept.id] = dept.name
    return _format_user_row(u, assignment, emp, dept_map)


@router.post("", response_model=UserOut, status_code=status.HTTP_201_CREATED)
async def create_user(
    body: UserCreateIn,
    tenant_id: int = Depends(get_tenant_id),
    session: AsyncSession = Depends(get_session),
    creator: User = Depends(_managers),
):
    if body.role not in _CAN_CREATE.get(creator.role, set()):
        raise HTTPException(
            status.HTTP_403_FORBIDDEN,
            f"{creator.role.value} cannot create {body.role.value}",
        )
    normalized_email = str(body.email).strip().lower()
    dup = (
        await session.execute(select(User).where(func.lower(User.email) == normalized_email))
    ).scalar_one_or_none()
    if dup is not None:
        detail = (
            f"Email '{normalized_email}' already exists in this institution — use Edit Details on their row to update profile info."
            if dup.college_id == tenant_id
            else f"Email '{normalized_email}' is already registered in another account."
        )
        raise HTTPException(status.HTTP_409_CONFLICT, detail)

    tr = None
    if body.custom_role_id is not None:
        tr = await require_owned(session, TenantRole, body.custom_role_id, tenant_id)
        if tr.portal_scope in ("STUDENT", "PARENT") and body.linked_student_id is None:
            raise HTTPException(
                status.HTTP_422_UNPROCESSABLE_CONTENT,
                "Student/Parent portal accounts require linked_student_id",
            )
    if body.department_id is not None:
        await require_owned(session, Department, body.department_id, tenant_id)
    if body.linked_student_id is not None:
        await require_owned(session, Student, body.linked_student_id, tenant_id)

    user = User(
        email=normalized_email,
        password_hash=hash_password(body.password),
        role=body.role,
        college_id=tenant_id,
        department_id=body.department_id,
        full_name=_clean_str(body.full_name),
        phone=_clean_str(body.phone),
        employee_code=_clean_str(body.employee_code),
        designation=_clean_str(body.designation),
        highest_qualification=_clean_str(body.highest_qualification),
        specialization=_clean_str(body.specialization),
        experience_years=body.experience_years,
        date_of_joining=body.date_of_joining,
        phd_awarded=bool(body.phd_awarded),
        net_set_qualified=bool(body.net_set_qualified),
        bed_ctet_qualified=bool(body.bed_ctet_qualified),
    )
    session.add(user)
    await session.flush()

    if tr is not None:
        session.add(
            UserRoleAssignment(
                tenant_id=tenant_id,
                user_id=user.id,
                tenant_role_id=tr.id,
                department_id=body.department_id,
                linked_student_id=body.linked_student_id,
            )
        )

    if body.sync_to_hr and (tr is None or tr.portal_scope not in ("STUDENT", "PARENT")):
        await ensure_hr_defaults(session, tenant_id, force_missing=False)
        await create_hr_profile_from_user(session, tenant_id, user)

    await session.commit()
    await session.refresh(user)
    return await _serialize_user_with_assignment(session, user, tenant_id)


async def _enrich_user_rows(session: AsyncSession, tenant_id: int, users: list[User]) -> list[dict]:
    """Attach role assignments, HR employee profiles, and department names to users."""
    assignments = (
        await session.execute(
            scoped(select(UserRoleAssignment), UserRoleAssignment, tenant_id)
        )
    ).scalars().all()
    assign_map = {a.user_id: a for a in assignments}

    emps = (
        await session.execute(
            scoped(select(EmployeeProfile), EmployeeProfile, tenant_id).where(
                EmployeeProfile.user_id.is_not(None)
            )
        )
    ).scalars().all()
    emp_map = {e.user_id: e for e in emps if e.user_id is not None}

    depts = (
        await session.execute(
            scoped(select(Department), Department, tenant_id)
        )
    ).scalars().all()
    dept_map = {d.id: d.name for d in depts}

    return [
        _format_user_row(u, assign_map.get(u.id), emp_map.get(u.id), dept_map)
        for u in users
    ]


@router.get("", response_model=list[UserOut])
async def list_users(
    page: int = 1,
    limit: int = 50,
    tenant_id: int = Depends(get_tenant_id),
    session: AsyncSession = Depends(get_session),
    _: object = Depends(_managers),
):
    offset = (page - 1) * limit
    stmt = (
        select(User)
        .where(User.college_id == tenant_id)
        .order_by(User.id)
        .offset(offset)
        .limit(limit)
    )
    users = list((await session.execute(stmt)).scalars().all())
    return await _enrich_user_rows(session, tenant_id, users)


@router.get("/faculty", response_model=list[UserOut])
async def list_faculty(
    page: int = 1,
    limit: int = 200,
    tenant_id: int = Depends(get_tenant_id),
    session: AsyncSession = Depends(get_session),
    _: User = Depends(
        require_permission("obe.academics.manage", "timetable.view", "timetable.manage", "institution.roles.manage")
    ),
):
    """List teaching/academic faculty members in the tenant (excluding student/parent portals)."""
    offset = (page - 1) * limit
    stmt = (
        select(User)
        .where(
            User.college_id == tenant_id,
            User.role.in_([Role.FACULTY, Role.HOD, Role.BOS]),
        )
        .order_by(User.id)
        .offset(offset)
        .limit(limit)
    )
    users = list((await session.execute(stmt)).scalars().all())
    rows = await _enrich_user_rows(session, tenant_id, users)
    return [
        row
        for row in rows
        if (row.get("portal_scope") or "").upper() not in ("STUDENT", "PARENT")
    ]


@router.patch("/{user_id}", response_model=UserOut)
async def patch_user(
    user_id: int,
    body: UserPatchIn,
    tenant_id: int = Depends(get_tenant_id),
    session: AsyncSession = Depends(get_session),
    manager: User = Depends(require_roles(Role.IQAC, perm="institution.roles.manage")),
):
    user = (
        await session.execute(
            select(User).where(User.id == user_id, User.college_id == tenant_id)
        )
    ).scalar_one_or_none()
    if user is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "User not found")
    if body.is_active is False and user.id == manager.id:
        raise HTTPException(
            status.HTTP_422_UNPROCESSABLE_CONTENT,
            "Cannot deactivate yourself",
        )
    fields_set = body.model_fields_set
    if body.is_active is not None:
        user.is_active = body.is_active
    if body.password is not None:
        user.password_hash = hash_password(body.password)
    if body.role is not None:
        user.role = body.role

    if "department_id" in fields_set:
        if body.department_id is not None:
            await require_owned(session, Department, body.department_id, tenant_id)
        user.department_id = body.department_id

    for field in _TEXT_PROFILE_FIELDS:
        if field in fields_set:
            setattr(user, field, _clean_str(getattr(body, field)))

    if "experience_years" in fields_set:
        user.experience_years = body.experience_years
    if "date_of_joining" in fields_set:
        user.date_of_joining = body.date_of_joining
    if "phd_awarded" in fields_set and body.phd_awarded is not None:
        user.phd_awarded = body.phd_awarded
    if "net_set_qualified" in fields_set and body.net_set_qualified is not None:
        user.net_set_qualified = body.net_set_qualified
    if "bed_ctet_qualified" in fields_set and body.bed_ctet_qualified is not None:
        user.bed_ctet_qualified = body.bed_ctet_qualified

    existing_a = (
        await session.execute(
            scoped(select(UserRoleAssignment), UserRoleAssignment, tenant_id).where(
                UserRoleAssignment.user_id == user.id
            )
        )
    ).scalar_one_or_none()

    if body.clear_custom_role:
        if existing_a is not None:
            await session.delete(existing_a)
    elif body.custom_role_id is not None:
        tr = await require_owned(session, TenantRole, body.custom_role_id, tenant_id)
        if body.linked_student_id is not None:
            await require_owned(session, Student, body.linked_student_id, tenant_id)
        if tr.portal_scope in ("STUDENT", "PARENT") and body.linked_student_id is None:
            raise HTTPException(
                status.HTTP_422_UNPROCESSABLE_CONTENT,
                "Student/Parent portal roles require linked_student_id",
            )
        if existing_a is None:
            session.add(
                UserRoleAssignment(
                    tenant_id=tenant_id,
                    user_id=user.id,
                    tenant_role_id=tr.id,
                    department_id=user.department_id,
                    linked_student_id=body.linked_student_id,
                )
            )
        else:
            existing_a.tenant_role_id = tr.id
            if "department_id" in fields_set:
                existing_a.department_id = body.department_id
            existing_a.linked_student_id = body.linked_student_id
    elif existing_a is not None and "department_id" in fields_set:
        existing_a.department_id = body.department_id

    # Keep any linked HR EmployeeProfile aligned when profile fields change here.
    emp = (
        await session.execute(
            scoped(select(EmployeeProfile), EmployeeProfile, tenant_id).where(
                EmployeeProfile.user_id == user.id
            )
        )
    ).scalar_one_or_none()
    if emp is not None:
        if "full_name" in fields_set and user.full_name:
            emp.full_name = user.full_name
        if "phone" in fields_set:
            emp.phone = user.phone
        if "department_id" in fields_set:
            emp.department_id = user.department_id
        if "designation" in fields_set and user.designation:
            emp.designation = user.designation
        if "highest_qualification" in fields_set:
            emp.highest_qualification = user.highest_qualification
        if "specialization" in fields_set:
            emp.specialization = user.specialization
        if "experience_years" in fields_set and user.experience_years is not None:
            emp.experience_years = user.experience_years
        if "date_of_joining" in fields_set:
            emp.date_of_joining = user.date_of_joining
        if "phd_awarded" in fields_set and body.phd_awarded is not None:
            emp.phd_awarded = body.phd_awarded
        if "net_set_qualified" in fields_set and body.net_set_qualified is not None:
            emp.net_set_qualified = body.net_set_qualified
        if "bed_ctet_qualified" in fields_set and body.bed_ctet_qualified is not None:
            emp.bed_ctet_qualified = body.bed_ctet_qualified

    await session.commit()
    await session.refresh(user)
    return await _serialize_user_with_assignment(session, user, tenant_id)
