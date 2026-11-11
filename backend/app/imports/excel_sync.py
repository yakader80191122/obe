"""Full System Excel Import, Sync, and Export Engine for OBE System.

Supports Excel Templates, Multi-sheet Excel export, and parsing/upserting:
1. Students & Roster
2. Courses & Curriculum
3. CO-PO Attainment Matrix
4. Assessment Marks
"""
import io
from typing import Any
from openpyxl import Workbook, load_workbook
from openpyxl.styles import Font, PatternFill, Alignment, Border, Side
from openpyxl.utils import get_column_letter

HEADER_FILL = PatternFill(start_color="1F2937", end_color="1F2937", fill_type="solid")
HEADER_FONT = Font(name="Arial", size=11, bold=True, color="FFFFFF")
SUBHEADER_FILL = PatternFill(start_color="F3F4F6", end_color="F3F4F6", fill_type="solid")
SUBHEADER_FONT = Font(name="Arial", size=10, italic=True, color="374151")
BORDER_THIN = Border(
    left=Side(style='thin', color='E5E7EB'),
    right=Side(style='thin', color='E5E7EB'),
    top=Side(style='thin', color='E5E7EB'),
    bottom=Side(style='thin', color='E5E7EB')
)

def _style_header_row(ws, row_idx: int, bg_fill=HEADER_FILL, font=HEADER_FONT):
    for cell in ws[row_idx]:
        cell.fill = bg_fill
        cell.font = font
        cell.alignment = Alignment(horizontal="center", vertical="center")
        cell.border = BORDER_THIN

def _autofit_columns(ws):
    for col in ws.columns:
        max_len = max(len(str(cell.value or '')) for cell in col)
        col_letter = get_column_letter(col[0].column)
        ws.column_dimensions[col_letter].width = max(max_len + 4, 12)


# ==========================================
# 1. STUDENTS & ROSTER EXCEL SYNC
# ==========================================
STUDENT_HEADERS = ["Roll No / USN", "Full Name", "Email", "Department", "Term / Batch"]

def build_students_template() -> bytes:
    wb = Workbook()
    ws = wb.active
    ws.title = "Students_Roster"
    ws.append(STUDENT_HEADERS)
    _style_header_row(ws, 1)
    
    # Sample rows
    sample_data = [
        ["2024CS001", "Aarav Sharma", "aarav.sharma@univ.edu", "CSE", "2024-2028"],
        ["2024CS002", "Ananya Verma", "ananya.verma@univ.edu", "CSE", "2024-2028"],
        ["2024EC001", "Rohan Gupta", "rohan.gupta@univ.edu", "ECE", "2024-2028"],
    ]
    for r in sample_data:
        ws.append(r)
    
    _autofit_columns(ws)
    out = io.BytesIO()
    wb.save(out)
    return out.getvalue()

def parse_students_excel(data: bytes) -> tuple[list[dict[str, Any]], list[str]]:
    wb = load_workbook(io.BytesIO(data), data_only=True)
    ws = wb.active
    rows: list[dict[str, Any]] = []
    errors: list[str] = []
    
    header = [str(c.value or '').strip() for c in ws[1]]
    
    for r_idx in range(2, ws.max_row + 1):
        cell_vals = [ws.cell(row=r_idx, column=c_idx).value for c_idx in range(1, len(STUDENT_HEADERS) + 1)]
        if not any(cell_vals):
            continue
        
        roll_no = str(cell_vals[0] or '').strip()
        name = str(cell_vals[1] or '').strip()
        email = str(cell_vals[2] or '').strip()
        dept = str(cell_vals[3] or '').strip() if cell_vals[3] else None
        term = str(cell_vals[4] or '').strip() if cell_vals[4] else None

        if not roll_no:
            errors.append(f"Row {r_idx}: Roll No / USN is required")
            continue
        if not name:
            errors.append(f"Row {r_idx}: Student Name is required")
            continue
            
        rows.append({
            "roll_no": roll_no,
            "name": name,
            "email": email or f"{roll_no.lower()}@student.edu",
            "department": dept,
            "term": term
        })
        
    return rows, errors


# ==========================================
# 2. COURSES EXCEL SYNC
# ==========================================
COURSE_HEADERS = ["Course Code", "Course Name", "Credits", "Department", "Semester / Term"]

