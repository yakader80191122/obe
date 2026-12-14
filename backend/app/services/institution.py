"""Universal Institution Presets, Dynamic Permission Catalog & RBAC Resolver.

Drives institution-level adaptation (Schools, Arts & Science, Engineering, Universities)
and dynamic role permissions without altering legacy Core OBE endpoints.
"""
from __future__ import annotations

from copy import deepcopy
from typing import Any
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.enums import Role
from app.models.institution import TenantInstitutionConfig, TenantRole, UserRoleAssignment
from app.models.user import User
from app.tenancy import scoped


ALL_MODULES: dict[str, bool] = {
    "admissions": True,
    "sis": True,
    "attendance": True,
    "finance": True,
    "examinations": True,
    "lms": True,
    "placements": True,
    "compliance": True,
    "obe": True,
    "timetable": True,
    "library": True,
    "hr": True,
    "campus_services": True,
    "welfare": True,
    "research": True,
    "alumni": True,
    "administration": True,
}


INSTITUTION_PRESETS: dict[str, dict[str, Any]] = {
    "SCHOOL_K12": {
        "label": "K-12 School (CBSE / ICSE / State Board)",
        "description": "Tailored for Primary, Middle & High Schools with Grade/Section terminology, Parent/Guardian fields, and Transport focus.",
        "terminology": {
            "department": "Wing / Stream",
            "departments": "Wings & Streams",
            "program": "Grade / Class",
            "programs": "Grades & Classes",
            "regulation": "Board / Curriculum",
            "regulations": "Boards & Curricula",
            "semester": "Term",
            "course": "Subject",
            "courses": "Subjects",
            "faculty": "Teacher",
            "iqac": "Principal",
            "hod": "Academic Coordinator",
            "roll_no": "Admission No",
            "batch": "Class Batch",
        },
        "enabled_modules": {
            **ALL_MODULES,
            "placements": False,
            "research": False,
            "compliance": False,
            "obe": True,
        },
        "student_custom_fields": [
            {"key": "house_team", "label": "School House", "type": "select", "options": ["Red", "Blue", "Green", "Yellow"], "required": False},
            {"key": "pickup_stop", "label": "Bus Pickup Stop", "type": "text", "required": False},
            {"key": "authorized_pickup_person", "label": "Authorized Guardian Pickup", "type": "text", "required": False},
            {"key": "birth_cert_no", "label": "Birth Certificate No", "type": "text", "required": False},
            {"key": "immunization_verified", "label": "Immunization / Medical Cleared", "type": "boolean", "required": False},
        ],
        "portal_settings": {
            "enrollment_mode": "FIXED_CLASS",
            "attendance_threshold_pct": 75.0,
            "allow_student_portal": True,
            "allow_parent_portal": True,
        },
    },
    "ARTS_SCIENCE": {
        "label": "Autonomous Arts & Science College",
        "description": "Supports Part I–V curricula, CBCS choice-based electives, NAAC SSR templates, and campus placements.",
        "terminology": {
            "department": "Department",
            "departments": "Departments",
            "program": "Degree Program",
            "programs": "Degree Programs",
            "regulation": "Regulation",
            "regulations": "Regulations",
            "semester": "Semester",
            "course": "Course",
            "courses": "Courses",
            "faculty": "Faculty",
            "iqac": "IQAC / Principal",
            "hod": "Head of Department",
            "roll_no": "Register No",
            "batch": "Cohort / Batch",
        },
        "enabled_modules": {
            **ALL_MODULES,
            "research": True,
        },
        "student_custom_fields": [
            {"key": "abc_apaar_id", "label": "ABC / APAAR Academic ID", "type": "text", "required": False},
            {"key": "hsc_percentage", "label": "12th / HSC Percentage", "type": "number", "required": False},
            {"key": "admission_quota", "label": "Admission Quota", "type": "select", "options": ["Merit", "Management", "Sports", "NRI"], "required": False},
            {"key": "scholarship_scheme", "label": "Scholarship / Grant Name", "type": "text", "required": False},
        ],
        "portal_settings": {
            "enrollment_mode": "CBCS_ELECTIVES",
            "attendance_threshold_pct": 75.0,
            "allow_student_portal": True,
            "allow_parent_portal": False,
        },
    },
    "ENGINEERING_TECH": {
        "label": "Engineering & Technical Institute (NBA Tier I/II)",
        "description": "Complete Outcome-Based Education (PEO/PO/CO), NBA SAR Criteria 1–4, Lab evaluations, Hostels & Corporate Placements.",
        "terminology": {
            "department": "Department",
            "departments": "Departments",
            "program": "Program / Branch",
            "programs": "Programs & Branches",
            "regulation": "Regulation",
            "regulations": "Regulations",
            "semester": "Semester",
            "course": "Course",
            "courses": "Courses",
            "faculty": "Faculty",
            "iqac": "IQAC Director",
            "hod": "Head of Department",
            "roll_no": "Roll No",
            "batch": "Cohort / Batch",
        },
        "enabled_modules": {**ALL_MODULES},
        "student_custom_fields": [
            {"key": "abc_apaar_id", "label": "ABC / APAAR Academic ID", "type": "text", "required": False},
            {"key": "cutoff_score", "label": "12th PCM / Entrance Cutoff", "type": "number", "required": False},
            {"key": "lateral_entry", "label": "Lateral Entry (Diploma)", "type": "boolean", "required": False},
            {"key": "anti_ragging_ref", "label": "UGC Anti-Ragging Reference ID", "type": "text", "required": False},
            {"key": "placement_eligible", "label": "Placement Eligible", "type": "boolean", "required": False},
        ],
        "portal_settings": {
            "enrollment_mode": "CREDIT_BASED",
            "attendance_threshold_pct": 75.0,
            "allow_student_portal": True,
            "allow_parent_portal": True,
        },
    },
    "COMPOSITE_COLLEGE": {
        "label": "Multi-Stream College (Engineering + Arts & Science)",
        "description": "Designed for autonomous & deemed institutions offering both Engineering/Tech (NBA) and Arts, Science & Management (NAAC CBCS) under one campus.",
        "terminology": {
            "department": "Department",
            "departments": "Departments",
            "program": "Program / Degree",
            "programs": "Programs & Degrees",
            "regulation": "Regulation",
            "regulations": "Regulations",
            "semester": "Semester",
            "course": "Course",
            "courses": "Courses",
            "faculty": "Faculty",
            "iqac": "IQAC / Principal",
            "hod": "Head of Department",
            "roll_no": "Roll / Register No",
            "batch": "Cohort / Batch",
        },
        "enabled_modules": {**ALL_MODULES},
        "student_custom_fields": [
            {"key": "abc_apaar_id", "label": "ABC / APAAR Academic ID", "type": "text", "required": False},
            {"key": "stream_wing", "label": "Academic Stream", "type": "select", "options": ["Engineering & Tech", "Arts & Science", "Commerce & Management", "Postgraduate / Research"], "required": False},
            {"key": "cutoff_score", "label": "12th / Entrance Cutoff Score", "type": "number", "required": False},
            {"key": "admission_quota", "label": "Admission Quota", "type": "select", "options": ["Merit", "Management", "Lateral Entry", "Sports", "NRI"], "required": False},
            {"key": "anti_ragging_ref", "label": "UGC Anti-Ragging Reference ID", "type": "text", "required": False},
        ],
        "portal_settings": {
            "enrollment_mode": "CREDIT_AND_CBCS",
            "attendance_threshold_pct": 75.0,
            "allow_student_portal": True,
            "allow_parent_portal": True,
        },
    },
    "UNIVERSITY_PG": {
        "label": "Multi-Disciplinary University / Research Campus",
        "description": "Designed for UG, PG & PhD Research Schools with Ordinance governance, Doctoral supervision, Grants & Alumni networks.",
        "terminology": {
            "department": "School / Center",
            "departments": "Schools & Centers",
            "program": "Degree Specialization",
            "programs": "Specializations",
            "regulation": "Ordinance",
            "regulations": "Ordinances",
            "semester": "Semester / Trimester",
            "course": "Course / Seminar",
            "courses": "Courses & Seminars",
            "faculty": "Professor / Guide",
            "iqac": "Registrar / IQAC",
            "hod": "Dean / Chair",
            "roll_no": "Enrollment No",
            "batch": "Cohort",
        },
        "enabled_modules": {**ALL_MODULES},
        "student_custom_fields": [
            {"key": "abc_apaar_id", "label": "ABC / APAAR Academic ID", "type": "text", "required": False},
            {"key": "entrance_score", "label": "GATE / NET / CUET Score", "type": "text", "required": False},
            {"key": "research_supervisor", "label": "Assigned Guide / Supervisor", "type": "text", "required": False},
            {"key": "fellowship_type", "label": "Fellowship / Stipend Type", "type": "text", "required": False},
        ],
        "portal_settings": {
            "enrollment_mode": "CREDIT_RESEARCH",
            "attendance_threshold_pct": 75.0,
            "allow_student_portal": True,
            "allow_parent_portal": False,
        },
    },
}


