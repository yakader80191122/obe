"""HR, Staff Profiles, Leave Ledger & Monthly Payroll Router (Multi-Tenant B2B SaaS).

Dynamic across K-12 Schools & Colleges/Universities with Fine-Grained RBAC:
- Staff Master & Qualifications: GET/POST/PUT/DELETE /hr/employees, GET /hr/my-profile
- Leave Policies & Balances: GET/POST/DELETE /hr/leave-types, GET /hr/leave-balances
- Leave Workflow: GET /hr/leave-applications, GET /hr/my-leaves, POST /hr/leave-applications,
  POST /hr/leave-applications/{id}/review, DELETE /hr/leave-applications/{id}
- Salary & Payroll Runner: GET/POST/DELETE /hr/salary-components,
  PUT /hr/employees/{id}/salary-structure, GET /hr/payroll-runs, POST /hr/payroll-runs/execute,
  POST /hr/payroll-runs/{id}/finalize, GET /hr/payroll-runs/{id}/export.xlsx
- Self-Service & Printable PDF Payslips: GET /hr/my-payslips, GET /hr/payslips/{id},
  GET /hr/payslips/{id}/pdf
"""
from __future__ import annotations

import io
from datetime import date
from typing import Any

from fastapi import APIRouter, Depends, HTTPException, Query, status
from fastapi.responses import StreamingResponse
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.db import get_session
from app.models import College, Department, User
from app.models.hr import (
    EmployeeProfile,
    EmployeeSalaryStructure,
    LeaveApplication,
    LeaveBalance,
    LeaveType,
    PayrollRun,
    Payslip,
    SalaryComponent,
)
from app.services.hr import (
    apply_for_leave,
    build_payroll_excel_bytes,
    build_payslip_pdf_bytes,
    compute_salary_breakdown,
    ensure_hr_defaults,
    get_hr_analytics,
    review_leave_application,
    run_monthly_payroll,
    sync_employee_leave_balances,
    sync_staff_users_to_hr,
)
from app.tenancy import get_tenant_id, require_owned, require_permission, scoped, user_has_permission

router = APIRouter(prefix="/hr", tags=["hr"])


class EmployeeCreateIn(BaseModel):
    employee_code: str = Field(..., min_length=1, max_length=40)
    full_name: str = Field(..., min_length=1, max_length=150)
    email: str | None = None
    phone: str | None = None
    user_id: int | None = None
    department_id: int | None = None
    designation: str = Field("Faculty", min_length=1, max_length=120)
    cadre_type: str = Field("TEACHING")  # TEACHING | NON_TEACHING | ADMIN | SUPPORT
    employment_type: str = Field("PERMANENT")
    date_of_joining: date | None = None
    highest_qualification: str | None = None
    specialization: str | None = None
    experience_years: float = Field(0.0, ge=0.0, le=60.0)
    bed_ctet_qualified: bool = False
    is_class_teacher: bool = False
    net_set_qualified: bool = False
    phd_awarded: bool = False
    pay_scale_code: str | None = None
    pan_number: str | None = None
    uan_pf_number: str | None = None
    esi_number: str | None = None
    bank_name: str | None = None
    bank_account_no: str | None = None
    ifsc_code: str | None = None
    is_active: bool = True
    custom_attributes: dict[str, Any] = Field(default_factory=dict)


class LeaveTypeIn(BaseModel):
    code: str = Field(..., min_length=1, max_length=30)
    name: str = Field(..., min_length=1, max_length=120)
    annual_quota: float = Field(12.0, ge=0.0, le=365.0)
    is_paid: bool = True
    carry_forward: bool = False
    applicable_to: str = Field("ALL")


class LeaveApplyIn(BaseModel):
    employee_id: int | None = None
    leave_type_id: int
    start_date: date
    end_date: date
    total_days: float | None = Field(None, gt=0.0, le=180.0)
    reason: str = Field(..., min_length=2, max_length=500)
    academic_year: str = Field("2026-2027")


class LeaveReviewIn(BaseModel):
    decision: str = Field(..., min_length=3)  # APPROVED | REJECTED
    remarks: str | None = None


class SalaryComponentIn(BaseModel):
    code: str = Field(..., min_length=1, max_length=30)
    name: str = Field(..., min_length=1, max_length=120)
    component_type: str = Field("EARNING")  # EARNING | DEDUCTION
    calc_mode: str = Field("PCT_OF_BASIC")  # FIXED | PCT_OF_BASIC
    default_value: float = Field(0.0, ge=0.0)
    is_taxable: bool = True


class SalaryStructureItemIn(BaseModel):
    code: str
    name: str
    type: str = "EARNING"
    calc_mode: str = "FIXED"
    value: float = Field(..., ge=0.0)


class EmployeeSalaryStructureIn(BaseModel):
    pay_grade: str | None = None
    basic_pay: float = Field(..., gt=0.0)
    effective_from: date | None = None
    components: list[SalaryStructureItemIn] = Field(default_factory=list)


class PayrollExecuteIn(BaseModel):
    month: int = Field(..., ge=1, le=12)
    year: int = Field(..., ge=2000, le=2100)
    lop_overrides: dict[int, float] = Field(default_factory=dict)


class PayrollFinalizeIn(BaseModel):
    mark_paid: bool = True
    payment_ref_prefix: str = Field("NEFT")


