"""HR, Staff Profiles, Leave Ledger & Monthly Payroll Engine (Multi-Tenant B2B SaaS)."""
from __future__ import annotations

import calendar
import io
from datetime import date, datetime, timezone
from typing import Any

from fastapi import HTTPException, status
from openpyxl import Workbook
from openpyxl.styles import Alignment, Font, PatternFill
from sqlalchemy import delete, func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.enums import Role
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
from app.models.institution import TenantInstitutionConfig, TenantRole, UserRoleAssignment
from app.models.user import User
from app.tenancy import scoped

MONTH_NAMES = [
    "", "January", "February", "March", "April", "May", "June",
    "July", "August", "September", "October", "November", "December",
]


def _leave_type_applies(cadre_type: str, applicable_to: str) -> bool:
    if applicable_to == "ALL":
        return True
    if applicable_to == "TEACHING":
        return cadre_type == "TEACHING"
    if applicable_to == "NON_TEACHING":
        return cadre_type != "TEACHING"
    return True


async def ensure_hr_defaults(
    session: AsyncSession, tenant_id: int, force_missing: bool = False
) -> dict[str, int]:
    """Seed School-appropriate or College-appropriate Leave Types & Salary Components."""
    cfg = (
        await session.execute(scoped(select(TenantInstitutionConfig), TenantInstitutionConfig, tenant_id))
    ).scalar_one_or_none()
    is_school = bool(cfg and cfg.institution_type == "SCHOOL_K12")

    existing_leave_codes = set(
        (await session.execute(scoped(select(LeaveType.code), LeaveType, tenant_id))).scalars().all()
    )
    existing_comp_codes = set(
        (await session.execute(scoped(select(SalaryComponent.code), SalaryComponent, tenant_id))).scalars().all()
    )

    created_leaves = 0
    created_comps = 0

    if not existing_leave_codes or force_missing:
        leave_presets = (
            [
                {"code": "CL", "name": "Casual Leave", "annual_quota": 12.0, "is_paid": True, "carry_forward": False, "applicable_to": "ALL"},
                {"code": "ML", "name": "Medical Leave", "annual_quota": 10.0, "is_paid": True, "carry_forward": False, "applicable_to": "ALL"},
                {"code": "VACATION", "name": "Summer / Term Vacation Leave", "annual_quota": 15.0, "is_paid": True, "carry_forward": False, "applicable_to": "TEACHING"},
                {"code": "MATERNITY", "name": "Maternity / Child Care Leave", "annual_quota": 90.0, "is_paid": True, "carry_forward": False, "applicable_to": "ALL"},
                {"code": "LWP", "name": "Loss of Pay (Unpaid)", "annual_quota": 0.0, "is_paid": False, "carry_forward": False, "applicable_to": "ALL"},
            ]
            if is_school
            else [
                {"code": "CL", "name": "Casual Leave", "annual_quota": 12.0, "is_paid": True, "carry_forward": False, "applicable_to": "ALL"},
                {"code": "ML", "name": "Medical Leave", "annual_quota": 12.0, "is_paid": True, "carry_forward": False, "applicable_to": "ALL"},
                {"code": "EL", "name": "Earned Leave", "annual_quota": 15.0, "is_paid": True, "carry_forward": True, "applicable_to": "ALL"},
                {"code": "OD", "name": "On-Duty (Valuation / BoS / Conference)", "annual_quota": 15.0, "is_paid": True, "carry_forward": False, "applicable_to": "TEACHING"},
                {"code": "LWP", "name": "Loss of Pay (Unpaid)", "annual_quota": 0.0, "is_paid": False, "carry_forward": False, "applicable_to": "ALL"},
            ]
        )
        for item in leave_presets:
            if item["code"] not in existing_leave_codes:
                session.add(LeaveType(tenant_id=tenant_id, **item))
                created_leaves += 1

    if not existing_comp_codes or force_missing:
        comp_presets = (
            [
                {"code": "DA", "name": "Dearness Allowance", "component_type": "EARNING", "calc_mode": "PCT_OF_BASIC", "default_value": 30.0},
                {"code": "HRA", "name": "House Rent Allowance", "component_type": "EARNING", "calc_mode": "PCT_OF_BASIC", "default_value": 15.0},
                {"code": "CLASS_ALLOW", "name": "Class Teacher Allowance", "component_type": "EARNING", "calc_mode": "FIXED", "default_value": 1500.0},
                {"code": "PF", "name": "Employee Provident Fund", "component_type": "DEDUCTION", "calc_mode": "PCT_OF_BASIC", "default_value": 12.0, "is_taxable": False},
                {"code": "PT", "name": "Professional Tax", "component_type": "DEDUCTION", "calc_mode": "FIXED", "default_value": 200.0, "is_taxable": False},
            ]
            if is_school
            else [
                {"code": "DA", "name": "Dearness Allowance (CPC)", "component_type": "EARNING", "calc_mode": "PCT_OF_BASIC", "default_value": 50.0},
                {"code": "HRA", "name": "House Rent Allowance", "component_type": "EARNING", "calc_mode": "PCT_OF_BASIC", "default_value": 20.0},
                {"code": "AGP", "name": "Academic / Research Allowance", "component_type": "EARNING", "calc_mode": "FIXED", "default_value": 6000.0},
                {"code": "PF", "name": "EPF / NPS Contribution", "component_type": "DEDUCTION", "calc_mode": "PCT_OF_BASIC", "default_value": 12.0, "is_taxable": False},
                {"code": "PT", "name": "Professional Tax", "component_type": "DEDUCTION", "calc_mode": "FIXED", "default_value": 200.0, "is_taxable": False},
                {"code": "TDS", "name": "Income Tax (TDS)", "component_type": "DEDUCTION", "calc_mode": "FIXED", "default_value": 0.0, "is_taxable": False},
            ]
        )
        for item in comp_presets:
            if item["code"] not in existing_comp_codes:
                session.add(SalaryComponent(tenant_id=tenant_id, **item))
                created_comps += 1

    if created_leaves or created_comps:
        await session.commit()

    return {"created_leave_types": created_leaves, "created_salary_components": created_comps}