PERMISSIONS_CATALOG: list[dict[str, str]] = [
    # Institution & Roles
    {"key": "institution.config.manage", "module": "institution", "label": "Manage Terminology & Portal Labels", "description": "Customize terminology overrides, student custom fields, and portal preferences (mode & licensing reserved for Super Admin)"},
    {"key": "institution.roles.manage", "module": "institution", "label": "Manage Dynamic Roles & Access", "description": "Create custom staff/portal roles and assign permissions"},
    # Admissions & SIS
    {"key": "admissions.import.manage", "module": "admissions", "label": "Bulk Admission Importer", "description": "Download templates and import student cohorts"},
    {"key": "sis.profiles.view", "module": "sis", "label": "View All Student Profiles", "description": "Browse 360-degree student records across institution"},
    {"key": "sis.profiles.edit", "module": "sis", "label": "Edit Student Profiles", "description": "Update demographics, guardians, and custom fields"},
    {"key": "sis.documents.upload", "module": "sis", "label": "Upload Student Documents", "description": "Upload TC, birth cert, marksheets, ID proofs"},
    {"key": "sis.documents.verify", "module": "sis", "label": "Verify / Reject Student Documents", "description": "Approve or reject official student documents"},
    {"key": "sis.self.view", "module": "sis", "label": "Self-Service Student Profile View", "description": "Student/Parent view of their own linked profile & documents"},
    # Attendance & Timetable
    {"key": "attendance.sessions.manage", "module": "attendance", "label": "Mark Class Attendance", "description": "Record daily attendance sessions and alerts"},
    {"key": "attendance.self.view", "module": "attendance", "label": "View Own Attendance", "description": "Student/Parent view of own attendance percentage"},
    {"key": "timetable.manage", "module": "timetable", "label": "Manage Timetables & Registration Windows", "description": "Automate schedules, rooms, quotas, and bulk registrations"},
    {"key": "timetable.view", "module": "timetable", "label": "View Timetables", "description": "Read published class and teacher timetables"},
    {"key": "timetable.register_self", "module": "timetable", "label": "Self-Service Elective Course Registration", "description": "Student self-registration for open elective courses"},
    # Finance
    {"key": "finance.structures.manage", "module": "finance", "label": "Manage Fee Structures", "description": "Configure institutional fee heads and dues"},
    {"key": "finance.payments.collect", "module": "finance", "label": "Collect Fees & Issue Receipts", "description": "Record payments and print official receipts"},
    {"key": "finance.self.view", "module": "finance", "label": "View Own Fee Ledger & Receipts", "description": "Student/Parent access to fee balance and receipts"},
    # Academics, LMS, Exams, OBE, Compliance
    {"key": "lms.manage", "module": "lms", "label": "LMS Lesson Plans & Delivery", "description": "Manage syllabus topics, lecture delivery logs, materials"},
    {"key": "lms.view", "module": "lms", "label": "Browse LMS & Lesson Plans", "description": "View lecture delivery logs, syllabus progress, and learning materials"},
    {"key": "examinations.manage", "module": "examinations", "label": "Exam Halls, Papers & Seating", "description": "Create exam blueprints and run seating interleaving"},
    {"key": "examinations.view", "module": "examinations", "label": "View Exam Timetable & Seating", "description": "Read published exam sessions, halls, and seating charts"},
    {"key": "obe.academics.manage", "module": "obe", "label": "Core OBE (Org, Outcomes, Courses, Marks, CQI)", "description": "Manage courses, COs, attainment calculations, and CQI"},
    {"key": "compliance.export", "module": "compliance", "label": "Export NBA SAR & NAAC SSR", "description": "Download official multi-tab accreditation workbooks"},
    # Library
    {"key": "library.catalog.manage", "module": "library", "label": "Manage Library Catalog & Barcodes", "description": "Add books, journals, and physical accession copies"},
    {"key": "library.circulation.issue", "module": "library", "label": "Issue / Return Books & Collect Fines", "description": "Operate library circulation desk and manage fines"},
    {"key": "library.view", "module": "library", "label": "Browse Library Catalog", "description": "Search available titles and view borrowed books"},
    # HR & Payroll
    {"key": "hr.staff.manage", "module": "hr", "label": "Manage Staff Profiles & Leave Types", "description": "Maintain staff records, qualifications, and leave policies"},
    {"key": "hr.leave.approve", "module": "hr", "label": "Approve Staff Leave Requests", "description": "Approve or reject employee leave applications"},
    {"key": "hr.leave.apply_own", "module": "hr", "label": "Apply for Leave & View Balance", "description": "Self-service leave requests"},
    {"key": "hr.payroll.run", "module": "hr", "label": "Configure Salary & Run Payroll", "description": "Manage salary templates and process monthly payrolls"},
    {"key": "hr.payslip.view_own", "module": "hr", "label": "View Own Payslips", "description": "Download monthly salary payslip PDFs"},
    # Hostel, Transport & Campus Services
    {"key": "campus.hostel.manage", "module": "campus_services", "label": "Manage Hostel Blocks, Rooms & Gatepasses", "description": "Allocate beds and approve student gatepasses"},
    {"key": "campus.transport.manage", "module": "campus_services", "label": "Manage Transport Fleet & Bus Routes", "description": "Configure buses, stops, drivers, and route assignments"},
    {"key": "campus.services.view_own", "module": "campus_services", "label": "View Own Hostel / Bus Allocation", "description": "Self-service room/bus stop details and gatepass request"},
    # Student Welfare
    {"key": "welfare.mentoring.manage", "module": "welfare", "label": "Manage Mentors & Counseling Logs", "description": "Assign mentor-mentee groups and log counseling/PTMs"},
    {"key": "welfare.grievance.resolve", "module": "welfare", "label": "Investigate & Resolve Grievances", "description": "Handle welfare/anti-ragging tickets and SLA resolution"},
    {"key": "welfare.grievance.submit", "module": "welfare", "label": "Submit Grievance Ticket", "description": "Submit confidential or trackable support tickets"},
    # Placements, Research, Alumni, Administration
    {"key": "placements.manage", "module": "placements", "label": "Manage Corporate Drives & Offers", "description": "Track companies, placement drives, offers, higher studies"},
    {"key": "research.manage", "module": "research", "label": "Manage Publications, Grants & PhDs", "description": "Log research papers, patents, funded projects, scholars"},
    {"key": "alumni.manage", "module": "alumni", "label": "Manage Alumni Directory & Events", "description": "Track graduated cohorts, chapters, contributions"},
    {"key": "administration.assets.manage", "module": "administration", "label": "Manage Fixed Assets & Maintenance", "description": "Track campus equipment, locations, warranties, AMCs"},
    {"key": "administration.vendors.manage", "module": "administration", "label": "Manage Vendors & Purchase Requests", "description": "Maintain vendor list and purchase approval workflow"},
    {"key": "administration.dms.manage", "module": "administration", "label": "Manage Institutional Compliance DMS", "description": "Upload and track affiliation orders, NOCs, MoUs"},
]