async def _find_caller_employee(
    session: AsyncSession, tenant_id: int, user: User
) -> EmployeeProfile | None:
    emp = (
        await session.execute(
            scoped(select(EmployeeProfile), EmployeeProfile, tenant_id).where(
                EmployeeProfile.user_id == user.id
            )
        )
    ).scalar_one_or_none()
    if emp is None and user.email:
        emp = (
            await session.execute(
                scoped(select(EmployeeProfile), EmployeeProfile, tenant_id).where(
                    EmployeeProfile.email == user.email
                )
            )
        ).scalar_one_or_none()
    return emp


def _serialize_employee(
    emp: EmployeeProfile,
    dept_name: str | None = None,
    struct: EmployeeSalaryStructure | None = None,
) -> dict[str, Any]:
    return {
        "id": emp.id,
        "employee_code": emp.employee_code,
        "full_name": emp.full_name,
        "email": emp.email,
        "phone": emp.phone,
        "user_id": emp.user_id,
        "department_id": emp.department_id,
        "department_name": dept_name,
        "designation": emp.designation,
        "cadre_type": emp.cadre_type,
        "employment_type": emp.employment_type,
        "date_of_joining": emp.date_of_joining.isoformat() if emp.date_of_joining else None,
        "highest_qualification": emp.highest_qualification,
        "specialization": emp.specialization,
        "experience_years": emp.experience_years,
        "bed_ctet_qualified": emp.bed_ctet_qualified,
        "is_class_teacher": emp.is_class_teacher,
        "net_set_qualified": emp.net_set_qualified,
        "phd_awarded": emp.phd_awarded,
        "pay_scale_code": emp.pay_scale_code,
        "pan_number": emp.pan_number,
        "uan_pf_number": emp.uan_pf_number,
        "esi_number": emp.esi_number,
        "bank_name": emp.bank_name,
        "bank_account_no": emp.bank_account_no,
        "ifsc_code": emp.ifsc_code,
        "is_active": emp.is_active,
        "custom_attributes": emp.custom_attributes or {},
        "salary_structure": (
            {
                "id": struct.id,
                "pay_grade": struct.pay_grade,
                "basic_pay": struct.basic_pay,
                "components": struct.components_json,
                "gross_monthly": struct.gross_monthly,
                "total_deductions": struct.total_deductions,
                "net_monthly": struct.net_monthly,
                "effective_from": struct.effective_from.isoformat(),
            }
            if struct
            else None
        ),
    }


def _serialize_payslip(
    slip: Payslip, emp: EmployeeProfile | None = None, dept_name: str | None = None
) -> dict[str, Any]:
    return {
        "id": slip.id,
        "payroll_run_id": slip.payroll_run_id,
        "employee_id": slip.employee_id,
        "employee_code": emp.employee_code if emp else None,
        "employee_name": emp.full_name if emp else None,
        "designation": emp.designation if emp else None,
        "department_name": dept_name,
        "payslip_no": slip.payslip_no,
        "month": slip.month,
        "year": slip.year,
        "working_days": slip.working_days,
        "paid_days": slip.paid_days,
        "lop_days": slip.lop_days,
        "basic_pay": slip.basic_pay,
        "earnings": slip.earnings_json,
        "deductions": slip.deductions_json,
        "gross_earnings": slip.gross_earnings,
        "total_deductions": slip.total_deductions,
        "net_pay": slip.net_pay,
        "payment_status": slip.payment_status,
        "payment_ref": slip.payment_ref,
    }


# ---------------------------------------------------------------------------
# Analytics & Presets Seed
# ---------------------------------------------------------------------------
@router.get("/analytics")
async def get_analytics_endpoint(
    tenant_id: int = Depends(get_tenant_id),
    session: AsyncSession = Depends(get_session),
    user: User = Depends(
        require_permission("hr.staff.manage", "hr.leave.approve", "hr.payroll.run", "hr.leave.apply_own", "hr.payslip.view_own")
    ),
) -> dict[str, Any]:
    if user_has_permission(user, "hr.staff.manage", "hr.leave.approve", "hr.payroll.run"):
        data = await get_hr_analytics(session, tenant_id)
        data["scope"] = "ORG"
        return data

    emp = await _find_caller_employee(session, tenant_id, user)
    if not emp:
        return {"scope": "SELF", "employee_linked": False}

    bals = await sync_employee_leave_balances(session, tenant_id, emp)
    await session.commit()
    latest_slip = (
        await session.execute(
            scoped(select(Payslip), Payslip, tenant_id)
            .where(Payslip.employee_id == emp.id)
            .order_by(Payslip.year.desc(), Payslip.month.desc())
            .limit(1)
        )
    ).scalar_one_or_none()
    return {
        "scope": "SELF",
        "employee_linked": True,
        "employee_code": emp.employee_code,
        "total_available_leaves": round(sum(max(0.0, b.allocated_days - b.used_days) for b in bals), 1),
        "latest_net_pay": latest_slip.net_pay if latest_slip else None,
    }


@router.post("/seed-defaults")
async def seed_hr_defaults_endpoint(
    tenant_id: int = Depends(get_tenant_id),
    session: AsyncSession = Depends(get_session),
    _: User = Depends(require_permission("hr.staff.manage", "hr.payroll.run")),
) -> dict[str, Any]:
    res = await ensure_hr_defaults(session, tenant_id, force_missing=True)
    return {"status": "ok", **res}


