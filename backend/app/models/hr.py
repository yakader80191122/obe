"""HR, Staff Profiles, Leave Management & Payroll Models (Multi-Tenant B2B SaaS).

Dynamic across K-12 Schools and Colleges/Universities:
- EmployeeProfile: Links staff User accounts (or support staff) with School/College qualifications,
  statutory IDs (PAN, UAN/PF, ESI), and bank details.
- LeaveType / LeaveBalance / LeaveApplication: Dynamic leave policies (CL/ML/Vacation for Schools,
  CL/ML/EL/OD for Colleges, plus LWP) with balance ledger & approval workflow.
- SalaryComponent / EmployeeSalaryStructure: Configurable Earnings & Deductions (% of Basic or Fixed).
- PayrollRun / Payslip: Monthly payroll batch runner with auto Loss-of-Pay (LWP) deduction & payslips.
"""
from __future__ import annotations

from datetime import date, datetime
from typing import Any

from sqlalchemy import JSON, Boolean, Date, DateTime, Float, ForeignKey, Integer, String, Text, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column

from app.models.base import Base, TenantMixin, TimestampMixin


class EmployeeProfile(Base, TenantMixin, TimestampMixin):
    """Master staff directory record (Faculty, Teachers, Admin, Support Staff)."""
    __tablename__ = "hr_employees"
    __table_args__ = (UniqueConstraint("tenant_id", "employee_code", name="uq_hr_employee_code"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int | None] = mapped_column(
        ForeignKey("users.id", ondelete="SET NULL"), nullable=True, index=True
    )
    department_id: Mapped[int | None] = mapped_column(
        ForeignKey("departments.id", ondelete="SET NULL"), nullable=True, index=True
    )

    employee_code: Mapped[str] = mapped_column(String(40), index=True)
    full_name: Mapped[str] = mapped_column(String(150), index=True)
    email: Mapped[str | None] = mapped_column(String(255), nullable=True)
    phone: Mapped[str | None] = mapped_column(String(40), nullable=True)

    designation: Mapped[str] = mapped_column(String(120), default="Faculty")
    # TEACHING | NON_TEACHING | ADMIN | SUPPORT
    cadre_type: Mapped[str] = mapped_column(String(30), default="TEACHING", index=True)
    # PERMANENT | CONTRACT | VISITING | PROBATION
    employment_type: Mapped[str] = mapped_column(String(30), default="PERMANENT")
    date_of_joining: Mapped[date | None] = mapped_column(Date, nullable=True)

    # Academic & Professional Qualifications (School B.Ed/CTET vs College NET/SET/PhD)
    highest_qualification: Mapped[str | None] = mapped_column(String(120), nullable=True)
    specialization: Mapped[str | None] = mapped_column(String(150), nullable=True)
    experience_years: Mapped[float] = mapped_column(Float, default=0.0)
    bed_ctet_qualified: Mapped[bool] = mapped_column(Boolean, default=False)
    is_class_teacher: Mapped[bool] = mapped_column(Boolean, default=False)
    net_set_qualified: Mapped[bool] = mapped_column(Boolean, default=False)
    phd_awarded: Mapped[bool] = mapped_column(Boolean, default=False)
    pay_scale_code: Mapped[str | None] = mapped_column(String(60), nullable=True)

    # Statutory & Bank Metadata
    pan_number: Mapped[str | None] = mapped_column(String(30), nullable=True)
    uan_pf_number: Mapped[str | None] = mapped_column(String(40), nullable=True)
    esi_number: Mapped[str | None] = mapped_column(String(40), nullable=True)
    bank_name: Mapped[str | None] = mapped_column(String(120), nullable=True)
    bank_account_no: Mapped[str | None] = mapped_column(String(60), nullable=True)
    ifsc_code: Mapped[str | None] = mapped_column(String(30), nullable=True)

    is_active: Mapped[bool] = mapped_column(Boolean, default=True, index=True)
    custom_attributes: Mapped[dict[str, Any]] = mapped_column(JSON, default=dict)


class LeaveType(Base, TenantMixin, TimestampMixin):
    """Configurable per-tenant leave category (CL, ML, EL, OD, VACATION, MATERNITY, LWP)."""
    __tablename__ = "hr_leave_types"
    __table_args__ = (UniqueConstraint("tenant_id", "code", name="uq_hr_leave_type_code"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    code: Mapped[str] = mapped_column(String(30), index=True)
    name: Mapped[str] = mapped_column(String(120))
    annual_quota: Mapped[float] = mapped_column(Float, default=12.0)
    is_paid: Mapped[bool] = mapped_column(Boolean, default=True)
    carry_forward: Mapped[bool] = mapped_column(Boolean, default=False)
    applicable_to: Mapped[str] = mapped_column(String(30), default="ALL")  # ALL | TEACHING | NON_TEACHING


class LeaveBalance(Base, TenantMixin, TimestampMixin):
    """Per-employee annual leave balance ledger."""
    __tablename__ = "hr_leave_balances"
    __table_args__ = (
        UniqueConstraint(
            "tenant_id", "employee_id", "leave_type_id", "academic_year",
            name="uq_hr_leave_balance_emp_type_year",
        ),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    employee_id: Mapped[int] = mapped_column(ForeignKey("hr_employees.id", ondelete="CASCADE"), index=True)
    leave_type_id: Mapped[int] = mapped_column(ForeignKey("hr_leave_types.id", ondelete="CASCADE"), index=True)
    academic_year: Mapped[str] = mapped_column(String(20), default="2026-2027", index=True)
    allocated_days: Mapped[float] = mapped_column(Float, default=0.0)
    used_days: Mapped[float] = mapped_column(Float, default=0.0)


class LeaveApplication(Base, TenantMixin, TimestampMixin):
    """Employee leave application with manager/principal approval trail."""
    __tablename__ = "hr_leave_applications"

    id: Mapped[int] = mapped_column(primary_key=True)
    employee_id: Mapped[int] = mapped_column(ForeignKey("hr_employees.id", ondelete="CASCADE"), index=True)
    leave_type_id: Mapped[int] = mapped_column(ForeignKey("hr_leave_types.id", ondelete="CASCADE"), index=True)
    academic_year: Mapped[str] = mapped_column(String(20), default="2026-2027")
    start_date: Mapped[date] = mapped_column(Date, index=True)
    end_date: Mapped[date] = mapped_column(Date, index=True)
    total_days: Mapped[float] = mapped_column(Float)
    reason: Mapped[str] = mapped_column(Text)
    status: Mapped[str] = mapped_column(String(20), default="PENDING", index=True)  # PENDING | APPROVED | REJECTED | CANCELLED
    reviewed_by_id: Mapped[int | None] = mapped_column(ForeignKey("users.id", ondelete="SET NULL"), nullable=True)
    reviewed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    reviewer_remarks: Mapped[str | None] = mapped_column(String(255), nullable=True)


class SalaryComponent(Base, TenantMixin, TimestampMixin):
    """Configurable tenant-wide Earning or Deduction rule."""
    __tablename__ = "hr_salary_components"
    __table_args__ = (UniqueConstraint("tenant_id", "code", name="uq_hr_salary_comp_code"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    code: Mapped[str] = mapped_column(String(30), index=True)
    name: Mapped[str] = mapped_column(String(120))
    component_type: Mapped[str] = mapped_column(String(20), default="EARNING")  # EARNING | DEDUCTION
    calc_mode: Mapped[str] = mapped_column(String(20), default="PCT_OF_BASIC")  # FIXED | PCT_OF_BASIC
    default_value: Mapped[float] = mapped_column(Float, default=0.0)
    is_taxable: Mapped[bool] = mapped_column(Boolean, default=True)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True)


class EmployeeSalaryStructure(Base, TenantMixin, TimestampMixin):
    """Assigned compensation template for a staff member."""
    __tablename__ = "hr_salary_structures"
    __table_args__ = (UniqueConstraint("tenant_id", "employee_id", name="uq_hr_salary_struct_emp"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    employee_id: Mapped[int] = mapped_column(ForeignKey("hr_employees.id", ondelete="CASCADE"), index=True)
    pay_grade: Mapped[str | None] = mapped_column(String(80), nullable=True)
    basic_pay: Mapped[float] = mapped_column(Float, default=0.0)
    # List of {"code": str, "name": str, "type": "EARNING"|"DEDUCTION", "calc_mode": "FIXED"|"PCT_OF_BASIC", "value": float}
    components_json: Mapped[list[dict[str, Any]]] = mapped_column(JSON, default=list)
    gross_monthly: Mapped[float] = mapped_column(Float, default=0.0)
    total_deductions: Mapped[float] = mapped_column(Float, default=0.0)
    net_monthly: Mapped[float] = mapped_column(Float, default=0.0)
    effective_from: Mapped[date] = mapped_column(Date)


class PayrollRun(Base, TenantMixin, TimestampMixin):
    """Monthly institutional payroll execution batch."""
    __tablename__ = "hr_payroll_runs"
    __table_args__ = (UniqueConstraint("tenant_id", "month", "year", name="uq_hr_payroll_month_year"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    month: Mapped[int] = mapped_column(Integer, index=True)
    year: Mapped[int] = mapped_column(Integer, index=True)
    pay_period_label: Mapped[str] = mapped_column(String(60))
    status: Mapped[str] = mapped_column(String(20), default="DRAFT", index=True)  # DRAFT | FINALIZED | PAID
    total_employees: Mapped[int] = mapped_column(Integer, default=0)
    total_gross: Mapped[float] = mapped_column(Float, default=0.0)
    total_deductions: Mapped[float] = mapped_column(Float, default=0.0)
    total_net: Mapped[float] = mapped_column(Float, default=0.0)
    run_by_id: Mapped[int | None] = mapped_column(ForeignKey("users.id", ondelete="SET NULL"), nullable=True)


class Payslip(Base, TenantMixin, TimestampMixin):
    """Individual staff monthly salary slip generated under a PayrollRun."""
    __tablename__ = "hr_payslips"
    __table_args__ = (UniqueConstraint("tenant_id", "payroll_run_id", "employee_id", name="uq_hr_payslip_run_emp"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    payroll_run_id: Mapped[int] = mapped_column(ForeignKey("hr_payroll_runs.id", ondelete="CASCADE"), index=True)
    employee_id: Mapped[int] = mapped_column(ForeignKey("hr_employees.id", ondelete="CASCADE"), index=True)
    payslip_no: Mapped[str] = mapped_column(String(60), index=True)
    month: Mapped[int] = mapped_column(Integer)
    year: Mapped[int] = mapped_column(Integer)
    working_days: Mapped[int] = mapped_column(Integer, default=30)
    paid_days: Mapped[float] = mapped_column(Float, default=30.0)
    lop_days: Mapped[float] = mapped_column(Float, default=0.0)
    basic_pay: Mapped[float] = mapped_column(Float, default=0.0)
    earnings_json: Mapped[list[dict[str, Any]]] = mapped_column(JSON, default=list)
    deductions_json: Mapped[list[dict[str, Any]]] = mapped_column(JSON, default=list)
    gross_earnings: Mapped[float] = mapped_column(Float, default=0.0)
    total_deductions: Mapped[float] = mapped_column(Float, default=0.0)
    net_pay: Mapped[float] = mapped_column(Float, default=0.0)
    payment_status: Mapped[str] = mapped_column(String(20), default="GENERATED")  # GENERATED | PAID
    payment_ref: Mapped[str | None] = mapped_column(String(80), nullable=True)