async def sync_employee_leave_balances(
    session: AsyncSession,
    tenant_id: int,
    employee: EmployeeProfile,
    academic_year: str = "2026-2027",
) -> list[LeaveBalance]:
    """Ensure balance rows exist for every applicable leave type for the employee & year."""
    leave_types = (
        await session.execute(scoped(select(LeaveType), LeaveType, tenant_id).order_by(LeaveType.id))
    ).scalars().all()
    existing_rows = (
        await session.execute(
            scoped(select(LeaveBalance), LeaveBalance, tenant_id).where(
                LeaveBalance.employee_id == employee.id,
                LeaveBalance.academic_year == academic_year,
            )
        )
    ).scalars().all()
    by_type = {b.leave_type_id: b for b in existing_rows}

    added = False
    for lt in leave_types:
        if lt.id not in by_type and _leave_type_applies(employee.cadre_type, lt.applicable_to):
            bal = LeaveBalance(
                tenant_id=tenant_id,
                employee_id=employee.id,
                leave_type_id=lt.id,
                academic_year=academic_year,
                allocated_days=lt.annual_quota,
                used_days=0.0,
            )
            session.add(bal)
            by_type[lt.id] = bal
            added = True
    if added:
        await session.flush()

    return list(by_type.values())


async def apply_for_leave(
    session: AsyncSession,
    tenant_id: int,
    employee: EmployeeProfile,
    leave_type: LeaveType,
    start_date: date,
    end_date: date,
    total_days: float | None,
    reason: str,
    academic_year: str = "2026-2027",
) -> LeaveApplication:
    if end_date < start_date:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_ENTITY, "End date cannot precede start date")

    calc_days = float((end_date - start_date).days + 1)
    days = float(total_days) if total_days is not None else calc_days
    if days <= 0 or days > calc_days + 0.01:
        raise HTTPException(
            status.HTTP_422_UNPROCESSABLE_ENTITY,
            f"total_days ({days}) must be > 0 and not exceed date span ({calc_days} days)",
        )

    if not _leave_type_applies(employee.cadre_type, leave_type.applicable_to):
        raise HTTPException(
            status.HTTP_422_UNPROCESSABLE_ENTITY,
            f"Leave type {leave_type.code} applies to {leave_type.applicable_to} cadre only",
        )

    await sync_employee_leave_balances(session, tenant_id, employee, academic_year)

    if leave_type.is_paid:
        bal = (
            await session.execute(
                scoped(select(LeaveBalance), LeaveBalance, tenant_id).where(
                    LeaveBalance.employee_id == employee.id,
                    LeaveBalance.leave_type_id == leave_type.id,
                    LeaveBalance.academic_year == academic_year,
                )
            )
        ).scalar_one_or_none()
        remaining = (bal.allocated_days - bal.used_days) if bal else leave_type.annual_quota
        if remaining + 1e-6 < days:
            raise HTTPException(
                status.HTTP_422_UNPROCESSABLE_ENTITY,
                f"Insufficient {leave_type.code} leave balance ({remaining:.1f} days remaining; requested {days:.1f}). Use LWP for unpaid leave.",
            )

    app = LeaveApplication(
        tenant_id=tenant_id,
        employee_id=employee.id,
        leave_type_id=leave_type.id,
        academic_year=academic_year,
        start_date=start_date,
        end_date=end_date,
        total_days=days,
        reason=reason,
        status="PENDING",
    )
    session.add(app)
    await session.commit()
    await session.refresh(app)
    return app


