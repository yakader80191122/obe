"""Dynamic Multi-Tenant Admission & Enrolment Bulk Excel Importer Service.

Features:
1. Dynamic Template Generator: Generates multi-sheet Excel workbooks pre-populated
   with the specific college's active departments, programs, regulations, and courses.
2. Two-Stage Pre-Flight Validator:
   - Dry-Run Mode: Validates required fields, tenant-isolated references, duplicates,
     and returns a comprehensive preview with row-by-row status and error explanations.
   - Commit Mode: Executes an atomic transaction to onboard students and course enrollments.
"""
from __future__ import annotations

import io
from typing import Any
from openpyxl import Workbook, load_workbook
from openpyxl.styles import Alignment, Border, Font, PatternFill, Side
from openpyxl.utils import get_column_letter
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models import Course, Department, Enrollment, Program, Regulation, Student
from app.tenancy import scoped

# Style Constants
HEADER_FILL_PRIMARY = PatternFill(start_color="1E1B4B", end_color="1E1B4B", fill_type="solid")  # Deep Indigo
HEADER_FILL_SECONDARY = PatternFill(start_color="312E81", end_color="312E81", fill_type="solid") # Royal Indigo
HEADER_FILL_INFO = PatternFill(start_color="0F172A", end_color="0F172A", fill_type="solid")     # Slate Dark
HEADER_FONT = Font(name="Calibri", size=11, bold=True, color="FFFFFF")

BORDER_THIN = Border(
    left=Side(style="thin", color="CBD5E1"),
    right=Side(style="thin", color="CBD5E1"),
    top=Side(style="thin", color="CBD5E1"),
    bottom=Side(style="thin", color="CBD5E1"),
)

STUDENT_SHEET_HEADERS = [
    "Roll No / USN *",
    "Full Name *",
    "Email",
    "Phone",
    "Department Code *",
    "Program Code / Degree *",
    "Regulation Year *",
    "Batch (e.g. 2024-2028) *",
    "Gender",
    "Category / Quota",
]

ENROLLMENT_SHEET_HEADERS = [
    "Student Roll No *",
    "Course Code *",
    "Term / Semester (e.g. 2026-Odd) *",
]


def _style_headers(ws, row_idx: int, fill: PatternFill = HEADER_FILL_PRIMARY):
    for cell in ws[row_idx]:
        cell.fill = fill
        cell.font = HEADER_FONT
        cell.alignment = Alignment(horizontal="center", vertical="center", wrap_text=True)
        cell.border = BORDER_THIN


def _autofit(ws):
    for col in ws.columns:
        max_len = max(len(str(cell.value or "")) for cell in col)
        col_letter = get_column_letter(col[0].column)
        ws.column_dimensions[col_letter].width = max(max_len + 4, 14)