# ---------------------------------------------------------------------------
# Staff Directory & Profiles
# ---------------------------------------------------------------------------
@router.get("/employees")
async def list_employees(
    search: str | None = Query(None),
    cadre: str | None = Query(None),
    tenant_id: int = Depends(get_tenant_id),
    session: AsyncSession = Depends(get_session),
    _: User = Depends(require_permission("hr.staff.manage", "hr.leave.approve", "hr.payroll.run")),
) -> list[dict[str, Any]]:
    stmt = scoped(select(EmployeeProfile), EmployeeProfile, tenant_id).order_by(EmployeeProfile.employee_code)
    if cadre:
        stmt = stmt.where(EmployeeProfile.cadre_type == cadre.upper())
    emps = (await session.execute(stmt)).scalars().all()

    if search and search.strip():
        q = search.strip().lower()
        emps = [
            e for e in emps
            if q in e.full_name.lower()
            or q in e.employee_code.lower()
            or q in (e.designation or "").lower()
            or q in (e.email or "").lower()
        ]

    depts = {
        d.id: d.name
        for d in (await session.execute(scoped(select(Department), Department, tenant_id))).scalars().all()
    }
    structs = {
        s.employee_id: s
        for s in (
            await session.execute(scoped(select(EmployeeSalaryStructure), EmployeeSalaryStructure, tenant_id))
        ).scalars().all()
    }
    return [_serialize_employee(e, depts.get(e.department_id), structs.get(e.id)) for e in emps]


@router.post("/employees/sync-users")
async def sync_employees_from_users(
    tenant_id: int = Depends(get_tenant_id),
    session: AsyncSession = Depends(get_session),
    _: User = Depends(require_permission("hr.staff.manage", "hr.payroll.run")),
) -> dict[str, Any]:
    res = await sync_staff_users_to_hr(session, tenant_id)
    return {"status": "ok", **res}


@router.post("/employees", status_code=status.HTTP_201_CREATED)
async def create_employee(
    body: EmployeeCreateIn,
    tenant_id: int = Depends(get_tenant_id),
    session: AsyncSession = Depends(get_session),
    _: User = Depends(require_permission("hr.staff.manage")),
) -> dict[str, Any]:
    dup = (
        await session.execute(
            scoped(select(EmployeeProfile), EmployeeProfile, tenant_id).where(
                EmployeeProfile.employee_code == body.employee_code.strip()
            )
        )
    ).scalar_one_or_none()
    if dup:
        raise HTTPException(status.HTTP_409_CONFLICT, f"Employee code {body.employee_code} already exists")

    dept_name = None
    if body.department_id is not None:
        dept = await require_owned(session, Department, body.department_id, tenant_id)
        dept_name = dept.name

    linked_user_id = body.user_id
    if linked_user_id is not None:
        usr = (
            await session.execute(
                select(User).where(User.id == linked_user_id, User.college_id == tenant_id)
            )
        ).scalar_one_or_none()
        if usr is None:
            raise HTTPException(status.HTTP_404_NOT_FOUND, "Linked user account not found in institution")
    elif body.email:
        usr_match = (
            await session.execute(
                select(User).where(User.email == body.email.strip(), User.college_id == tenant_id)
            )
        ).scalar_one_or_none()
        if usr_match:
            linked_user_id = usr_match.id

    await ensure_hr_defaults(session, tenant_id, force_missing=False)

    emp = EmployeeProfile(
        tenant_id=tenant_id,
        user_id=linked_user_id,
        department_id=body.department_id,
        employee_code=body.employee_code.strip(),
        full_name=body.full_name.strip(),
        email=body.email.strip() if body.email else None,
        phone=body.phone.strip() if body.phone else None,
        designation=body.designation.strip(),
        cadre_type=body.cadre_type.upper(),
        employment_type=body.employment_type.upper(),
        date_of_joining=body.date_of_joining,
        highest_qualification=body.highest_qualification,
        specialization=body.specialization,
        experience_years=body.experience_years,
        bed_ctet_qualified=body.bed_ctet_qualified,
        is_class_teacher=body.is_class_teacher,
        net_set_qualified=body.net_set_qualified,
        phd_awarded=body.phd_awarded,
        pay_scale_code=body.pay_scale_code,
        pan_number=body.pan_number,
        uan_pf_number=body.uan_pf_number,
        esi_number=body.esi_number,
        bank_name=body.bank_name,
        bank_account_no=body.bank_account_no,
        ifsc_code=body.ifsc_code,
        is_active=body.is_active,
        custom_attributes=body.custom_attributes or {},
    )
    session.add(emp)
    await session.flush()
    await sync_employee_leave_balances(session, tenant_id, emp)
    await session.commit()
    await session.refresh(emp)
    return _serialize_employee(emp, dept_name, None)