async def review_leave_application(
    session: AsyncSession,
    tenant_id: int,
    app: LeaveApplication,
    reviewer_id: int,
    decision: str,
    remarks: str | None = None,
) -> LeaveApplication:
    dec = decision.upper().strip()
    if dec not in ("APPROVED", "REJECTED"):
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_ENTITY, "decision must be APPROVED or REJECTED")
    if app.status != "PENDING":
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_ENTITY, f"Leave application is already {app.status}")

    leave_type = (
        await session.execute(scoped(select(LeaveType), LeaveType, tenant_id).where(LeaveType.id == app.leave_type_id))
    ).scalar_one()

    if dec == "APPROVED" and leave_type.is_paid:
        bal = (
            await session.execute(
                scoped(select(LeaveBalance), LeaveBalance, tenant_id).where(
                    LeaveBalance.employee_id == app.employee_id,
                    LeaveBalance.leave_type_id == app.leave_type_id,
                    LeaveBalance.academic_year == app.academic_year,
                )
            )
        ).scalar_one_or_none()
        if bal is None:
            bal = LeaveBalance(
                tenant_id=tenant_id,
                employee_id=app.employee_id,
                leave_type_id=app.leave_type_id,
                academic_year=app.academic_year,
                allocated_days=leave_type.annual_quota,
                used_days=0.0,
            )
            session.add(bal)
            await session.flush()

        remaining = bal.allocated_days - bal.used_days
        if remaining + 1e-6 < app.total_days:
            raise HTTPException(
                status.HTTP_422_UNPROCESSABLE_ENTITY,
                f"Cannot approve: remaining {leave_type.code} balance is {remaining:.1f} days",
            )
        bal.used_days = round(bal.used_days + app.total_days, 2)

    app.status = dec
    app.reviewed_by_id = reviewer_id
    app.reviewed_at = datetime.now(timezone.utc)
    app.reviewer_remarks = remarks
    await session.commit()
    await session.refresh(app)
    return app


def compute_salary_breakdown(
    basic_pay: float, components: list[dict[str, Any]]
) -> tuple[list[dict[str, Any]], list[dict[str, Any]], float, float, float]:
    """Compute itemized Earnings, Deductions, Gross, Total Deductions, Net."""
    earnings: list[dict[str, Any]] = [{"code": "BASIC", "name": "Basic Pay", "amount": round(basic_pay, 2)}]
    deductions: list[dict[str, Any]] = []

    for comp in components:
        ctype = str(comp.get("type") or comp.get("component_type") or "EARNING").upper()
        cmode = str(comp.get("calc_mode") or "FIXED").upper()
        val = float(comp.get("value") or 0.0)
        amount = round(basic_pay * (val / 100.0), 2) if cmode == "PCT_OF_BASIC" else round(val, 2)
        row = {"code": str(comp.get("code", "")), "name": str(comp.get("name", "")), "amount": amount}
        if ctype == "DEDUCTION":
            deductions.append(row)
        else:
            earnings.append(row)

    gross = round(sum(e["amount"] for e in earnings), 2)
    tot_ded = round(sum(d["amount"] for d in deductions), 2)
    net = round(max(0.0, gross - tot_ded), 2)
    return earnings, deductions, gross, tot_ded, net