async def generate_admission_template(session: AsyncSession, tenant_id: int) -> bytes:
    """Generate a dynamic multi-tenant Excel template populated with the calling college's catalog."""
    wb = Workbook()

    # 1. Fetch tenant-specific reference data
    depts = (await session.execute(
        scoped(select(Department), Department, tenant_id).order_by(Department.code)
    )).scalars().all()

    programs = (await session.execute(
        scoped(select(Program), Program, tenant_id).order_by(Program.name)
    )).scalars().all()

    regulations = (await session.execute(
        scoped(select(Regulation), Regulation, tenant_id).order_by(Regulation.year.desc())
    )).scalars().all()

    courses = (await session.execute(
        scoped(select(Course), Course, tenant_id).order_by(Course.code)
    )).scalars().all()

    dept_map = {d.id: d for d in depts}
    prog_map = {p.id: p for p in programs}

    # ========================================================
    # SHEET 1: Student_Admissions
    # ========================================================
    ws1 = wb.active
    ws1.title = "Student_Admissions"
    ws1.append(STUDENT_SHEET_HEADERS)
    _style_headers(ws1, 1, HEADER_FILL_PRIMARY)

    # Provide sample rows using actual college departments & regulations if available
    sample_dept_code = depts[0].code if depts else "CSE"
    sample_prog_code = programs[0].degree or programs[0].name if programs else "B.Tech"
    sample_reg_year = str(regulations[0].year) if regulations else "2024"

    sample_students = [
        ["2024CS001", "Aarav Sharma", "aarav.sharma@college.edu", "9876543210", sample_dept_code, sample_prog_code, sample_reg_year, "2024-2028", "Male", "Merit"],
        ["2024CS002", "Ananya Verma", "ananya.verma@college.edu", "9876543211", sample_dept_code, sample_prog_code, sample_reg_year, "2024-2028", "Female", "Merit"],
        ["2024CS003", "Rohan Gupta", "rohan.gupta@college.edu", "9876543212", sample_dept_code, sample_prog_code, sample_reg_year, "2024-2028", "Male", "Management"],
    ]
    for row in sample_students:
        ws1.append(row)
    _autofit(ws1)

    # ========================================================
    # SHEET 2: Course_Enrollments
    # ========================================================
    ws2 = wb.create_sheet(title="Course_Enrollments")
    ws2.append(ENROLLMENT_SHEET_HEADERS)
    _style_headers(ws2, 1, HEADER_FILL_SECONDARY)

    sample_course_code = courses[0].code if courses else "CS101"
    sample_course_code_2 = courses[1].code if len(courses) > 1 else sample_course_code

    sample_enrollments = [
        ["2024CS001", sample_course_code, "2026-Odd"],
        ["2024CS001", sample_course_code_2, "2026-Odd"],
        ["2024CS002", sample_course_code, "2026-Odd"],
        ["2024CS003", sample_course_code, "2026-Odd"],
    ]
    for row in sample_enrollments:
        ws2.append(row)
    _autofit(ws2)

    # ========================================================
    # SHEET 3: College_Reference_Catalog (Read-Only Guide)
    # ========================================================
    ws3 = wb.create_sheet(title="College_Reference_Catalog")
    ws3.append(["COLLEGE CATALOG CODES (Use these exact codes in Sheets 1 & 2)"])
    ws3.merge_cells("A1:E1")
    ws3["A1"].font = Font(name="Calibri", size=12, bold=True, color="FFFFFF")
    ws3["A1"].fill = HEADER_FILL_INFO
    ws3["A1"].alignment = Alignment(horizontal="center", vertical="center")

    ws3.append([])
    ws3.append(["Type", "Code / Value", "Name / Description", "Parent Department / Program", "Academic Year / Semester"])
    _style_headers(ws3, 3, HEADER_FILL_INFO)

    for d in depts:
        ws3.append(["Department", d.code, d.name, "—", "—"])

    for p in programs:
        parent_dept = dept_map.get(p.department_id)
        ws3.append(["Program", p.degree or p.name, p.name, parent_dept.name if parent_dept else "—", p.level])

    for r in regulations:
        parent_prog = prog_map.get(r.program_id)
        ws3.append(["Regulation", str(r.year), r.code, parent_prog.name if parent_prog else "—", str(r.year)])

    for c in courses:
        ws3.append(["Course", c.code, c.title, f"Regulation ID #{c.regulation_id}", f"Semester {c.semester}"])

    _autofit(ws3)

    out = io.BytesIO()
    wb.save(out)
    return out.getvalue()