@router.put("/employees/{emp_id}")
async def update_employee(
    emp_id: int,
    body: EmployeeCreateIn,
    tenant_id: int = Depends(get_tenant_id),
    session: AsyncSession = Depends(get_session),
    _: User = Depends(require_permission("hr.staff.manage")),
) -> dict[str, Any]:
    emp = await require_owned(session, EmployeeProfile, emp_id, tenant_id)
    dept_name = None
    if body.department_id is not None:
        dept = await require_owned(session, Department, body.department_id, tenant_id)
        dept_name = dept.name

    if body.user_id is not None:
        usr = (
            await session.execute(select(User).where(User.id == body.user_id, User.college_id == tenant_id))
        ).scalar_one_or_none()
        if usr is None:
            raise HTTPException(status.HTTP_404_NOT_FOUND, "Linked user account not found in institution")

    emp.employee_code = body.employee_code.strip()
    emp.full_name = body.full_name.strip()
    emp.email = body.email.strip() if body.email else None
    emp.phone = body.phone.strip() if body.phone else None
    emp.user_id = body.user_id
    emp.department_id = body.department_id
    emp.designation = body.designation.strip()
    emp.cadre_type = body.cadre_type.upper()
    emp.employment_type = body.employment_type.upper()
    emp.date_of_joining = body.date_of_joining
    emp.highest_qualification = body.highest_qualification
    emp.specialization = body.specialization
    emp.experience_years = body.experience_years
    emp.bed_ctet_qualified = body.bed_ctet_qualified
    emp.is_class_teacher = body.is_class_teacher
    emp.net_set_qualified = body.net_set_qualified
    emp.phd_awarded = body.phd_awarded
    emp.pay_scale_code = body.pay_scale_code
    emp.pan_number = body.pan_number
    emp.uan_pf_number = body.uan_pf_number
    emp.esi_number = body.esi_number
    emp.bank_name = body.bank_name
    emp.bank_account_no = body.bank_account_no
    emp.ifsc_code = body.ifsc_code
    emp.is_active = body.is_active
    emp.custom_attributes = body.custom_attributes or {}

    await sync_employee_leave_balances(session, tenant_id, emp)
    await session.commit()
    await session.refresh(emp)

    struct = (
        await session.execute(
            scoped(select(EmployeeSalaryStructure), EmployeeSalaryStructure, tenant_id).where(
                EmployeeSalaryStructure.employee_id == emp.id
            )
        )
    ).scalar_one_or_none()
    return _serialize_employee(emp, dept_name, struct)


@router.delete("/employees/{emp_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_employee(
    emp_id: int,
    tenant_id: int = Depends(get_tenant_id),
    session: AsyncSession = Depends(get_session),
    _: User = Depends(require_permission("hr.staff.manage")),
) -> None:
    emp = await require_owned(session, EmployeeProfile, emp_id, tenant_id)
    await session.delete(emp)
    await session.commit()


@router.get("/my-profile")
async def get_my_hr_profile(
    tenant_id: int = Depends(get_tenant_id),
    session: AsyncSession = Depends(get_session),
    user: User = Depends(require_permission("hr.leave.apply_own", "hr.payslip.view_own", "hr.staff.manage")),
) -> dict[str, Any]:
    emp = await _find_caller_employee(session, tenant_id, user)
    if not emp:
        return {"linked": False, "employee": None}
    dept_name = None
    if emp.department_id:
        d = await session.get(Department, emp.department_id)
        dept_name = d.name if d else None
    struct = (
        await session.execute(
            scoped(select(EmployeeSalaryStructure), EmployeeSalaryStructure, tenant_id).where(
                EmployeeSalaryStructure.employee_id == emp.id
            )
        )
    ).scalar_one_or_none()
    return {"linked": True, "employee": _serialize_employee(emp, dept_name, struct)}


# ---------------------------------------------------------------------------
# Leave Policies, Balances & Approval Workflow
# ---------------------------------------------------------------------------
@router.get("/leave-types")
async def list_leave_types(
    tenant_id: int = Depends(get_tenant_id),
    session: AsyncSession = Depends(get_session),
    _: User = Depends(require_permission("hr.staff.manage", "hr.leave.approve", "hr.leave.apply_own")),
) -> list[dict[str, Any]]:
    await ensure_hr_defaults(session, tenant_id, force_missing=False)
    rows = (
        await session.execute(scoped(select(LeaveType), LeaveType, tenant_id).order_by(LeaveType.id))
    ).scalars().all()
    return [
        {
            "id": r.id,
            "code": r.code,
            "name": r.name,
            "annual_quota": r.annual_quota,
            "is_paid": r.is_paid,
            "carry_forward": r.carry_forward,
            "applicable_to": r.applicable_to,
        }
        for r in rows
    ]


@router.post("/leave-types", status_code=status.HTTP_201_CREATED)
async def create_leave_type(
    body: LeaveTypeIn,
    tenant_id: int = Depends(get_tenant_id),
    session: AsyncSession = Depends(get_session),
    _: User = Depends(require_permission("hr.staff.manage", "hr.leave.manage_types")),
) -> dict[str, Any]:
    code = body.code.strip().upper()
    dup = (
        await session.execute(scoped(select(LeaveType), LeaveType, tenant_id).where(LeaveType.code == code))
    ).scalar_one_or_none()
    if dup:
        raise HTTPException(status.HTTP_409_CONFLICT, f"Leave type {code} already exists")

    lt = LeaveType(
        tenant_id=tenant_id,
        code=code,
        name=body.name.strip(),
        annual_quota=body.annual_quota,
        is_paid=body.is_paid,
        carry_forward=body.carry_forward,
        applicable_to=body.applicable_to.upper(),
    )
    session.add(lt)
    await session.commit()
    await session.refresh(lt)
    return {
        "id": lt.id,
        "code": lt.code,
        "name": lt.name,
        "annual_quota": lt.annual_quota,
        "is_paid": lt.is_paid,
        "carry_forward": lt.carry_forward,
        "applicable_to": lt.applicable_to,
    }


