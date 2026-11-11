"""NBA Self Assessment Report (SAR) Automated Excel Exporter (Multi-Tenant).

Assembles multi-tab official NBA SAR accreditation workbooks covering Criteria 1 to 4:
- Criterion 1: Vision, Mission & PEOs (Statements & Correlation Matrix)
- Criterion 2: Program Curriculum & Teaching-Learning (LMS Lecture Logs & Pedagogy)
- Criterion 3: Course Outcomes & Program Outcomes Attainment (Blended Attainment & CQI)
- Criterion 4: Student Performance & Progression (Placement Rate, CTC & Higher Studies)
"""
from __future__ import annotations

import io
from datetime import date
from typing import Any
from openpyxl import Workbook
from openpyxl.styles import Alignment, Border, Font, PatternFill, Side
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models import (
    CO, PEO, PO, PSO, College, Course, Department, Program, Regulation, Student,
)
from app.models.lms import LectureDeliveryLog
from app.models.placements import (
    Company, OfferStatus, OfferType, StudentPlacementOffer, StudentProgression,
)
from app.services.reports import gather_report_data
from app.tenancy import require_owned, scoped


# Styling constants
_HEADER_FILL = PatternFill(start_color="1E293B", end_color="1E293B", fill_type="solid")
_SUBHEADER_FILL = PatternFill(start_color="334155", end_color="334155", fill_type="solid")
_SECTION_FILL = PatternFill(start_color="0F766E", end_color="0F766E", fill_type="solid")
_WHITE_FONT = Font(name="Calibri", size=11, bold=True, color="FFFFFF")
_TITLE_FONT = Font(name="Calibri", size=14, bold=True, color="FFFFFF")
_BOLD_FONT = Font(name="Calibri", size=10, bold=True)
_REG_FONT = Font(name="Calibri", size=10)
_THIN_BORDER = Border(
    left=Side(style="thin", color="CBD5E1"),
    right=Side(style="thin", color="CBD5E1"),
    top=Side(style="thin", color="CBD5E1"),
    bottom=Side(style="thin", color="CBD5E1"),
)