DEFAULT_LEGACY_ROLE_PERMISSIONS: dict[Role, list[str]] = {
    Role.IQAC: ["*"],
    Role.HOD: [
        "admissions.import.manage", "sis.profiles.view", "sis.profiles.edit", "sis.documents.upload", "sis.documents.verify",
        "attendance.sessions.manage", "timetable.manage", "timetable.view", "lms.manage", "examinations.manage",
        "obe.academics.manage", "compliance.export", "library.view", "hr.leave.approve", "hr.leave.apply_own",
        "hr.payslip.view_own", "welfare.mentoring.manage", "welfare.grievance.resolve", "placements.manage",
        "research.manage", "alumni.manage", "administration.dms.manage",
    ],
    Role.MODULE_COORDINATOR: [
        "sis.profiles.view", "lms.manage", "lms.view", "examinations.manage", "examinations.view",
        "obe.academics.manage", "timetable.view", "compliance.export",
    ],
    Role.BOS: [
        "lms.manage", "lms.view", "examinations.manage", "examinations.view",
        "obe.academics.manage", "compliance.export", "research.manage",
    ],
    Role.FACULTY: [
        "sis.profiles.view", "sis.documents.upload", "attendance.sessions.manage", "timetable.view",
        "lms.manage", "lms.view", "examinations.manage", "examinations.view",
        "obe.academics.manage", "library.view", "hr.leave.apply_own", "hr.payslip.view_own",
        "welfare.mentoring.manage", "welfare.grievance.submit", "research.manage",
    ],
}