@router.delete("/leave-types/{lt_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_leave_type(
    lt_id: int,
    tenant_id: int = Depends(get_tenant_id),
    session: AsyncSession = Depends(get_session),
    _: User = Depends(require_permission("hr.staff.manage", "hr.leave.manage_types")),
) -> None:
    lt = await require_owned(session, LeaveType, lt_id, tenant_id)
    await session.delete(lt)
    await session.commit()


@router.get("/my-leaves")
async def get_my_leaves(
    academic_year: str = Query("2026-2027"),
    tenant_id: int = Depends(get_tenant_id),
    session: AsyncSession = Depends(get_session),
    user: User = Depends(require_permission("hr.leave.apply_own", "hr.staff.manage", "hr.leave.approve")),
) -> dict[str, Any]:
    emp = await _find_caller_employee(session, tenant_id, user)
    if not emp:
        return {"linked": False, "balances": [], "applications": []}

    await ensure_hr_defaults(session, tenant_id, force_missing=False)
    bals = await sync_employee_leave_balances(session, tenant_id, emp, academic_year)
    await session.commit()

    ltypes = {
        lt.id: lt
        for lt in (await session.execute(scoped(select(LeaveType), LeaveType, tenant_id))).scalars().all()
    }
    apps = (
        await session.execute(
            scoped(select(LeaveApplication), LeaveApplication, tenant_id)
            .where(LeaveApplication.employee_id == emp.id)
            .order_by(LeaveApplication.id.desc())
        )
    ).scalars().all()

    return {
        "linked": True,
        "employee_id": emp.id,
        "employee_name": emp.full_name,
        "balances": [
            {
                "leave_type_id": b.leave_type_id,
                "code": ltypes[b.leave_type_id].code if b.leave_type_id in ltypes else "",
                "name": ltypes[b.leave_type_id].name if b.leave_type_id in ltypes else "",
                "is_paid": ltypes[b.leave_type_id].is_paid if b.leave_type_id in ltypes else True,
                "allocated_days": b.allocated_days,
                "used_days": b.used_days,
                "remaining_days": round(max(0.0, b.allocated_days - b.used_days), 2),
            }
            for b in bals
        ],
        "applications": [
            {
                "id": a.id,
                "leave_type_id": a.leave_type_id,
                "leave_code": ltypes[a.leave_type_id].code if a.leave_type_id in ltypes else "",
                "leave_name": ltypes[a.leave_type_id].name if a.leave_type_id in ltypes else "",
                "start_date": a.start_date.isoformat(),
                "end_date": a.end_date.isoformat(),
                "total_days": a.total_days,
                "reason": a.reason,
                "status": a.status,
                "reviewer_remarks": a.reviewer_remarks,
            }
            for a in apps
        ],
    }


@router.get("/leave-applications")
async def list_leave_applications(
    status_filter: str | None = Query(None),
    tenant_id: int = Depends(get_tenant_id),
    session: AsyncSession = Depends(get_session),
    _: User = Depends(require_permission("hr.staff.manage", "hr.leave.approve")),
) -> list[dict[str, Any]]:
    stmt = scoped(select(LeaveApplication), LeaveApplication, tenant_id).order_by(LeaveApplication.id.desc())
    if status_filter and status_filter.upper() != "ALL":
        stmt = stmt.where(LeaveApplication.status == status_filter.upper())
    apps = (await session.execute(stmt)).scalars().all()

    emps = {
        e.id: e
        for e in (await session.execute(scoped(select(EmployeeProfile), EmployeeProfile, tenant_id))).scalars().all()
    }
    ltypes = {
        lt.id: lt
        for lt in (await session.execute(scoped(select(LeaveType), LeaveType, tenant_id))).scalars().all()
    }
    return [
        {
            "id": a.id,
            "employee_id": a.employee_id,
            "employee_code": emps[a.employee_id].employee_code if a.employee_id in emps else None,
            "employee_name": emps[a.employee_id].full_name if a.employee_id in emps else None,
            "designation": emps[a.employee_id].designation if a.employee_id in emps else None,
            "leave_type_id": a.leave_type_id,
            "leave_code": ltypes[a.leave_type_id].code if a.leave_type_id in ltypes else "",
            "leave_name": ltypes[a.leave_type_id].name if a.leave_type_id in ltypes else "",
            "is_paid": ltypes[a.leave_type_id].is_paid if a.leave_type_id in ltypes else True,
            "start_date": a.start_date.isoformat(),
            "end_date": a.end_date.isoformat(),
            "total_days": a.total_days,
            "reason": a.reason,
            "status": a.status,
            "reviewer_remarks": a.reviewer_remarks,
        }
        for a in apps
    ]


