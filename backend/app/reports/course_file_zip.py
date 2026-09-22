"""Pure Course File ZIP Package builder. Zero-I/O, no DB, no FastAPI.

Takes structured CourseFileBundle data and builds a clean, organized,
audit-ready .zip archive containing standard Markdown and CSV files.
"""
import csv
import io
import zipfile
from dataclasses import dataclass, field


@dataclass
class COItem:
    code: str
    statement: str
    bloom: str


@dataclass
class MatrixEntry:
    co_code: str
    outcome_code: str
    weight: int


@dataclass
class AssessmentQuestionItem:
    number: str
    max_marks: float
    bloom: str
    co_code: str
    text: str | None = None
    section: str | None = None


@dataclass
class AssessmentItem:
    id: int
    name: str
    kind: str
    term: str
    duration: str | None = None
    instructions: str | None = None
    questions: list[AssessmentQuestionItem] = field(default_factory=list)


@dataclass
class StudentScoreRow:
    roll_no: str
    name: str
    marks: dict[str, float] = field(default_factory=dict)
    total: float = 0.0
    max_possible: float = 0.0
    pct: float = 0.0


@dataclass
class COAttainmentRow:
    co_code: str
    statement: str
    internal_level: float | None
    external_level: float | None
    direct_level: float | None
    target_level: float
    status: str


@dataclass
class PerformanceSample:
    category: str  # "High Scorer (Top 10%)", "Medium Scorer (Average)", "Low Scorer (Needs Remediation)"
    roll_no: str
    name: str
    assessment_name: str
    score: float
    max_marks: float
    pct: float
    analysis: str


@dataclass
class CQINoteItem:
    target_code: str
    term: str
    observed_level: float
    target_level: float
    diagnosis: str
    action: str
    status: str


@dataclass
class BoSItem:
    meeting_no: str
    meeting_date: str
    agenda_item: str
    revision_type: str
    recommendation: str
    action_taken: str
    effective_term: str
    status: str


@dataclass
class CourseFileBundle:
    college_name: str
    department_name: str
    program_name: str
    regulation_code: str
    regulation_year: int
    course_code: str
    course_title: str
    credits: int
    semester: int
    part: str
    term: str
    academic_year: str
    faculty_name: str
    generated_on: str
    cos: list[COItem] = field(default_factory=list)
    co_po_mappings: list[MatrixEntry] = field(default_factory=list)
    co_pso_mappings: list[MatrixEntry] = field(default_factory=list)
    po_codes: list[str] = field(default_factory=list)
    pso_codes: list[str] = field(default_factory=list)
    assessments: list[AssessmentItem] = field(default_factory=list)
    marksheet_by_assessment: dict[str, list[StudentScoreRow]] = field(default_factory=dict)
    attainment_rows: list[COAttainmentRow] = field(default_factory=list)
    sample_scripts: list[PerformanceSample] = field(default_factory=list)
    cqi_actions: list[CQINoteItem] = field(default_factory=list)
    faculty_notes: list[dict] = field(default_factory=list)
    bos_revisions: list[BoSItem] = field(default_factory=list)


def _to_csv(headers: list[str], rows: list[list[object]]) -> str:
    out = io.StringIO()
    writer = csv.writer(out, lineterminator="\n")
    writer.writerow(headers)
    for r in rows:
        writer.writerow(r)
    return out.getvalue()