ROLE_PRESETS_COMMON: list[dict[str, Any]] = [
    {
        "code": "LIBRARIAN",
        "display_name": "Chief Librarian",
        "description": "Catalogs books, runs circulation desk, and tracks overdue fines.",
        "portal_scope": "CUSTOM_STAFF",
        "permissions": ["library.catalog.manage", "library.circulation.issue", "library.view", "sis.profiles.view", "hr.leave.apply_own", "hr.payslip.view_own"],
    },
    {
        "code": "FINANCE_OFFICER",
        "display_name": "Finance & Accounts Officer",
        "description": "Configures fee heads, records fee payments, and issues receipts.",
        "portal_scope": "CUSTOM_STAFF",
        "permissions": ["finance.structures.manage", "finance.payments.collect", "sis.profiles.view", "hr.leave.apply_own", "hr.payslip.view_own"],
    },
    {
        "code": "HR_MANAGER",
        "display_name": "HR & Payroll Officer",
        "description": "Manages staff directory, leaves, and monthly payroll batches.",
        "portal_scope": "CUSTOM_STAFF",
        "permissions": ["hr.staff.manage", "hr.leave.approve", "hr.payroll.run", "hr.leave.apply_own", "hr.payslip.view_own"],
    },
    {
        "code": "ESTATE_ADMIN",
        "display_name": "Estate & Administration Officer",
        "description": "Manages campus assets, vendor POs, and statutory DMS files.",
        "portal_scope": "CUSTOM_STAFF",
        "permissions": ["administration.assets.manage", "administration.vendors.manage", "administration.dms.manage", "hr.leave.apply_own"],
    },
    {
        "code": "STUDENT_PORTAL",
        "display_name": "Student Portal",
        "description": "Self-service student access for profile, docs, attendance, timetable, LMS materials, fees, and tickets.",
        "portal_scope": "STUDENT",
        "permissions": ["sis.self.view", "sis.documents.upload", "attendance.self.view", "timetable.view", "timetable.register_self", "lms.view", "examinations.view", "finance.self.view", "library.view", "campus.services.view_own", "welfare.grievance.submit"],
    },
    {
        "code": "PARENT_PORTAL",
        "display_name": "Parent / Guardian Portal",
        "description": "Guardian access to child attendance, fee ledger, bus route, LMS progress, and welfare notes.",
        "portal_scope": "PARENT",
        "permissions": ["sis.self.view", "attendance.self.view", "timetable.view", "lms.view", "examinations.view", "finance.self.view", "campus.services.view_own", "welfare.grievance.submit"],
    },
]