@router.post("/leave-applications", status_code=status.HTTP_201_CREATED)
async def create_leave_application(
    body: LeaveApplyIn,
    tenant_id: int = Depends(get_tenant_id),
    session: AsyncSession = Depends(get_session),
    user: User = Depends(require_permission("hr.leave.apply_own", "hr.staff.manage")),
) -> dict[str, Any]:
    if body.employee_id is not None:
        caller_emp = await _find_caller_employee(session, tenant_id, user)
        if not user_has_permission(user, "hr.staff.manage") and (not caller_emp or caller_emp.id != body.employee_id):
            raise HTTPException(status.HTTP_403_FORBIDDEN, "Cannot submit leave on behalf of another staff member")
        emp = await require_owned(session, EmployeeProfile, body.employee_id, tenant_id)
    else:
        emp = await _find_caller_employee(session, tenant_id, user)
        if not emp:
            raise HTTPException(
                status.HTTP_404_NOT_FOUND,
                "Your login is not yet linked to an Employee Profile. Ask HR to link your account.",
            )

    lt = await require_owned(session, LeaveType, body.leave_type_id, tenant_id)
    app = await apply_for_leave(
        session,
        tenant_id,
        emp,
        lt,
        body.start_date,
        body.end_date,
        body.total_days,
        body.reason.strip(),
        body.academic_year,
    )
    return {
        "id": app.id,
        "employee_id": app.employee_id,
        "leave_code": lt.code,
        "start_date": app.start_date.isoformat(),
        "end_date": app.end_date.isoformat(),
        "total_days": app.total_days,
        "status": app.status,
    }


@router.post("/leave-applications/{app_id}/review")
async def review_leave_endpoint(
    app_id: int,
    body: LeaveReviewIn,
    tenant_id: int = Depends(get_tenant_id),
    session: AsyncSession = Depends(get_session),
    user: User = Depends(require_permission("hr.leave.approve", "hr.staff.manage")),
) -> dict[str, Any]:
    app = await require_owned(session, LeaveApplication, app_id, tenant_id)
    updated = await review_leave_application(session, tenant_id, app, user.id, body.decision, body.remarks)
    return {
        "id": updated.id,
        "status": updated.status,
        "reviewer_remarks": updated.reviewer_remarks,
    }


@router.delete("/leave-applications/{app_id}", status_code=status.HTTP_204_NO_CONTENT)
async def cancel_leave_application(
    app_id: int,
    tenant_id: int = Depends(get_tenant_id),
    session: AsyncSession = Depends(get_session),
    user: User = Depends(require_permission("hr.leave.apply_own", "hr.staff.manage")),
) -> None:
    app = await require_owned(session, LeaveApplication, app_id, tenant_id)
    if not user_has_permission(user, "hr.staff.manage"):
        emp = await _find_caller_employee(session, tenant_id, user)
        if not emp or emp.id != app.employee_id:
            raise HTTPException(status.HTTP_403_FORBIDDEN, "Not authorized to cancel this leave request")
    if app.status != "PENDING":
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_ENTITY, "Only PENDING applications can be cancelled")
    await session.delete(app)
    await session.commit()


# ---------------------------------------------------------------------------
# Salary Components, Compensation Templates & Payroll Runner
# ---------------------------------------------------------------------------
@router.get("/salary-components")
async def list_salary_components(
    tenant_id: int = Depends(get_tenant_id),
    session: AsyncSession = Depends(get_session),
    _: User = Depends(require_permission("hr.payroll.run", "hr.staff.manage")),
) -> list[dict[str, Any]]:
    await ensure_hr_defaults(session, tenant_id, force_missing=False)
    rows = (
        await session.execute(scoped(select(SalaryComponent), SalaryComponent, tenant_id).order_by(SalaryComponent.id))
    ).scalars().all()
    return [
        {
            "id": r.id,
            "code": r.code,
            "name": r.name,
            "component_type": r.component_type,
            "calc_mode": r.calc_mode,
            "default_value": r.default_value,
            "is_taxable": r.is_taxable,
            "is_active": r.is_active,
        }
        for r in rows
    ]


@router.post("/salary-components", status_code=status.HTTP_201_CREATED)
async def create_salary_component(
    body: SalaryComponentIn,
    tenant_id: int = Depends(get_tenant_id),
    session: AsyncSession = Depends(get_session),
    _: User = Depends(require_permission("hr.payroll.run", "hr.staff.manage")),
) -> dict[str, Any]:
    code = body.code.strip().upper()
    dup = (
        await session.execute(scoped(select(SalaryComponent), SalaryComponent, tenant_id).where(SalaryComponent.code == code))
    ).scalar_one_or_none()
    if dup:
        raise HTTPException(status.HTTP_409_CONFLICT, f"Component code {code} already exists")

    comp = SalaryComponent(
        tenant_id=tenant_id,
        code=code,
        name=body.name.strip(),
        component_type=body.component_type.upper(),
        calc_mode=body.calc_mode.upper(),
        default_value=body.default_value,
        is_taxable=body.is_taxable,
        is_active=True,
    )
    session.add(comp)
    await session.commit()
    await session.refresh(comp)
    return {
        "id": comp.id,
        "code": comp.code,
        "name": comp.name,
        "component_type": comp.component_type,
        "calc_mode": comp.calc_mode,
        "default_value": comp.default_value,
        "is_taxable": comp.is_taxable,
    }


@router.delete("/salary-components/{comp_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_salary_component(
    comp_id: int,
    tenant_id: int = Depends(get_tenant_id),
    session: AsyncSession = Depends(get_session),
    _: User = Depends(require_permission("hr.payroll.run", "hr.staff.manage")),
) -> None:
    comp = await require_owned(session, SalaryComponent, comp_id, tenant_id)
    await session.delete(comp)
    await session.commit()