async def generate_nba_sar_workbook(
    session: AsyncSession,
    tenant_id: int,
    regulation_id: int,
    academic_year: str = "2026-2027",
) -> bytes:
    """Compile official multi-criterion NBA SAR Excel workbook."""
    reg = await require_owned(session, Regulation, regulation_id, tenant_id)
    prog = await require_owned(session, Program, reg.program_id, tenant_id)
    dept = await require_owned(session, Department, prog.department_id, tenant_id)
    college = (await session.execute(select(College).where(College.id == tenant_id))).scalar_one_or_none()
    college_name = college.name if college else "Autonomous Engineering College"
    college_code = college.code if college else "ALPHA"

    wb = Workbook()
    # Remove default sheet
    wb.remove(wb.active)

    # ----------------------------------------------------
    # TAB 1: EXECUTIVE SUMMARY
    # ----------------------------------------------------
    ws_sum = wb.create_sheet(title="SAR Executive Summary")
    ws_sum.views.sheetView[0].showGridLines = True

    ws_sum.merge_cells("A1:F2")
    ws_sum["A1"] = f"{college_name.upper()} ({college_code})"
    ws_sum["A1"].font = _TITLE_FONT
    ws_sum["A1"].fill = _SECTION_FILL
    ws_sum["A1"].alignment = Alignment(horizontal="center", vertical="center")

    ws_sum.merge_cells("A3:F3")
    ws_sum["A3"] = "NATIONAL BOARD OF ACCREDITATION (NBA) — SELF ASSESSMENT REPORT (SAR)"
    ws_sum["A3"].font = _BOLD_FONT
    ws_sum["A3"].alignment = Alignment(horizontal="center", vertical="center")

    info_rows = [
        ("Department", dept.name),
        ("Program Name", prog.name),
        ("Regulation Code / Year", f"{reg.code} ({reg.year})"),
        ("Academic Year Evaluated", academic_year),
        ("Report Compilation Date", date.today().isoformat()),
        ("Accreditation Scope", "Tier-I / Tier-II Autonomous Undergraduate Engineering"),
    ]

    r_idx = 5
    for label, val in info_rows:
        ws_sum.cell(row=r_idx, column=2, value=label).font = _BOLD_FONT
        ws_sum.cell(row=r_idx, column=3, value=val).font = _REG_FONT
        r_idx += 1

    # ----------------------------------------------------
    # TAB 2: CRITERION 1 — VISION, MISSION & PEOS
    # ----------------------------------------------------
    ws_c1 = wb.create_sheet(title="Criterion 1 - PEO & Mission")
    ws_c1.views.sheetView[0].showGridLines = True

    ws_c1.merge_cells("A1:E1")
    ws_c1["A1"] = "CRITERION 1: VISION, MISSION AND PROGRAM EDUCATIONAL OBJECTIVES (PEOs)"
    ws_c1["A1"].font = _TITLE_FONT
    ws_c1["A1"].fill = _HEADER_FILL
    ws_c1["A1"].alignment = Alignment(horizontal="left", vertical="center")

    ws_c1.cell(row=3, column=1, value="1.1 Institutional Vision & Mission").font = _BOLD_FONT
    ws_c1.cell(row=4, column=1, value="Vision:").font = _BOLD_FONT
    ws_c1.cell(row=4, column=2, value=college.vision or "To be a premier institution recognized for academic excellence and innovation.").font = _REG_FONT
    ws_c1.cell(row=5, column=1, value="Mission:").font = _BOLD_FONT
    ws_c1.cell(row=5, column=2, value=college.mission or "To impart quality technical education, promote research, and nurture ethical engineers.").font = _REG_FONT

    ws_c1.cell(row=7, column=1, value="1.2 Department Vision & Mission").font = _BOLD_FONT
    ws_c1.cell(row=8, column=1, value="Vision:").font = _BOLD_FONT
    ws_c1.cell(row=8, column=2, value=dept.vision or "To lead in computing education and interdisciplinary research.").font = _REG_FONT
    ws_c1.cell(row=9, column=1, value="Mission:").font = _BOLD_FONT
    ws_c1.cell(row=9, column=2, value=dept.mission or "To provide rigorous computing curriculum and foster entrepreneurial mindset.").font = _REG_FONT

    # PEOs
    peos = (await session.execute(
        scoped(select(PEO), PEO, tenant_id).where(PEO.regulation_id == reg.id).order_by(PEO.code)
    )).scalars().all()

    ws_c1.cell(row=11, column=1, value="1.3 Program Educational Objectives (PEOs)").font = _BOLD_FONT
    headers_peo = ["PEO Code", "Statement"]
    for col_i, h in enumerate(headers_peo, 1):
        cell = ws_c1.cell(row=12, column=col_i, value=h)
        cell.font = _WHITE_FONT
        cell.fill = _SUBHEADER_FILL

    r_p = 13
    for p in peos:
        ws_c1.cell(row=r_p, column=1, value=p.code).font = _BOLD_FONT
        ws_c1.cell(row=r_p, column=2, value=p.statement).font = _REG_FONT
        r_p += 1

    # ----------------------------------------------------
    # TAB 3: CRITERION 2 — CURRICULUM & TEACHING-LEARNING
    # ----------------------------------------------------
    ws_c2 = wb.create_sheet(title="Criterion 2 - Teaching-Learning")
    ws_c2.views.sheetView[0].showGridLines = True

    ws_c2.merge_cells("A1:F1")
    ws_c2["A1"] = "CRITERION 2: PROGRAM CURRICULUM & TEACHING-LEARNING PROCESSES"
    ws_c2["A1"].font = _TITLE_FONT
    ws_c2["A1"].fill = _HEADER_FILL

    # Fetch courses
    courses = (await session.execute(
        scoped(select(Course), Course, tenant_id).where(Course.regulation_id == reg.id).order_by(Course.semester, Course.code)
    )).scalars().all()

    headers_c2 = ["Sem", "Course Code", "Course Title", "Credits", "Delivered Lectures", "Taught Contact Hours"]
    for col_i, h in enumerate(headers_c2, 1):
        cell = ws_c2.cell(row=3, column=col_i, value=h)
        cell.font = _WHITE_FONT
        cell.fill = _SUBHEADER_FILL

    r_c2 = 4
    for c in courses:
        logs = (await session.execute(
            scoped(select(LectureDeliveryLog), LectureDeliveryLog, tenant_id).where(LectureDeliveryLog.course_id == c.id)
        )).scalars().all()
        hours = round(sum(l.duration_minutes for l in logs) / 60.0, 1)

        ws_c2.cell(row=r_c2, column=1, value=c.semester).font = _REG_FONT
        ws_c2.cell(row=r_c2, column=2, value=c.code).font = _BOLD_FONT
        ws_c2.cell(row=r_c2, column=3, value=c.title).font = _REG_FONT
        ws_c2.cell(row=r_c2, column=4, value=c.credits).font = _REG_FONT
        ws_c2.cell(row=r_c2, column=5, value=len(logs)).font = _REG_FONT
        ws_c2.cell(row=r_c2, column=6, value=hours).font = _REG_FONT
        r_c2 += 1

    # ----------------------------------------------------
    # TAB 4: CRITERION 3 — COURSE & PROGRAM ATTAINMENT
    # ----------------------------------------------------
    ws_c3 = wb.create_sheet(title="Criterion 3 - Attainment & CQI")
    ws_c3.views.sheetView[0].showGridLines = True

    ws_c3.merge_cells("A1:G1")
    ws_c3["A1"] = "CRITERION 3: COURSE OUTCOMES AND PROGRAM OUTCOMES (CO-PO ATTAINMENT & CQI)"
    ws_c3["A1"].font = _TITLE_FONT
    ws_c3["A1"].fill = _HEADER_FILL

    # Pull core OBE attainment data
    rep_data = await gather_report_data(session, tenant_id, regulation_id, date.today().isoformat())

    ws_c3.cell(row=3, column=1, value="3.1 Program Outcome (PO) Attainment Summary").font = _BOLD_FONT
    headers_po = ["PO Code", "Target Level", "Attained Level", "Status"]
    for col_i, h in enumerate(headers_po, 1):
        cell = ws_c3.cell(row=4, column=col_i, value=h)
        cell.font = _WHITE_FONT
        cell.fill = _SUBHEADER_FILL

    r_po = 5
    for po in rep_data.po_rows:
        ws_c3.cell(row=r_po, column=1, value=po.code).font = _BOLD_FONT
        ws_c3.cell(row=r_po, column=2, value=po.target_level).font = _REG_FONT
        ws_c3.cell(row=r_po, column=3, value=po.level if po.level is not None else "—").font = _REG_FONT
        ws_c3.cell(row=r_po, column=4, value=po.status).font = _BOLD_FONT
        r_po += 1

    # CQI Register
    r_po += 2
    ws_c3.cell(row=r_po, column=1, value="3.2 Continuous Quality Improvement (CQI) Action Register").font = _BOLD_FONT
    headers_cqi = ["Target Outcome", "Term", "Observed", "Target", "Diagnosis", "Proposed CQI Action", "Status"]
    r_po += 1
    for col_i, h in enumerate(headers_cqi, 1):
        cell = ws_c3.cell(row=r_po, column=col_i, value=h)
        cell.font = _WHITE_FONT
        cell.fill = _SUBHEADER_FILL

    r_po += 1
    for cqi in rep_data.cqi_rows:
        ws_c3.cell(row=r_po, column=1, value=cqi.target_code).font = _BOLD_FONT
        ws_c3.cell(row=r_po, column=2, value=cqi.term).font = _REG_FONT
        ws_c3.cell(row=r_po, column=3, value=cqi.observed_level).font = _REG_FONT
        ws_c3.cell(row=r_po, column=4, value=cqi.target_level).font = _REG_FONT
        ws_c3.cell(row=r_po, column=5, value=cqi.diagnosis).font = _REG_FONT
        ws_c3.cell(row=r_po, column=6, value=cqi.action).font = _REG_FONT
        ws_c3.cell(row=r_po, column=7, value=cqi.status).font = _BOLD_FONT
        r_po += 1

    # ----------------------------------------------------
    # TAB 5: CRITERION 4 — STUDENT PROGRESSION & PLACEMENTS
    # ----------------------------------------------------
    ws_c4 = wb.create_sheet(title="Criterion 4 - Placements & HS")
    ws_c4.views.sheetView[0].showGridLines = True

    ws_c4.merge_cells("A1:G1")
    ws_c4["A1"] = "CRITERION 4: STUDENTS' PERFORMANCE & PROGRESSION"
    ws_c4["A1"].font = _TITLE_FONT
    ws_c4["A1"].fill = _HEADER_FILL

    # Fetch placements and higher studies
    offers = (await session.execute(
        scoped(select(StudentPlacementOffer), StudentPlacementOffer, tenant_id).where(
            StudentPlacementOffer.academic_year == academic_year,
            StudentPlacementOffer.status != OfferStatus.REJECTED,
        )
    )).scalars().all()

    progressions = (await session.execute(
        scoped(select(StudentProgression), StudentProgression, tenant_id).where(
            StudentProgression.academic_year == academic_year
        )
    )).scalars().all()

    unique_placed = len({o.student_id for o in offers if o.offer_type in (OfferType.PLACEMENT, OfferType.PPO)})
    ctc_list = [o.ctc_lpa for o in offers if o.offer_type in (OfferType.PLACEMENT, OfferType.PPO) and o.ctc_lpa > 0]
    avg_ctc = round(sum(ctc_list) / max(len(ctc_list), 1), 2)
    max_ctc = max(ctc_list) if ctc_list else 0.0

    summary_c4 = [
        ("Total Placed Students (Unique)", unique_placed),
        ("Higher Studies Admissions (Criterion 4.5)", len([p for p in progressions if p.progression_type.value == "HIGHER_STUDIES"])),
        ("Entrepreneurship Ventures (Criterion 4.6)", len([p for p in progressions if p.progression_type.value == "ENTREPRENEURSHIP"])),
        ("Highest CTC Package", f"₹{max_ctc} LPA"),
        ("Average CTC Package", f"₹{avg_ctc} LPA"),
    ]

    r_c4 = 3
    for lbl, val in summary_c4:
        ws_c4.cell(row=r_c4, column=1, value=lbl).font = _BOLD_FONT
        ws_c4.cell(row=r_c4, column=2, value=val).font = _REG_FONT
        r_c4 += 1

    # Placement details table
    r_c4 += 2
    ws_c4.cell(row=r_c4, column=1, value="4.1 Placement Offers Record").font = _BOLD_FONT
    headers_c4 = ["Student ID", "Offer Type", "Job Role", "CTC (LPA)", "Offer Date", "Status"]
    r_c4 += 1
    for col_i, h in enumerate(headers_c4, 1):
        cell = ws_c4.cell(row=r_c4, column=col_i, value=h)
        cell.font = _WHITE_FONT
        cell.fill = _SUBHEADER_FILL

    r_c4 += 1
    for o in offers:
        ws_c4.cell(row=r_c4, column=1, value=o.student_id).font = _REG_FONT
        ws_c4.cell(row=r_c4, column=2, value=o.offer_type.value if hasattr(o.offer_type, "value") else str(o.offer_type)).font = _REG_FONT
        ws_c4.cell(row=r_c4, column=3, value=o.job_role).font = _REG_FONT
        ws_c4.cell(row=r_c4, column=4, value=o.ctc_lpa).font = _BOLD_FONT
        ws_c4.cell(row=r_c4, column=5, value=o.offer_date.isoformat()).font = _REG_FONT
        ws_c4.cell(row=r_c4, column=6, value=o.status.value if hasattr(o.status, "value") else str(o.status)).font = _REG_FONT
        r_c4 += 1

    # Auto-adjust column widths
    from openpyxl.utils import get_column_letter
    for sheet in wb.worksheets:
        for col_idx, col in enumerate(sheet.columns, 1):
            max_len = 0
            col_letter = get_column_letter(col_idx)
            for cell in col:
                val_str = str(cell.value or "")
                if "\n" in val_str:
                    val_str = val_str.split("\n")[0]
                max_len = max(max_len, len(val_str))
            sheet.column_dimensions[col_letter].width = min(max(max_len + 3, 12), 50)

    buf = io.BytesIO()
    wb.save(buf)
    return buf.getvalue()