ROLE_PRESETS_BY_TYPE: dict[str, list[dict[str, Any]]] = {
    "SCHOOL_K12": [
        {
            "code": "PRINCIPAL",
            "display_name": "School Principal",
            "description": "Full school operational, academic, staff, and role administration.",
            "portal_scope": "ADMIN",
            "permissions": ["*"],
        },
        {
            "code": "CLASS_TEACHER",
            "display_name": "Class Teacher",
            "description": "Marks daily attendance, views student profiles/docs, logs mentoring/PTMs.",
            "portal_scope": "FACULTY",
            "permissions": ["sis.profiles.view", "sis.profiles.edit", "sis.documents.upload", "attendance.sessions.manage", "timetable.view", "lms.manage", "welfare.mentoring.manage", "hr.leave.apply_own", "hr.payslip.view_own"],
        },
        {
            "code": "TRANSPORT_INCHARGE",
            "display_name": "School Transport In-Charge",
            "description": "Manages school buses, pickup stops, drivers, and route assignments.",
            "portal_scope": "CUSTOM_STAFF",
            "permissions": ["campus.transport.manage", "sis.profiles.view", "hr.leave.apply_own"],
        },
    ],
    "COLLEGE_GENERIC": [
        {
            "code": "IQAC_ADMIN",
            "display_name": "IQAC / Principal Admin",
            "description": "Full institution-wide academic, accreditation, and administrative control.",
            "portal_scope": "ADMIN",
            "permissions": ["*"],
        },
        {
            "code": "HOSTEL_WARDEN",
            "display_name": "Hostel Warden",
            "description": "Manages hostel rooms/beds, mess plans, and approves student gatepasses.",
            "portal_scope": "CUSTOM_STAFF",
            "permissions": ["campus.hostel.manage", "sis.profiles.view", "welfare.grievance.resolve", "hr.leave.apply_own"],
        },
        {
            "code": "PLACEMENT_OFFICER",
            "display_name": "Training & Placement Officer (TPO)",
            "description": "Manages corporate directory, recruitment drives, offers, and alumni.",
            "portal_scope": "CUSTOM_STAFF",
            "permissions": ["placements.manage", "alumni.manage", "sis.profiles.view", "hr.leave.apply_own"],
        },
        {
            "code": "RESEARCH_COORDINATOR",
            "display_name": "Dean / Research Coordinator",
            "description": "Oversees publications, patents, funded grants, and PG/PhD scholars.",
            "portal_scope": "FACULTY",
            "permissions": ["research.manage", "compliance.export", "hr.leave.apply_own", "hr.payslip.view_own"],
        },
    ],
}