def _overlap_days_in_month(app: LeaveApplication, month_start: date, month_end: date) -> float:
    start = max(app.start_date, month_start)
    end = min(app.end_date, month_end)
    if end < start:
        return 0.0
    span_days = float((end - start).days + 1)
    if app.start_date == app.end_date and app.total_days < 1.0:
        return float(app.total_days)
    return min(span_days, float(app.total_days))


async def run_monthly_payroll(
    session: AsyncSession,
    tenant_id: int,
    run_by_id: int,
    month: int,
    year: int,
    lop_overrides: dict[int, float] | None = None,
) -> PayrollRun:
    """Execute monthly payroll batch for all active staff with salary structures."""
    if not (1 <= month <= 12) or not (2000 <= year <= 2100):
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_ENTITY, "Invalid payroll month or year")

    period_label = f"{MONTH_NAMES[month]} {year}"
    existing = (
        await session.execute(
            scoped(select(PayrollRun), PayrollRun, tenant_id).where(
                PayrollRun.month == month,
                PayrollRun.year == year,
            )
        )
    ).scalar_one_or_none()

    if existing:
        if existing.status in ("FINALIZED", "PAID"):
            raise HTTPException(
                status.HTTP_409_CONFLICT,
                f"Payroll run for {period_label} is already {existing.status}",
            )
        await session.execute(delete(Payslip).where(Payslip.payroll_run_id == existing.id))
        run = existing
        run.run_by_id = run_by_id
    else:
        run = PayrollRun(
            tenant_id=tenant_id,
            month=month,
            year=year,
            pay_period_label=period_label,
            status="DRAFT",
            run_by_id=run_by_id,
        )
        session.add(run)
        await session.flush()

    rows = (
        await session.execute(
            select(EmployeeProfile, EmployeeSalaryStructure)
            .join(EmployeeSalaryStructure, EmployeeSalaryStructure.employee_id == EmployeeProfile.id)
            .where(
                EmployeeProfile.tenant_id == tenant_id,
                EmployeeProfile.is_active.is_(True),
            )
            .order_by(EmployeeProfile.employee_code)
        )
    ).all()

    if not rows:
        raise HTTPException(
            status.HTTP_422_UNPROCESSABLE_ENTITY,
            "No active employees have configured salary structures yet.",
        )

    working_days = calendar.monthrange(year, month)[1]
    month_start = date(year, month, 1)
    month_end = date(year, month, working_days)

    # Fetch approved unpaid leaves overlapping this month
    unpaid_apps = (
        await session.execute(
            select(LeaveApplication)
            .join(LeaveType, LeaveType.id == LeaveApplication.leave_type_id)
            .where(
                LeaveApplication.tenant_id == tenant_id,
                LeaveApplication.status == "APPROVED",
                LeaveType.is_paid.is_(False),
                LeaveApplication.start_date <= month_end,
                LeaveApplication.end_date >= month_start,
            )
        )
    ).scalars().all()

    lop_by_emp: dict[int, float] = {}
    for app in unpaid_apps:
        lop_by_emp[app.employee_id] = lop_by_emp.get(app.employee_id, 0.0) + _overlap_days_in_month(
            app, month_start, month_end
        )
    if lop_overrides:
        for emp_id, val in lop_overrides.items():
            lop_by_emp[int(emp_id)] = max(0.0, float(val))

    total_gross = 0.0
    total_ded = 0.0
    total_net = 0.0

    for emp, struct in rows:
        earnings, base_deductions, base_gross, base_tot_ded, _ = compute_salary_breakdown(
            struct.basic_pay, struct.components_json or []
        )
        lop_days = min(float(working_days), round(lop_by_emp.get(emp.id, 0.0), 2))
        paid_days = round(max(0.0, float(working_days) - lop_days), 2)

        deductions = list(base_deductions)
        lop_amount = 0.0
        if lop_days > 0:
            lop_amount = round((base_gross / float(working_days)) * lop_days, 2)
            deductions.append({"code": "LOP", "name": f"Loss of Pay ({lop_days:g} days)", "amount": lop_amount})

        emp_ded = round(base_tot_ded + lop_amount, 2)
        emp_net = round(max(0.0, base_gross - emp_ded), 2)

        slip = Payslip(
            tenant_id=tenant_id,
            payroll_run_id=run.id,
            employee_id=emp.id,
            payslip_no=f"PAY-{year}{month:02d}-{emp.employee_code}",
            month=month,
            year=year,
            working_days=working_days,
            paid_days=paid_days,
            lop_days=lop_days,
            basic_pay=round(struct.basic_pay, 2),
            earnings_json=earnings,
            deductions_json=deductions,
            gross_earnings=base_gross,
            total_deductions=emp_ded,
            net_pay=emp_net,
            payment_status="GENERATED",
        )
        session.add(slip)
        total_gross += base_gross
        total_ded += emp_ded
        total_net += emp_net

    run.total_employees = len(rows)
    run.total_gross = round(total_gross, 2)
    run.total_deductions = round(total_ded, 2)
    run.total_net = round(total_net, 2)
    await session.commit()
    await session.refresh(run)
    return run