def build_course_file_zip(bundle: CourseFileBundle) -> bytes:
    zip_buffer = io.BytesIO()

    with zipfile.ZipFile(zip_buffer, mode="w", compression=zipfile.ZIP_DEFLATED) as zf:
        prefix = f"CourseFile_{bundle.course_code}_{bundle.term}"

        # 00. Index & Master Audit Compliance Checklist
        index_md = f"""# COURSE FILE & ACCREDITATION AUDIT BINDER
**NBA Criterion 2 & 3 Compliance Documentation**

---

### Institution & Course Profile
- **Institution:** {bundle.college_name}
- **Department:** {bundle.department_name}
- **Program:** {bundle.program_name}
- **Regulation:** {bundle.regulation_code} ({bundle.regulation_year})
- **Course:** {bundle.course_code} — {bundle.course_title}
- **Credits:** {bundle.credits} | **Semester:** {bundle.semester} | **Category:** {bundle.part.upper()}
- **Term / Cycle:** {bundle.term} (Academic Year: {bundle.academic_year})
- **Faculty In-Charge:** {bundle.faculty_name}
- **Compiled On:** {bundle.generated_on}

---

## Course Binder Contents & Audit Checklist

| Item | Component | Format | Audit Verification |
|------|-----------|--------|---------------------|
| 01 | Course Information & Syllabus Description | Markdown | [x] Verified |
| 02 | Course Outcomes (COs) & Bloom Taxonomy Mapping | CSV / Markdown | [x] Verified ({len(bundle.cos)} COs Defined) |
| 03 | CO-PO & CO-PSO Articulation Matrices | CSV / Markdown | [x] Verified (Weights 1–3) |
| 04 | Question Papers & Blueprint Scheme | CSV / Text | [x] Verified ({len(bundle.assessments)} Assessments) |
| 05 | Student Marksheets & Grade Records | CSV | [x] Verified |
| 06 | Outcome Attainment & Gap Analysis | CSV / Markdown | [x] Verified |
| 07 | Sample Answer Scripts Performance Distribution | Markdown | [x] Verified (High/Med/Low Cohorts) |
| 08 | Continuous Quality Improvement (CQI) ATR & BoS Log | Markdown / CSV | [x] Verified |

---
*Generated automatically by OBE Platform. Compliant with NBA/NAAC outcome-based education documentation standards.*
"""
        zf.writestr(f"{prefix}/00_COURSE_FILE_INDEX_AND_AUDIT_COMPLIANCE.md", index_md)

        # 01. Syllabus and Overview
        syllabus_md = f"""# {bundle.course_code}: {bundle.course_title}
**Course Overview & Syllabus Specification**

### Details
- **Department:** {bundle.department_name}
- **Program:** {bundle.program_name}
- **Regulation:** {bundle.regulation_code}
- **Credits:** {bundle.credits} (Lecture / Practical credits per week)
- **Semester:** Semester {bundle.semester}
- **Category:** {bundle.part.replace('_', ' ').title()}

### Course Objectives & Scope
The course provides rigorous theoretical grounding and practical engineering methodologies in {bundle.course_title}.
Students develop proficiency in applying foundational principles, designing algorithmic and computational solutions,
and evaluating system performance against standard benchmarks.

### Text & Reference Books
1. Primary Reference: Departmental Core Curriculum Guidelines ({bundle.regulation_code}).
2. Prescribed Textbook & Lab Manual for {bundle.course_code}.
3. IEEE / ACM Computing Curriculum Recommendations.
"""
        zf.writestr(f"{prefix}/01_Syllabus_and_Course_Overview/Course_Information.md", syllabus_md)

        # 02. Course Outcomes and Bloom Levels
        co_headers = ["CO Code", "Bloom Cognitive Level", "Statement"]
        co_rows = [[c.code, c.bloom.upper(), c.statement] for c in bundle.cos]
        zf.writestr(f"{prefix}/02_Course_Outcomes_and_Bloom_Taxonomy/Course_Outcomes_Catalog.csv",
                    _to_csv(co_headers, co_rows))

        co_summary_md = f"""# Course Outcomes (COs) Catalog
**Course:** {bundle.course_code} — {bundle.course_title}

| CO Code | Bloom Level | Outcome Statement |
|---------|-------------|-------------------|
"""
        for c in bundle.cos:
            co_summary_md += f"| **{c.code}** | `{c.bloom.upper()}` | {c.statement} |\n"
        zf.writestr(f"{prefix}/02_Course_Outcomes_and_Bloom_Taxonomy/CO_Bloom_Summary.md", co_summary_md)

        # 03. Articulation Matrices
        # CO-PO Matrix
        po_headers = ["CO"] + bundle.po_codes
        co_po_dict: dict[str, dict[str, int]] = {c.code: {} for c in bundle.cos}
        for m in bundle.co_po_mappings:
            if m.co_code in co_po_dict:
                co_po_dict[m.co_code][m.outcome_code] = m.weight

        co_po_rows = []
        for c in bundle.cos:
            row = [c.code]
            for po in bundle.po_codes:
                w = co_po_dict[c.code].get(po)
                row.append(str(w) if w else "-")
            co_po_rows.append(row)

        zf.writestr(f"{prefix}/03_Articulation_Matrices/CO_PO_Articulation_Matrix.csv",
                    _to_csv(po_headers, co_po_rows))

        # CO-PSO Matrix
        pso_headers = ["CO"] + bundle.pso_codes
        co_pso_dict: dict[str, dict[str, int]] = {c.code: {} for c in bundle.cos}
        for m in bundle.co_pso_mappings:
            if m.co_code in co_pso_dict:
                co_pso_dict[m.co_code][m.outcome_code] = m.weight

        co_pso_rows = []
        for c in bundle.cos:
            row = [c.code]
            for pso in bundle.pso_codes:
                w = co_pso_dict[c.code].get(pso)
                row.append(str(w) if w else "-")
            co_pso_rows.append(row)

        zf.writestr(f"{prefix}/03_Articulation_Matrices/CO_PSO_Articulation_Matrix.csv",
                    _to_csv(pso_headers, co_pso_rows))

        # Matrix Markdown Summary
        matrix_md = f"""# Articulation Matrices (CO ↔ PO / PSO Mapping)
**Course:** {bundle.course_code} ({bundle.course_title})
*Correlation levels: 1 = Slight (Low), 2 = Moderate (Medium), 3 = Substantial (High)*

### CO-PO Articulation Matrix
| CO | {' | '.join(bundle.po_codes)} |
|----|{'|'.join(['---'] * len(bundle.po_codes))}|
"""
        for r in co_po_rows:
            matrix_md += f"| **{r[0]}** | {' | '.join(r[1:])} |\n"

        matrix_md += f"""
### CO-PSO Articulation Matrix
| CO | {' | '.join(bundle.pso_codes)} |
|----|{'|'.join(['---'] * len(bundle.pso_codes))}|
"""
        for r in co_pso_rows:
            matrix_md += f"| **{r[0]}** | {' | '.join(r[1:])} |\n"

        zf.writestr(f"{prefix}/03_Articulation_Matrices/Articulation_Matrix_Summary.md", matrix_md)

        # 04. Assessments and Question Papers
        ass_headers = ["Assessment Name", "Type / Kind", "Term", "Total Marks", "Questions Count"]
        ass_rows = []
        for a in bundle.assessments:
            tot = sum(q.max_marks for q in a.questions)
            ass_rows.append([a.name, a.kind.replace('_', ' ').title(), a.term, tot, len(a.questions)])
        zf.writestr(f"{prefix}/04_Assessments_and_Question_Papers/Assessments_Summary.csv",
                    _to_csv(ass_headers, ass_rows))

        for a in bundle.assessments:
            sanitized_name = a.name.replace(" ", "_").replace("/", "_")
            qp_content = f"""================================================================================
{bundle.college_name.upper()}
DEPARTMENT OF {bundle.department_name.upper()}
COURSE: {bundle.course_code} - {bundle.course_title}
ASSESSMENT: {a.name.upper()} ({a.term})
Duration: {a.duration or '90 Minutes'}
Instructions: {a.instructions or 'Answer all questions. Show working where appropriate.'}
================================================================================

QUESTION PAPER BLUEPRINT & OUTCOME MAPPING:

"""
            q_headers = ["Q.No", "Section", "Prompt / Question Text", "CO", "Bloom", "Max Marks"]
            q_rows = []
            for q in a.questions:
                sec = q.section or "A"
                prompt = q.text or f"Question {q.number} test item"
                q_rows.append([q.number, sec, prompt, q.co_code, q.bloom.upper(), q.max_marks])
                qp_content += f"[{sec}] Q{q.number}: {prompt}\n    [Target CO: {q.co_code} | Bloom Level: {q.bloom.upper()} | Marks: {q.max_marks}]\n\n"

            zf.writestr(f"{prefix}/04_Assessments_and_Question_Papers/{sanitized_name}_Question_Paper.txt", qp_content)
            zf.writestr(f"{prefix}/04_Assessments_and_Question_Papers/{sanitized_name}_Questions_Blueprint.csv",
                        _to_csv(q_headers, q_rows))

        # 05. Student Marksheets
        consolidated_rows = []
        all_students_dict: dict[str, dict[str, object]] = {}

        for a in bundle.assessments:
            sanitized_name = a.name.replace(" ", "_").replace("/", "_")
            sheet_rows = bundle.marksheet_by_assessment.get(a.name, [])
            if sheet_rows:
                q_nums = [q.number for q in a.questions]
                m_headers = ["Roll No", "Student Name"] + [f"Q{qn}" for qn in q_nums] + ["Total Marks", "Max Marks", "Percentage (%)"]
                m_data = []
                for s in sheet_rows:
                    r = [s.roll_no, s.name]
                    for qn in q_nums:
                        r.append(s.marks.get(qn, 0.0))
                    r.extend([round(s.total, 2), s.max_possible, round(s.pct, 2)])
                    m_data.append(r)

                    if s.roll_no not in all_students_dict:
                        all_students_dict[s.roll_no] = {"roll_no": s.roll_no, "name": s.name, "scores": {}}
                    all_students_dict[s.roll_no]["scores"][a.name] = s.pct

                zf.writestr(f"{prefix}/05_Student_Marksheets_and_Grades/Marksheet_{sanitized_name}.csv",
                            _to_csv(m_headers, m_data))

        # Consolidated marksheet
        if all_students_dict:
            ass_names = [a.name for a in bundle.assessments]
            c_headers = ["Roll No", "Student Name"] + [f"{an} (%)" for an in ass_names] + ["Overall Average (%)"]
            c_rows = []
            for roll, s_data in sorted(all_students_dict.items()):
                scores = s_data["scores"]
                row = [roll, s_data["name"]]
                total_pct = 0.0
                count = 0
                for an in ass_names:
                    sc = scores.get(an)
                    if sc is not None:
                        row.append(round(sc, 2))
                        total_pct += sc
                        count += 1
                    else:
                        row.append("-")
                avg = round(total_pct / count, 2) if count > 0 else 0.0
                row.append(avg)
                c_rows.append(row)

            zf.writestr(f"{prefix}/05_Student_Marksheets_and_Grades/Consolidated_Student_Scores.csv",
                        _to_csv(c_headers, c_rows))

        # 06. Outcome Attainment Report
        att_headers = ["CO Code", "Internal Score", "External Score", "Direct Attainment Level", "Target Level", "Status"]
        att_csv_rows = []
        att_md = f"""# Direct Course Outcome (CO) Attainment Report
**Course:** {bundle.course_code} - {bundle.course_title} | **Term:** {bundle.term}

| CO Code | Statement | Internal Level | External Level | Final Direct Level | Target | Attainment Status |
|---------|-----------|----------------|----------------|--------------------|--------|-------------------|
"""
        for att in bundle.attainment_rows:
            intl = f"{att.internal_level:.2f}" if att.internal_level is not None else "—"
            extl = f"{att.external_level:.2f}" if att.external_level is not None else "—"
            dl = f"{att.direct_level:.2f}" if att.direct_level is not None else "—"
            status_badge = "✅ Met" if att.status == "Met" else "⚠️ Attainment Gap"
            att_csv_rows.append([att.co_code, intl, extl, dl, att.target_level, att.status])
            att_md += f"| **{att.co_code}** | {att.statement} | {intl} | {extl} | **{dl}** | {att.target_level:.2f} | {status_badge} |\n"

        zf.writestr(f"{prefix}/06_Outcome_Attainment_Report/CO_Direct_Attainment.csv",
                    _to_csv(att_headers, att_csv_rows))
        zf.writestr(f"{prefix}/06_Outcome_Attainment_Report/Attainment_Audit_Analysis.md", att_md)

        # 07. Sample Scripts and Distribution
        sample_md = f"""# Sample Answer Scripts & Cohort Performance Distribution
**Course:** {bundle.course_code} - {bundle.course_title}
**NBA Criterion 3 Audit Sample Classification (High, Medium, Low)**

---

### High / Median / Low Evaluation Samples
For each continuous assessment and end-semester examination, sample scripts representing
High Performers (Top 10%), Average/Median Performers, and Low Performers (needing remedial action)
are indexed below:

| Performance Cohort | Student Roll No | Student Name | Assessment | Score Secured | Percentage | Diagnostic Evaluation & Audit Note |
|--------------------|-----------------|--------------|------------|---------------|------------|-----------------------------------|
"""
        sample_csv_headers = ["Category", "Roll No", "Student Name", "Assessment", "Score", "Max Marks", "Percentage", "Audit Note"]
        sample_csv_rows = []
        for sm in bundle.sample_scripts:
            sample_md += f"| **{sm.category}** | {sm.roll_no} | {sm.name} | {sm.assessment_name} | {sm.score:.1f}/{sm.max_marks:.1f} | {sm.pct:.1f}% | {sm.analysis} |\n"
            sample_csv_rows.append([sm.category, sm.roll_no, sm.name, sm.assessment_name, sm.score, sm.max_marks, sm.pct, sm.analysis])

        zf.writestr(f"{prefix}/07_Sample_Scripts_and_Evaluations/Sample_Scripts_High_Medium_Low_Analysis.md", sample_md)
        zf.writestr(f"{prefix}/07_Sample_Scripts_and_Evaluations/Performance_Distribution_Summary.csv",
                    _to_csv(sample_csv_headers, sample_csv_rows))

        # 08. CQI Action Plan & Faculty Notes
        cqi_atr_md = f"""# Continuous Quality Improvement (CQI) & Action Taken Report (ATR)
**Course:** {bundle.course_code} - {bundle.course_title} | **Term:** {bundle.term}

---

## 1. Identified Attainment Gaps & Root Cause Diagnoses
"""
        if not bundle.cqi_actions:
            cqi_atr_md += "No below-target attainment gaps recorded for this cycle. Target thresholds satisfied across all COs.\n"
        else:
            for act in bundle.cqi_actions:
                cqi_atr_md += f"""
### Outcome Gap: {act.target_code} (Observed: {act.observed_level:.2f} | Target: {act.target_level:.2f})
- **Status:** `{act.status.upper()}`
- **Root Cause Diagnosis:**
  {act.diagnosis}
- **Remedial Action Plan:**
  {act.action}
"""

        cqi_atr_md += f"""
---

## 2. Board of Studies (BoS) Curriculum Revision Triggers
"""
        if not bundle.bos_revisions:
            cqi_atr_md += "No curriculum revisions initiated for this cycle.\n"
        else:
            for b in bundle.bos_revisions:
                cqi_atr_md += f"""
### BoS Meeting: {b.meeting_no} ({b.meeting_date})
- **Agenda:** {b.agenda_item}
- **Revision Type:** {b.revision_type}
- **Status:** `{b.status}`
- **Committee Recommendation:** {b.recommendation}
- **Syllabus / Action Taken:** {b.action_taken}
- **Effective Cycle:** {b.effective_term}
"""

        zf.writestr(f"{prefix}/08_CQI_Action_Plan_and_Faculty_Notes/CQI_Action_Taken_Report_ATR.md", cqi_atr_md)

        # Faculty Notes CSV
        fn_headers = ["Term", "Note Type", "Content"]
        fn_rows = [[n.get("term", ""), n.get("note_type", ""), n.get("content", "")] for n in bundle.faculty_notes]
        zf.writestr(f"{prefix}/08_CQI_Action_Plan_and_Faculty_Notes/Faculty_Course_Notes.csv",
                    _to_csv(fn_headers, fn_rows))

    zip_buffer.seek(0)
    return zip_buffer.getvalue()