async def get_or_create_institution_config(
    session: AsyncSession, tenant_id: int
) -> TenantInstitutionConfig:
    """Fetch tenant institution config or auto-provision default ENGINEERING_TECH profile."""
    cfg = (
        await session.execute(
            scoped(select(TenantInstitutionConfig), TenantInstitutionConfig, tenant_id)
        )
    ).scalar_one_or_none()
    if cfg is not None:
        return cfg

    preset = INSTITUTION_PRESETS["ENGINEERING_TECH"]
    cfg = TenantInstitutionConfig(
        tenant_id=tenant_id,
        institution_type="ENGINEERING_TECH",
        terminology=deepcopy(preset["terminology"]),
        enabled_modules=deepcopy(preset["enabled_modules"]),
        student_custom_fields=deepcopy(preset["student_custom_fields"]),
        portal_settings=deepcopy(preset["portal_settings"]),
    )
    session.add(cfg)
    await session.commit()
    await session.refresh(cfg)
    return cfg


def serialize_institution_config(cfg: TenantInstitutionConfig) -> dict[str, Any]:
    """Serialize a tenant's institutional configuration into a consistent dict payload."""
    return {
        "id": cfg.id,
        "tenant_id": cfg.tenant_id,
        "institution_type": cfg.institution_type,
        "terminology": cfg.terminology,
        "enabled_modules": cfg.enabled_modules,
        "student_custom_fields": cfg.student_custom_fields,
        "portal_settings": cfg.portal_settings,
    }