async def get_hr_analytics(session: AsyncSession, tenant_id: int) -> dict[str, Any]:
    total_staff = (
        await session.execute(scoped(select(func.count(EmployeeProfile.id)), EmployeeProfile, tenant_id))
    ).scalar_one()
    active_staff = (
        await session.execute(
            scoped(select(func.count(EmployeeProfile.id)), EmployeeProfile, tenant_id).where(
                EmployeeProfile.is_active.is_(True)
            )
        )
    ).scalar_one()
    teaching_staff = (
        await session.execute(
            scoped(select(func.count(EmployeeProfile.id)), EmployeeProfile, tenant_id).where(
                EmployeeProfile.is_active.is_(True),
                EmployeeProfile.cadre_type == "TEACHING",
            )
        )
    ).scalar_one()
    phd_count = (
        await session.execute(
            scoped(select(func.count(EmployeeProfile.id)), EmployeeProfile, tenant_id).where(
                EmployeeProfile.is_active.is_(True),
                EmployeeProfile.phd_awarded.is_(True),
            )
        )
    ).scalar_one()
    bed_count = (
        await session.execute(
            scoped(select(func.count(EmployeeProfile.id)), EmployeeProfile, tenant_id).where(
                EmployeeProfile.is_active.is_(True),
                EmployeeProfile.bed_ctet_qualified.is_(True),
            )
        )
    ).scalar_one()
    pending_leaves = (
        await session.execute(
            scoped(select(func.count(LeaveApplication.id)), LeaveApplication, tenant_id).where(
                LeaveApplication.status == "PENDING"
            )
        )
    ).scalar_one()
    configured_payroll = (
        await session.execute(scoped(select(func.count(EmployeeSalaryStructure.id)), EmployeeSalaryStructure, tenant_id))
    ).scalar_one()
    latest_run = (
        await session.execute(
            scoped(select(PayrollRun), PayrollRun, tenant_id).order_by(PayrollRun.year.desc(), PayrollRun.month.desc()).limit(1)
        )
    ).scalar_one_or_none()

    unsynced_users, _, _, _ = await _collect_unsynced_staff_users(session, tenant_id)

    return {
        "total_staff": total_staff,
        "active_staff": active_staff,
        "teaching_staff": teaching_staff,
        "phd_count": phd_count,
        "bed_ctet_count": bed_count,
        "pending_leaves": pending_leaves,
        "salary_configured_count": configured_payroll,
        "unsynced_staff_users_count": len(unsynced_users),
        "latest_payroll": (
            {
                "id": latest_run.id,
                "pay_period_label": latest_run.pay_period_label,
                "status": latest_run.status,
                "total_employees": latest_run.total_employees,
                "total_net": latest_run.total_net,
            }
            if latest_run
            else None
        ),
    }