def build_courses_template() -> bytes:
    wb = Workbook()
    ws = wb.active
    ws.title = "Courses_Catalog"
    ws.append(COURSE_HEADERS)
    _style_header_row(ws, 1)
    
    sample_courses = [
        ["CS101", "Data Structures & Algorithms", 4, "CSE", "Sem 3"],
        ["CS102", "Database Management Systems", 3, "CSE", "Sem 4"],
        ["EC201", "Digital Signal Processing", 4, "ECE", "Sem 5"],
    ]
    for r in sample_courses:
        ws.append(r)
        
    _autofit_columns(ws)
    out = io.BytesIO()
    wb.save(out)
    return out.getvalue()

def parse_courses_excel(data: bytes) -> tuple[list[dict[str, Any]], list[str]]:
    wb = load_workbook(io.BytesIO(data), data_only=True)
    ws = wb.active
    rows: list[dict[str, Any]] = []
    errors: list[str] = []

    for r_idx in range(2, ws.max_row + 1):
        vals = [ws.cell(row=r_idx, column=c_idx).value for c_idx in range(1, len(COURSE_HEADERS) + 1)]
        if not any(vals):
            continue
        
        code = str(vals[0] or '').strip().upper()
        title = str(vals[1] or '').strip()
        credits_raw = vals[2]
        dept = str(vals[3] or '').strip() if vals[3] else None
        term = str(vals[4] or '').strip() if vals[4] else None

        if not code:
            errors.append(f"Row {r_idx}: Course Code is required")
            continue
        if not title:
            errors.append(f"Row {r_idx}: Course Name is required")
            continue

        try:
            credits_val = float(credits_raw) if credits_raw is not None else 3.0
        except (ValueError, TypeError):
            errors.append(f"Row {r_idx}: Invalid credits '{credits_raw}'")
            continue

        rows.append({
            "code": code,
            "title": title,
            "credits": credits_val,
            "department": dept,
            "term": term
        })

    return rows, errors


# ==========================================
# 3. CO-PO MATRIX EXCEL SYNC
# ==========================================
def build_copo_matrix_template(course_code: str, cos: list[str], pos: list[str]) -> bytes:
    wb = Workbook()
    ws = wb.active
    ws.title = f"CO_PO_{course_code[:15]}"
    
    headers = ["CO Code", "CO Description", *pos]
    ws.append(headers)
    _style_header_row(ws, 1)

    for co in cos:
        row = [co, f"Description for {co}", *[0] * len(pos)]
        ws.append(row)

    _autofit_columns(ws)
    out = io.BytesIO()
    wb.save(out)
    return out.getvalue()

def parse_copo_matrix_excel(data: bytes, valid_pos: list[str]) -> tuple[list[dict[str, Any]], list[str]]:
    wb = load_workbook(io.BytesIO(data), data_only=True)
    ws = wb.active
    header = [str(c.value or '').strip() for c in ws[1]]
    
    if len(header) < 2 or header[0] != "CO Code":
        return [], ["Invalid matrix format: First column must be 'CO Code'"]

    po_cols: dict[int, str] = {}
    for idx, col_name in enumerate(header):
        if idx >= 2 and col_name in valid_pos:
            po_cols[idx] = col_name

    mappings: list[dict[str, Any]] = []
    errors: list[str] = []

    for r_idx in range(2, ws.max_row + 1):
        co_code = str(ws.cell(row=r_idx, column=1).value or '').strip()
        if not co_code:
            continue
        
        for col_idx, po_code in po_cols.items():
            raw_val = ws.cell(row=r_idx, column=col_idx + 1).value
            if raw_val is None or raw_val == "":
                val = 0
            else:
                try:
                    val = int(raw_val)
                    if val not in (0, 1, 2, 3):
                        errors.append(f"Row {r_idx} ({co_code}-{po_code}): level must be 0, 1, 2, or 3 (got {val})")
                        continue
                except (ValueError, TypeError):
                    errors.append(f"Row {r_idx} ({co_code}-{po_code}): invalid level '{raw_val}'")
                    continue
            
            if val > 0:
                mappings.append({
                    "co_code": co_code,
                    "po_code": po_code,
                    "level": val
                })

    return mappings, errors