def apply_institution_config_updates(
    cfg: TenantInstitutionConfig,
    *,
    institution_type: str | None = None,
    apply_preset_defaults: bool = False,
    terminology: dict[str, str] | None = None,
    enabled_modules: dict[str, bool] | None = None,
    student_custom_fields: list[dict[str, Any]] | None = None,
    portal_settings: dict[str, Any] | None = None,
) -> TenantInstitutionConfig:
    """Apply preset, module toggles, and terminology overrides to a TenantInstitutionConfig."""
    if institution_type is not None:
        if institution_type not in INSTITUTION_PRESETS:
            raise ValueError(
                f"Invalid institution_type. Expected one of: {', '.join(INSTITUTION_PRESETS)}"
            )
        cfg.institution_type = institution_type
        if apply_preset_defaults:
            preset = INSTITUTION_PRESETS[institution_type]
            cfg.terminology = deepcopy(preset["terminology"])
            cfg.enabled_modules = deepcopy(preset["enabled_modules"])
            cfg.student_custom_fields = deepcopy(preset["student_custom_fields"])
            cfg.portal_settings = deepcopy(preset["portal_settings"])

    if terminology is not None:
        cfg.terminology = {**(cfg.terminology or {}), **terminology}
    if enabled_modules is not None:
        cfg.enabled_modules = {**(cfg.enabled_modules or {}), **enabled_modules}
    if student_custom_fields is not None:
        cfg.student_custom_fields = student_custom_fields
    if portal_settings is not None:
        cfg.portal_settings = {**(cfg.portal_settings or {}), **portal_settings}

    return cfg


async def seed_recommended_roles(
    session: AsyncSession, tenant_id: int, institution_type: str
) -> list[TenantRole]:
    """Idempotently create recommended custom roles for a school or college tenant."""
    type_key = "SCHOOL_K12" if institution_type == "SCHOOL_K12" else "COLLEGE_GENERIC"
    templates = ROLE_PRESETS_BY_TYPE[type_key] + ROLE_PRESETS_COMMON

    existing = {
        r.code: r
        for r in (
            await session.execute(scoped(select(TenantRole), TenantRole, tenant_id))
        ).scalars().all()
    }

    created_or_updated: list[TenantRole] = []
    for tpl in templates:
        if tpl["code"] in existing:
            created_or_updated.append(existing[tpl["code"]])
            continue
        role_obj = TenantRole(
            tenant_id=tenant_id,
            code=tpl["code"],
            display_name=tpl["display_name"],
            description=tpl["description"],
            portal_scope=tpl["portal_scope"],
            is_system=True,
            permissions=list(tpl["permissions"]),
        )
        session.add(role_obj)
        created_or_updated.append(role_obj)

    await session.commit()
    for r in created_or_updated:
        await session.refresh(r)
    return created_or_updated