_ROLE_HR_DEFAULTS: dict[str, tuple[str, str]] = {
    Role.IQAC.value: ("IQAC / Principal", "ADMIN"),
    Role.HOD.value: ("Head of Department", "TEACHING"),
    Role.BOS.value: ("Board of Studies Member", "TEACHING"),
    Role.MODULE_COORDINATOR.value: ("Module Coordinator", "TEACHING"),
    Role.FACULTY.value: ("Faculty", "TEACHING"),
}


def _derive_hr_name(u: User) -> str:
    if u.full_name and u.full_name.strip():
        return u.full_name.strip()
    local = u.email.split("@")[0].replace(".", " ").replace("_", " ").strip()
    return local.title() if local else f"Staff #{u.id}"


def _next_unique_emp_code(preferred: str | None, user_id: int, used_codes: set[str]) -> str:
    if preferred and preferred.strip():
        cand = preferred.strip()[:40]
        if cand.lower() not in used_codes:
            used_codes.add(cand.lower())
            return cand
    base = f"EMP-{user_id:03d}"
    cand = base
    suffix = 1
    while cand.lower() in used_codes:
        cand = f"{base}-{suffix}"
        suffix += 1
    used_codes.add(cand.lower())
    return cand


async def _collect_unsynced_staff_users(
    session: AsyncSession, tenant_id: int
) -> tuple[list[User], dict[int, EmployeeProfile], dict[str, EmployeeProfile], set[str]]:
    emps = (
        await session.execute(scoped(select(EmployeeProfile), EmployeeProfile, tenant_id))
    ).scalars().all()
    by_user_id = {e.user_id: e for e in emps if e.user_id is not None}
    by_email = {e.email.strip().lower(): e for e in emps if e.email and e.email.strip()}
    used_codes = {e.employee_code.strip().lower() for e in emps if e.employee_code}

    portal_scopes = {
        uid: scope
        for uid, scope in (
            await session.execute(
                select(UserRoleAssignment.user_id, TenantRole.portal_scope)
                .join(TenantRole, TenantRole.id == UserRoleAssignment.tenant_role_id)
                .where(UserRoleAssignment.tenant_id == tenant_id)
            )
        ).all()
    }

    users = (
        await session.execute(
            select(User)
            .where(User.college_id == tenant_id, User.is_active.is_(True))
            .order_by(User.id)
        )
    ).scalars().all()

    eligible_unsynced: list[User] = []
    for u in users:
        if u.role == Role.SUPER_ADMIN:
            continue
        if portal_scopes.get(u.id) in ("STUDENT", "PARENT"):
            continue
        if u.id in by_user_id:
            continue
        eligible_unsynced.append(u)

    return eligible_unsynced, by_user_id, by_email, used_codes


async def create_hr_profile_from_user(
    session: AsyncSession,
    tenant_id: int,
    u: User,
    used_codes: set[str] | None = None,
) -> EmployeeProfile:
    if used_codes is None:
        used_codes = {
            row[0].strip().lower()
            for row in (
                await session.execute(
                    select(EmployeeProfile.employee_code).where(EmployeeProfile.tenant_id == tenant_id)
                )
            ).all()
            if row[0]
        }

    default_desig, default_cadre = _ROLE_HR_DEFAULTS.get(u.role.value, ("Faculty", "TEACHING"))
    emp_code = _next_unique_emp_code(u.employee_code, u.id, used_codes)
    emp = EmployeeProfile(
        tenant_id=tenant_id,
        user_id=u.id,
        department_id=u.department_id,
        employee_code=emp_code,
        full_name=_derive_hr_name(u),
        email=u.email,
        phone=u.phone,
        designation=u.designation or default_desig,
        cadre_type=default_cadre,
        employment_type="PERMANENT",
        date_of_joining=u.date_of_joining,
        highest_qualification=u.highest_qualification,
        specialization=u.specialization,
        experience_years=float(u.experience_years) if u.experience_years is not None else 0.0,
        phd_awarded=bool(u.phd_awarded),
        net_set_qualified=bool(u.net_set_qualified),
        bed_ctet_qualified=bool(u.bed_ctet_qualified),
        is_active=u.is_active,
    )
    session.add(emp)
    await session.flush()
    await sync_employee_leave_balances(session, tenant_id, emp)
    return emp