@router.put("/employees/{emp_id}/salary-structure")
async def upsert_salary_structure(
    emp_id: int,
    body: EmployeeSalaryStructureIn,
    tenant_id: int = Depends(get_tenant_id),
    session: AsyncSession = Depends(get_session),
    _: User = Depends(require_permission("hr.payroll.run", "hr.staff.manage")),
) -> dict[str, Any]:
    emp = await require_owned(session, EmployeeProfile, emp_id, tenant_id)
    comps = [c.model_dump() for c in body.components]
    _, _, gross, ded, net = compute_salary_breakdown(body.basic_pay, comps)

    struct = (
        await session.execute(
            scoped(select(EmployeeSalaryStructure), EmployeeSalaryStructure, tenant_id).where(
                EmployeeSalaryStructure.employee_id == emp.id
            )
        )
    ).scalar_one_or_none()
    eff_date = body.effective_from or date.today()
    if struct is None:
        struct = EmployeeSalaryStructure(
            tenant_id=tenant_id,
            employee_id=emp.id,
            pay_grade=body.pay_grade,
            basic_pay=round(body.basic_pay, 2),
            components_json=comps,
            gross_monthly=gross,
            total_deductions=ded,
            net_monthly=net,
            effective_from=eff_date,
        )
        session.add(struct)
    else:
        struct.pay_grade = body.pay_grade
        struct.basic_pay = round(body.basic_pay, 2)
        struct.components_json = comps
        struct.gross_monthly = gross
        struct.total_deductions = ded
        struct.net_monthly = net
        struct.effective_from = eff_date

    await session.commit()
    await session.refresh(struct)
    return {
        "id": struct.id,
        "employee_id": emp.id,
        "pay_grade": struct.pay_grade,
        "basic_pay": struct.basic_pay,
        "components": struct.components_json,
        "gross_monthly": struct.gross_monthly,
        "total_deductions": struct.total_deductions,
        "net_monthly": struct.net_monthly,
        "effective_from": struct.effective_from.isoformat(),
    }


@router.get("/payroll-runs")
async def list_payroll_runs(
    tenant_id: int = Depends(get_tenant_id),
    session: AsyncSession = Depends(get_session),
    _: User = Depends(require_permission("hr.payroll.run", "hr.staff.manage")),
) -> list[dict[str, Any]]:
    runs = (
        await session.execute(
            scoped(select(PayrollRun), PayrollRun, tenant_id).order_by(PayrollRun.year.desc(), PayrollRun.month.desc())
        )
    ).scalars().all()
    return [
        {
            "id": r.id,
            "month": r.month,
            "year": r.year,
            "pay_period_label": r.pay_period_label,
            "status": r.status,
            "total_employees": r.total_employees,
            "total_gross": r.total_gross,
            "total_deductions": r.total_deductions,
            "total_net": r.total_net,
        }
        for r in runs
    ]


@router.post("/payroll-runs/execute", status_code=status.HTTP_201_CREATED)
async def execute_payroll_endpoint(
    body: PayrollExecuteIn,
    tenant_id: int = Depends(get_tenant_id),
    session: AsyncSession = Depends(get_session),
    user: User = Depends(require_permission("hr.payroll.run")),
) -> dict[str, Any]:
    run = await run_monthly_payroll(session, tenant_id, user.id, body.month, body.year, body.lop_overrides)
    return {
        "id": run.id,
        "month": run.month,
        "year": run.year,
        "pay_period_label": run.pay_period_label,
        "status": run.status,
        "total_employees": run.total_employees,
        "total_gross": run.total_gross,
        "total_deductions": run.total_deductions,
        "total_net": run.total_net,
    }


@router.get("/payroll-runs/{run_id}/payslips")
async def list_run_payslips(
    run_id: int,
    tenant_id: int = Depends(get_tenant_id),
    session: AsyncSession = Depends(get_session),
    _: User = Depends(require_permission("hr.payroll.run", "hr.staff.manage")),
) -> list[dict[str, Any]]:
    await require_owned(session, PayrollRun, run_id, tenant_id)
    slips = (
        await session.execute(
            scoped(select(Payslip), Payslip, tenant_id)
            .where(Payslip.payroll_run_id == run_id)
            .order_by(Payslip.payslip_no)
        )
    ).scalars().all()
    emps = {
        e.id: e
        for e in (await session.execute(scoped(select(EmployeeProfile), EmployeeProfile, tenant_id))).scalars().all()
    }
    depts = {
        d.id: d.name
        for d in (await session.execute(scoped(select(Department), Department, tenant_id))).scalars().all()
    }
    return [
        _serialize_payslip(
            s,
            emps.get(s.employee_id),
            depts.get(emps[s.employee_id].department_id) if s.employee_id in emps else None,
        )
        for s in slips
    ]


@router.post("/payroll-runs/{run_id}/finalize")
async def finalize_payroll_run(
    run_id: int,
    body: PayrollFinalizeIn,
    tenant_id: int = Depends(get_tenant_id),
    session: AsyncSession = Depends(get_session),
    _: User = Depends(require_permission("hr.payroll.run")),
) -> dict[str, Any]:
    run = await require_owned(session, PayrollRun, run_id, tenant_id)
    run.status = "PAID" if body.mark_paid else "FINALIZED"
    slips = (
        await session.execute(scoped(select(Payslip), Payslip, tenant_id).where(Payslip.payroll_run_id == run.id))
    ).scalars().all()
    if body.mark_paid:
        for idx, s in enumerate(slips, start=1):
            s.payment_status = "PAID"
            if not s.payment_ref:
                s.payment_ref = f"{body.payment_ref_prefix}-{run.year}{run.month:02d}-{idx:04d}"
    await session.commit()
    return {"id": run.id, "status": run.status, "payslips_updated": len(slips)}