_LEGACY_ROLE_LABELS: dict[Role, str] = {
    Role.SUPER_ADMIN: "Super Admin",
    Role.IQAC: "IQAC Admin",
    Role.HOD: "HOD",
    Role.MODULE_COORDINATOR: "Module Coordinator",
    Role.BOS: "BoS",
    Role.FACULTY: "Faculty",
}


def compute_effective_role_label(
    user_role: Role,
    custom_role_name: str | None = None,
    portal_scope: str | None = None,
) -> str:
    """Return human-friendly role label without exposing internal legacy Role.FACULTY fallback for portals."""
    if custom_role_name:
        return custom_role_name
    if portal_scope == "STUDENT":
        return "Student Portal"
    if portal_scope == "PARENT":
        return "Parent Portal"
    return _LEGACY_ROLE_LABELS.get(user_role, str(user_role.value).replace("_", " ").title())


async def resolve_user_access_context(
    session: AsyncSession, user: User
) -> dict[str, Any]:
    """Compute effective permissions, dynamic role metadata, and institution settings for a user."""
    if user.role == Role.SUPER_ADMIN or user.college_id is None:
        return {
            "institution_config": None,
            "custom_role": None,
            "portal_scope": "SUPER_ADMIN",
            "effective_role_label": "Super Admin",
            "permissions": ["*"],
            "linked_student_id": None,
            "linked_department_id": None,
        }

    cfg = await get_or_create_institution_config(session, user.college_id)
    assignment = (
        await session.execute(
            scoped(select(UserRoleAssignment), UserRoleAssignment, user.college_id).where(
                UserRoleAssignment.user_id == user.id
            )
        )
    ).scalar_one_or_none()

    if assignment and assignment.tenant_role is not None:
        tr = assignment.tenant_role
        return {
            "institution_config": {
                "institution_type": cfg.institution_type,
                "terminology": cfg.terminology,
                "enabled_modules": cfg.enabled_modules,
                "student_custom_fields": cfg.student_custom_fields,
                "portal_settings": cfg.portal_settings,
            },
            "custom_role": {
                "id": tr.id,
                "code": tr.code,
                "display_name": tr.display_name,
                "portal_scope": tr.portal_scope,
            },
            "portal_scope": tr.portal_scope,
            "effective_role_label": compute_effective_role_label(
                user.role, tr.display_name, tr.portal_scope
            ),
            "permissions": list(tr.permissions or []),
            "linked_student_id": assignment.linked_student_id,
            "linked_department_id": assignment.department_id,
        }

    # Legacy Role fallback preserves 100% compatibility
    perms = list(DEFAULT_LEGACY_ROLE_PERMISSIONS.get(user.role, []))
    fallback_scope = "ADMIN" if user.role == Role.IQAC else "FACULTY"
    return {
        "institution_config": {
            "institution_type": cfg.institution_type,
            "terminology": cfg.terminology,
            "enabled_modules": cfg.enabled_modules,
            "student_custom_fields": cfg.student_custom_fields,
            "portal_settings": cfg.portal_settings,
        },
        "custom_role": None,
        "portal_scope": fallback_scope,
        "effective_role_label": compute_effective_role_label(user.role, None, fallback_scope),
        "permissions": perms,
        "linked_student_id": None,
        "linked_department_id": None,
    }


def check_permission_in_list(permissions: list[str], required_key: str) -> bool:
    """Verify exact match, module wildcard (`module.*`), or global wildcard (`*`)."""
    if "*" in permissions:
        return True
    if required_key in permissions:
        return True
    module_prefix = required_key.split(".", 1)[0]
    if f"{module_prefix}.*" in permissions:
        return True
    return False