async def sync_staff_users_to_hr(session: AsyncSession, tenant_id: int) -> dict[str, int]:
    """Create/link EmployeeProfile rows for all active staff Users missing from HR."""
    await ensure_hr_defaults(session, tenant_id, force_missing=False)
    unsynced, _, by_email, used_codes = await _collect_unsynced_staff_users(session, tenant_id)

    created_count = 0
    linked_count = 0
    for u in unsynced:
        matched = by_email.get(u.email.strip().lower())
        if matched is not None:
            if matched.user_id is None:
                matched.user_id = u.id
                linked_count += 1
            if not matched.phone and u.phone:
                matched.phone = u.phone
            if matched.department_id is None and u.department_id is not None:
                matched.department_id = u.department_id
            if not matched.highest_qualification and u.highest_qualification:
                matched.highest_qualification = u.highest_qualification
            continue

        emp = await create_hr_profile_from_user(session, tenant_id, u, used_codes=used_codes)
        by_email[u.email.strip().lower()] = emp
        created_count += 1

    await session.commit()
    return {
        "created_count": created_count,
        "linked_count": linked_count,
    }


def _pdf_escape(s: str) -> str:
    cleaned = "".join(ch if 32 <= ord(ch) < 127 else " " for ch in s.replace("₹", "Rs."))
    return cleaned.replace("\\", "\\\\").replace("(", "\\(").replace(")", "\\)")


def build_payslip_pdf_bytes(
    college_name: str,
    college_code: str,
    emp: EmployeeProfile,
    payslip: Payslip,
    department_name: str | None = None,
) -> bytes:
    """Generate a lightweight, standards-compliant single-page PDF payslip (zero extra dependencies)."""
    period = f"{MONTH_NAMES[payslip.month]} {payslip.year}"
    cmds: list[str] = ["BT"]

    def add_line(x: int, y: int, text: str, size: int = 10, bold: bool = False) -> None:
        font = "/F2" if bold else "/F1"
        cmds.append(f"{font} {size} Tf 1 0 0 1 {x} {y} Tm ({_pdf_escape(text)}) Tj")

    add_line(45, 790, f"{college_name} ({college_code})", 15, True)
    add_line(45, 772, f"OFFICIAL MONTHLY SALARY PAYSLIP  -  {period.upper()}", 10, True)
    add_line(45, 754, f"Payslip No: {payslip.payslip_no}     Status: {payslip.payment_status}", 9, False)
    add_line(45, 738, "-" * 92, 9, False)

    add_line(45, 720, f"Employee Code : {emp.employee_code}", 10, True)
    add_line(310, 720, f"Name          : {emp.full_name}", 10, True)
    add_line(45, 704, f"Designation   : {emp.designation}", 9, False)
    add_line(310, 704, f"Department    : {department_name or 'General'}", 9, False)
    add_line(45, 688, f"PAN / UAN PF  : {emp.pan_number or '-'} / {emp.uan_pf_number or '-'}", 9, False)
    add_line(310, 688, f"Bank Account  : {emp.bank_name or '-'} ({emp.bank_account_no or '-'})", 9, False)
    add_line(45, 672, f"Working Days  : {payslip.working_days}    Paid Days: {payslip.paid_days:g}    LOP Days: {payslip.lop_days:g}", 9, False)
    add_line(45, 656, "-" * 92, 9, False)

    add_line(45, 638, "EARNINGS", 11, True)
    add_line(315, 638, "DEDUCTIONS", 11, True)

    y_left = 618
    for row in payslip.earnings_json or []:
        add_line(45, y_left, f"{row['name'][:30]} ({row['code']})", 9, False)
        add_line(225, y_left, f"Rs. {row['amount']:,.2f}", 9, False)
        y_left -= 16

    y_right = 618
    for row in payslip.deductions_json or []:
        add_line(315, y_right, f"{row['name'][:30]} ({row['code']})", 9, False)
        add_line(495, y_right, f"Rs. {row['amount']:,.2f}", 9, False)
        y_right -= 16

    y_bottom = min(y_left, y_right) - 18
    add_line(45, y_bottom, "-" * 92, 9, False)
    add_line(45, y_bottom - 18, f"Gross Earnings : Rs. {payslip.gross_earnings:,.2f}", 10, True)
    add_line(315, y_bottom - 18, f"Total Deductions : Rs. {payslip.total_deductions:,.2f}", 10, True)
    add_line(45, y_bottom - 42, f"NET SALARY PAYABLE : Rs. {payslip.net_pay:,.2f}", 13, True)
    if payslip.payment_ref:
        add_line(45, y_bottom - 62, f"Payment Reference : {payslip.payment_ref}", 9, False)
    add_line(45, 70, "This is a system-generated payslip and does not require a physical signature.", 8, False)
    cmds.append("ET")

    stream_data = "\n".join(cmds).encode("latin-1")

    objects: list[bytes] = [
        b"1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj\n",
        b"2 0 obj << /Type /Pages /Kids [3 0 R] /Count 1 >> endobj\n",
        b"3 0 obj << /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents 4 0 R /Resources << /Font << /F1 5 0 R /F2 6 0 R >> >> >> endobj\n",
        f"4 0 obj << /Length {len(stream_data)} >> stream\n".encode("ascii") + stream_data + b"\nendstream endobj\n",
        b"5 0 obj << /Type /Font /Subtype /Type1 /BaseFont /Helvetica >> endobj\n",
        b"6 0 obj << /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >> endobj\n",
    ]

    out = bytearray(b"%PDF-1.4\n")
    offsets: list[int] = [0]
    for obj in objects:
        offsets.append(len(out))
        out.extend(obj)

    xref_pos = len(out)
    out.extend(f"xref\n0 {len(objects) + 1}\n0000000000 65535 f \n".encode("ascii"))
    for off in offsets[1:]:
        out.extend(f"{off:010d} 00000 n \n".encode("ascii"))
    out.extend(
        f"trailer << /Size {len(objects) + 1} /Root 1 0 R >>\nstartxref\n{xref_pos}\n%%EOF\n".encode("ascii")
    )
    return bytes(out)