@router.get("/payroll-runs/{run_id}/export.xlsx")
async def export_payroll_excel(
    run_id: int,
    tenant_id: int = Depends(get_tenant_id),
    session: AsyncSession = Depends(get_session),
    _: User = Depends(require_permission("hr.payroll.run")),
) -> StreamingResponse:
    run = await require_owned(session, PayrollRun, run_id, tenant_id)
    college = await session.get(College, tenant_id)
    slips = (
        await session.execute(
            scoped(select(Payslip), Payslip, tenant_id).where(Payslip.payroll_run_id == run.id).order_by(Payslip.payslip_no)
        )
    ).scalars().all()
    emps = {
        e.id: e
        for e in (await session.execute(scoped(select(EmployeeProfile), EmployeeProfile, tenant_id))).scalars().all()
    }
    pairs = [(s, emps[s.employee_id]) for s in slips if s.employee_id in emps]
    content = build_payroll_excel_bytes(college.name if college else "Institution", run, pairs)
    filename = f"Payroll_Register_{run.year}_{run.month:02d}.xlsx"
    return StreamingResponse(
        io.BytesIO(content),
        media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )


# ---------------------------------------------------------------------------
# Self-Service Payslips & Official Printable / PDF Payslip
# ---------------------------------------------------------------------------
@router.get("/my-payslips")
async def get_my_payslips(
    tenant_id: int = Depends(get_tenant_id),
    session: AsyncSession = Depends(get_session),
    user: User = Depends(require_permission("hr.payslip.view_own", "hr.payroll.run", "hr.staff.manage")),
) -> list[dict[str, Any]]:
    emp = await _find_caller_employee(session, tenant_id, user)
    if not emp:
        return []
    dept_name = None
    if emp.department_id:
        d = await session.get(Department, emp.department_id)
        dept_name = d.name if d else None
    slips = (
        await session.execute(
            scoped(select(Payslip), Payslip, tenant_id)
            .where(Payslip.employee_id == emp.id)
            .order_by(Payslip.year.desc(), Payslip.month.desc())
        )
    ).scalars().all()
    return [_serialize_payslip(s, emp, dept_name) for s in slips]


async def _load_authorized_payslip(
    session: AsyncSession, tenant_id: int, user: User, payslip_id: int
) -> tuple[Payslip, EmployeeProfile, str | None, College | None]:
    slip = await require_owned(session, Payslip, payslip_id, tenant_id)
    emp = await require_owned(session, EmployeeProfile, slip.employee_id, tenant_id)
    is_manager = user_has_permission(user, "hr.payroll.run", "hr.staff.manage")
    if not is_manager:
        caller_emp = await _find_caller_employee(session, tenant_id, user)
        if not caller_emp or caller_emp.id != slip.employee_id:
            raise HTTPException(status.HTTP_403_FORBIDDEN, "Cannot access another employee's payslip")
    dept_name = None
    if emp.department_id:
        d = await session.get(Department, emp.department_id)
        dept_name = d.name if d else None
    college = await session.get(College, tenant_id)
    return slip, emp, dept_name, college


@router.get("/payslips/{payslip_id}")
async def get_payslip_details(
    payslip_id: int,
    tenant_id: int = Depends(get_tenant_id),
    session: AsyncSession = Depends(get_session),
    user: User = Depends(require_permission("hr.payslip.view_own", "hr.payroll.run", "hr.staff.manage")),
) -> dict[str, Any]:
    slip, emp, dept_name, college = await _load_authorized_payslip(session, tenant_id, user, payslip_id)
    data = _serialize_payslip(slip, emp, dept_name)
    data["college"] = {
        "name": college.name if college else "Institution",
        "code": college.code if college else "INST",
        "logo_url": college.logo_url if college else None,
    }
    data["employee_meta"] = {
        "pan_number": emp.pan_number,
        "uan_pf_number": emp.uan_pf_number,
        "bank_name": emp.bank_name,
        "bank_account_no": emp.bank_account_no,
        "ifsc_code": emp.ifsc_code,
        "date_of_joining": emp.date_of_joining.isoformat() if emp.date_of_joining else None,
    }
    return data


@router.get("/payslips/{payslip_id}/pdf")
async def download_payslip_pdf(
    payslip_id: int,
    tenant_id: int = Depends(get_tenant_id),
    session: AsyncSession = Depends(get_session),
    user: User = Depends(require_permission("hr.payslip.view_own", "hr.payroll.run", "hr.staff.manage")),
) -> StreamingResponse:
    slip, emp, dept_name, college = await _load_authorized_payslip(session, tenant_id, user, payslip_id)
    pdf_bytes = build_payslip_pdf_bytes(
        college.name if college else "Institution",
        college.code if college else "INST",
        emp,
        slip,
        dept_name,
    )
    return StreamingResponse(
        io.BytesIO(pdf_bytes),
        media_type="application/pdf",
        headers={"Content-Disposition": f'attachment; filename="{slip.payslip_no}.pdf"'},
    )