async def process_admission_excel(
    file_bytes: bytes,
    session: AsyncSession,
    tenant_id: int,
    dry_run: bool = True,
    skip_errors: bool = False,
) -> dict[str, Any]:
    """Parse, validate, and optionally commit students & enrollments from Excel."""
    wb = load_workbook(io.BytesIO(file_bytes), data_only=True)

    # 1. Load Reference Entities for Calling Tenant
    depts = (await session.execute(
        scoped(select(Department), Department, tenant_id)
    )).scalars().all()
    dept_by_code = {d.code.strip().upper(): d for d in depts}

    programs = (await session.execute(
        scoped(select(Program), Program, tenant_id)
    )).scalars().all()
    prog_lookup: dict[str, Program] = {}
    for p in programs:
        prog_lookup[p.name.strip().upper()] = p
        if p.degree:
            prog_lookup[p.degree.strip().upper()] = p

    regulations = (await session.execute(
        scoped(select(Regulation), Regulation, tenant_id)
    )).scalars().all()
    reg_by_year_or_code: dict[str, Regulation] = {}
    for r in regulations:
        reg_by_year_or_code[str(r.year).strip()] = r
        reg_by_year_or_code[r.code.strip().upper()] = r

    courses = (await session.execute(
        scoped(select(Course), Course, tenant_id)
    )).scalars().all()
    course_by_code = {c.code.strip().upper(): c for c in courses}

    existing_students = (await session.execute(
        scoped(select(Student), Student, tenant_id)
    )).scalars().all()
    existing_by_roll = {s.roll_no.strip().upper(): s for s in existing_students}

    # ========================================================
    # PARSE SHEET 1: Student_Admissions
    # ========================================================
    students_sheet = wb["Student_Admissions"] if "Student_Admissions" in wb.sheetnames else wb.worksheets[0]
    students_preview: list[dict[str, Any]] = []
    seen_file_rolls: set[str] = set()

    valid_students_to_commit: list[dict[str, Any]] = []
    valid_students_count = 0
    invalid_students_count = 0
    students_to_create = 0
    students_to_update = 0

    for r_idx in range(2, students_sheet.max_row + 1):
        row_vals = [students_sheet.cell(row=r_idx, column=c).value for c in range(1, len(STUDENT_SHEET_HEADERS) + 1)]
        if not any(row_vals):
            continue

        roll_no = str(row_vals[0] or "").strip()
        name = str(row_vals[1] or "").strip()
        email = str(row_vals[2] or "").strip() if row_vals[2] else None
        phone = str(row_vals[3] or "").strip() if row_vals[3] else None
        dept_code = str(row_vals[4] or "").strip().upper()
        prog_code = str(row_vals[5] or "").strip().upper()
        reg_str = str(row_vals[6] or "").strip().upper()
        batch = str(row_vals[7] or "").strip() if row_vals[7] else None
        gender = str(row_vals[8] or "").strip() if row_vals[8] else None
        category = str(row_vals[9] or "").strip() if row_vals[9] else None

        errors: list[str] = []

        if not roll_no:
            errors.append("Roll No is required")
        if not name:
            errors.append("Student Name is required")

        # In-file duplicate check
        if roll_no:
            roll_upper = roll_no.upper()
            if roll_upper in seen_file_rolls:
                errors.append(f"Duplicate Roll No '{roll_no}' in uploaded file")
            seen_file_rolls.add(roll_upper)

        # Department validation
        target_dept = dept_by_code.get(dept_code)
        if dept_code and not target_dept:
            errors.append(f"Department '{dept_code}' not found in college catalog")

        # Regulation resolution
        target_reg = reg_by_year_or_code.get(reg_str)
        if reg_str and not target_reg:
            # Fallback: take latest regulation of calling tenant if none specified
            if regulations:
                target_reg = regulations[0]
            else:
                errors.append(f"Regulation '{reg_str}' not found")
        elif not target_reg and regulations:
            target_reg = regulations[0]
        elif not target_reg:
            errors.append("No active curriculum regulation found in college")

        status_type = "ERROR" if errors else ("UPDATE" if roll_no.upper() in existing_by_roll else "NEW")

        if errors:
            invalid_students_count += 1
        else:
            valid_students_count += 1
            if status_type == "NEW":
                students_to_create += 1
            else:
                students_to_update += 1

            valid_students_to_commit.append({
                "roll_no": roll_no,
                "name": name,
                "email": email or f"{roll_no.lower()}@student.edu",
                "phone": phone,
                "regulation_id": target_reg.id if target_reg else None,
                "is_update": status_type == "UPDATE",
            })

        students_preview.append({
            "row": r_idx,
            "roll_no": roll_no,
            "name": name,
            "email": email,
            "department": dept_code,
            "regulation": reg_str,
            "batch": batch,
            "status": status_type,
            "errors": errors,
        })

    # ========================================================
    # PARSE SHEET 2: Course_Enrollments (if present)
    # ========================================================
    enrollments_preview: list[dict[str, Any]] = []
    valid_enrollments_to_commit: list[dict[str, Any]] = []
    valid_enrollments_count = 0
    invalid_enrollments_count = 0

    if "Course_Enrollments" in wb.sheetnames:
        enr_sheet = wb["Course_Enrollments"]
        seen_enr_keys: set[str] = set()

        for r_idx in range(2, enr_sheet.max_row + 1):
            row_vals = [enr_sheet.cell(row=r_idx, column=c).value for c in range(1, len(ENROLLMENT_SHEET_HEADERS) + 1)]
            if not any(row_vals):
                continue

            s_roll = str(row_vals[0] or "").strip()
            c_code = str(row_vals[1] or "").strip().upper()
            term = str(row_vals[2] or "").strip()

            enr_errors: list[str] = []
            if not s_roll:
                enr_errors.append("Student Roll No is required")
            if not c_code:
                enr_errors.append("Course Code is required")
            if not term:
                enr_errors.append("Term / Semester is required")

            # Check if student exists either in DB or in valid students sheet
            roll_valid = (s_roll.upper() in existing_by_roll) or any(
                s["roll_no"].upper() == s_roll.upper() for s in valid_students_to_commit
            )
            if s_roll and not roll_valid:
                enr_errors.append(f"Student '{s_roll}' is not registered in this college")

            target_course = course_by_code.get(c_code)
            if c_code and not target_course:
                enr_errors.append(f"Course '{c_code}' does not exist in college catalog")

            enr_key = f"{s_roll.upper()}::{c_code}::{term.upper()}"
            if enr_key in seen_enr_keys:
                enr_errors.append("Duplicate enrollment row in file")
            seen_enr_keys.add(enr_key)

            enr_status = "ERROR" if enr_errors else "VALID"
            if enr_errors:
                invalid_enrollments_count += 1
            else:
                valid_enrollments_count += 1
                valid_enrollments_to_commit.append({
                    "roll_no": s_roll,
                    "course_id": target_course.id if target_course else None,
                    "term": term,
                })

            enrollments_preview.append({
                "row": r_idx,
                "roll_no": s_roll,
                "course_code": c_code,
                "term": term,
                "status": enr_status,
                "errors": enr_errors,
            })

    # ========================================================
    # EXECUTE COMMIT (If dry_run is False)
    # ========================================================
    created_students = 0
    updated_students = 0
    created_enrollments = 0

    can_commit = (invalid_students_count == 0 and invalid_enrollments_count == 0) or skip_errors

    if not dry_run and can_commit:
        # 1. Upsert Students
        roll_to_student_id: dict[str, int] = {s.roll_no.strip().upper(): s.id for s in existing_students}

        for s_data in valid_students_to_commit:
            roll_upper = s_data["roll_no"].upper()
            if s_data["is_update"] and roll_upper in existing_by_roll:
                st = existing_by_roll[roll_upper]
                st.name = s_data["name"]
                st.email = s_data["email"]
                if s_data["phone"]:
                    st.phone = s_data["phone"]
                if s_data["regulation_id"]:
                    st.regulation_id = s_data["regulation_id"]
                updated_students += 1
            else:
                new_st = Student(
                    regulation_id=s_data["regulation_id"],
                    roll_no=s_data["roll_no"],
                    name=s_data["name"],
                    email=s_data["email"],
                    phone=s_data["phone"],
                    tenant_id=tenant_id,
                )
                session.add(new_st)
                created_students += 1

        await session.flush()

        # Refresh map with newly created student IDs
        refreshed_students = (await session.execute(
            scoped(select(Student), Student, tenant_id)
        )).scalars().all()
        roll_to_student_id = {s.roll_no.strip().upper(): s.id for s in refreshed_students}

        # 2. Insert Enrollments
        existing_enrollments = (await session.execute(
            scoped(select(Enrollment), Enrollment, tenant_id)
        )).scalars().all()
        existing_enr_set = {(e.student_id, e.course_id, e.term.strip().upper()) for e in existing_enrollments}

        for e_data in valid_enrollments_to_commit:
            s_id = roll_to_student_id.get(e_data["roll_no"].upper())
            c_id = e_data["course_id"]
            term_val = e_data["term"]

            if s_id and c_id:
                enr_tuple = (s_id, c_id, term_val.upper())
                if enr_tuple not in existing_enr_set:
                    new_enr = Enrollment(
                        student_id=s_id,
                        course_id=c_id,
                        term=term_val,
                        tenant_id=tenant_id,
                    )
                    session.add(new_enr)
                    existing_enr_set.add(enr_tuple)
                    created_enrollments += 1

        await session.commit()

    return {
        "dry_run": dry_run,
        "can_commit": can_commit,
        "summary": {
            "total_students_found": len(students_preview),
            "valid_students": valid_students_count,
            "students_to_create": students_to_create,
            "students_to_update": students_to_update,
            "invalid_students": invalid_students_count,
            "total_enrollments_found": len(enrollments_preview),
            "valid_enrollments": valid_enrollments_count,
            "invalid_enrollments": invalid_enrollments_count,
            "created_students": created_students,
            "updated_students": updated_students,
            "created_enrollments": created_enrollments,
        },
        "students_preview": students_preview[:100],  # preview capped at 100 for UI performance
        "enrollments_preview": enrollments_preview[:100],
    }