def build_payroll_excel_bytes(
    college_name: str,
    run: PayrollRun,
    slips: list[tuple[Payslip, EmployeeProfile]],
) -> bytes:
    """Build multi-column Bank Advice & Payroll Summary Excel register."""
    wb = Workbook()
    ws = wb.active
    ws.title = "Payroll Register"

    header_fill = PatternFill(start_color="312E81", end_color="312E81", fill_type="solid")
    header_font = Font(color="FFFFFF", bold=True, size=11)

    ws.merge_cells("A1:K1")
    ws["A1"] = f"{college_name} — Payroll Register ({run.pay_period_label}) [{run.status}]"
    ws["A1"].font = Font(bold=True, size=13, color="1E1B4B")

    headers = [
        "Payslip No", "Emp Code", "Employee Name", "Designation",
        "Bank Name", "Account No", "IFSC", "Paid Days", "Gross (₹)", "Deductions (₹)", "Net Payable (₹)",
    ]
    ws.append([])
    ws.append(headers)
    for col_idx in range(1, len(headers) + 1):
        cell = ws.cell(row=3, column=col_idx)
        cell.fill = header_fill
        cell.font = header_font
        cell.alignment = Alignment(horizontal="center")

    for slip, emp in slips:
        ws.append([
            slip.payslip_no,
            emp.employee_code,
            emp.full_name,
            emp.designation,
            emp.bank_name or "",
            emp.bank_account_no or "",
            emp.ifsc_code or "",
            slip.paid_days,
            slip.gross_earnings,
            slip.total_deductions,
            slip.net_pay,
        ])

    ws.append([
        "TOTAL", "", f"{run.total_employees} Staff", "", "", "", "", "",
        run.total_gross, run.total_deductions, run.total_net,
    ])
    for col_idx, width in enumerate([20, 12, 24, 22, 18, 20, 14, 11, 14, 14, 16], start=1):
        ws.column_dimensions[chr(64 + col_idx)].width = width

    buf = io.BytesIO()
    wb.save(buf)
    return buf.getvalue()

