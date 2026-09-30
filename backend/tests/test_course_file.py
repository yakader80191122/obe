import io
import zipfile
import pytest

from app.enums import AssessmentKind, Bloom, CoursePart
from app.models import (
    Assessment,
    CO,
    COPOMap,
    Course,
    CourseNote,
    Mark,
    PO,
    Question,
    Student,
)
from app.reports.course_file_zip import (
    AssessmentItem,
    AssessmentQuestionItem,
    COAttainmentRow,
    COItem,
    CourseFileBundle,
    CQINoteItem,
    MatrixEntry,
    PerformanceSample,
    StudentScoreRow,
    build_course_file_zip,
)
from tests.conftest import login


def test_pure_course_file_zip_builder():
    bundle = CourseFileBundle(
        college_name="Alpha College of Engineering",
        department_name="Computer Science & Engineering",
        program_name="B.Sc. Computer Science",
        regulation_code="RCS2024",
        regulation_year=2024,
        course_code="CS101",
        course_title="Programming in Python",
        credits=4,
        semester=1,
        part="part_iii",
        term="2026-ODD",
        academic_year="2026-2027",
        faculty_name="Prof. Alan Turing",
        generated_on="2026-09-22",
        cos=[
            COItem(code="CO1", statement="Understand Python fundamentals", bloom="k2"),
            COItem(code="CO2", statement="Apply control flow and functions", bloom="k3"),
        ],
        co_po_mappings=[
            MatrixEntry(co_code="CO1", outcome_code="PO1", weight=3),
            MatrixEntry(co_code="CO2", outcome_code="PO1", weight=2),
        ],
        po_codes=["PO1", "PO2"],
        pso_codes=["PSO1"],
        assessments=[
            AssessmentItem(
                id=1,
                name="CIA 1",
                kind="internal_test",
                term="2026-ODD",
                questions=[
                    AssessmentQuestionItem(number="1", max_marks=10, bloom="k2", co_code="CO1", text="Explain variables"),
                ],
            )
        ],
        marksheet_by_assessment={
            "CIA 1": [
                StudentScoreRow(roll_no="R01", name="Alice", marks={"1": 9.0}, total=9.0, max_possible=10.0, pct=90.0)
            ]
        },
        attainment_rows=[
            COAttainmentRow(co_code="CO1", statement="Understand Python fundamentals", internal_level=2.5, external_level=2.0, direct_level=2.35, target_level=2.0, status="Met")
        ],
        sample_scripts=[
            PerformanceSample(
                category="High Scorer (Top Performance)",
                roll_no="R01",
                name="Alice",
                assessment_name="CIA 1",
                score=9.0,
                max_marks=10.0,
                pct=90.0,
                analysis="Mastery demonstrated",
            )
        ],
        cqi_actions=[
            CQINoteItem(
                target_code="CO2",
                term="2026-ODD",
                observed_level=1.4,
                target_level=2.0,
                diagnosis="Students struggled with recursion",
                action="Add practice problem sets",
                status="approved",
            )
        ],
    )

    zip_bytes = build_course_file_zip(bundle)
    assert len(zip_bytes) > 0

    with zipfile.ZipFile(io.BytesIO(zip_bytes), "r") as zf:
        namelist = zf.namelist()
        prefix = "CourseFile_CS101_2026-ODD"

        assert f"{prefix}/00_COURSE_FILE_INDEX_AND_AUDIT_COMPLIANCE.md" in namelist
        assert f"{prefix}/01_Syllabus_and_Course_Overview/Course_Information.md" in namelist
        assert f"{prefix}/02_Course_Outcomes_and_Bloom_Taxonomy/Course_Outcomes_Catalog.csv" in namelist
        assert f"{prefix}/03_Articulation_Matrices/CO_PO_Articulation_Matrix.csv" in namelist
        assert f"{prefix}/04_Assessments_and_Question_Papers/Assessments_Summary.csv" in namelist
        assert f"{prefix}/04_Assessments_and_Question_Papers/CIA_1_Question_Paper.txt" in namelist
        assert f"{prefix}/05_Student_Marksheets_and_Grades/Marksheet_CIA_1.csv" in namelist
        assert f"{prefix}/06_Outcome_Attainment_Report/CO_Direct_Attainment.csv" in namelist
        assert f"{prefix}/07_Sample_Scripts_and_Evaluations/Sample_Scripts_High_Medium_Low_Analysis.md" in namelist
        assert f"{prefix}/08_CQI_Action_Plan_and_Faculty_Notes/CQI_Action_Taken_Report_ATR.md" in namelist

        # Inspect index content
        index_content = zf.read(f"{prefix}/00_COURSE_FILE_INDEX_AND_AUDIT_COMPLIANCE.md").decode("utf-8")
        assert "Alpha College of Engineering" in index_content
        assert "CS101" in index_content
        assert "Programming in Python" in index_content


@pytest.mark.asyncio
async def test_course_file_api_endpoints(client, reg1, session_factory):
    tid = reg1["tenant"]
    reg_id = reg1["regulation"]

    # Seed Course, CO, PO, Assessment, Question, Student, Mark, Note
    async with session_factory() as s:
        course = Course(
            regulation_id=reg_id,
            code="CS301",
            title="Database Management Systems",
            credits=4,
            part=CoursePart.PART_III,
            semester=5,
            tenant_id=tid,
        )
        s.add(course)
        await s.flush()

        co = CO(course_id=course.id, code="CO1", statement="Relational model and SQL queries", bloom=Bloom.K3, tenant_id=tid)
        po = PO(regulation_id=reg_id, code="PO1", statement="Engineering knowledge", tenant_id=tid)
        s.add_all([co, po])
        await s.flush()

        s.add(COPOMap(co_id=co.id, po_id=po.id, weight=3, tenant_id=tid))

        ass = Assessment(course_id=course.id, kind=AssessmentKind.INTERNAL_TEST, name="Midterm 1", term="2026-ODD", tenant_id=tid)
        s.add(ass)
        await s.flush()

        q = Question(assessment_id=ass.id, co_id=co.id, number="1", max_marks=20.0, bloom=Bloom.K3, text="Design ER diagram for hospital", tenant_id=tid)
        s.add(q)
        await s.flush()

        st = Student(regulation_id=reg_id, roll_no="CS001", name="Grace Hopper", tenant_id=tid)
        s.add(st)
        await s.flush()

        s.add(Mark(question_id=q.id, student_id=st.id, marks=18.0, tenant_id=tid))
        s.add(CourseNote(course_id=course.id, term="2026-ODD", author_id=1, note_type="PEDAGOGY", content="Hands-on SQL workbench sessions conducted", tenant_id=tid))

        await s.commit()
        course_id = course.id

    await login(client, "iqac@alpha.edu")

    # 1. Test Summary / Audit readiness checklist
    summary_resp = await client.get(f"/courses/{course_id}/course-file/summary?term=2026-ODD")
    assert summary_resp.status_code == 200, summary_resp.text
    summary = summary_resp.json()
    assert summary["course_code"] == "CS301"
    assert summary["co_count"] >= 1
    assert summary["assessment_count"] >= 1
    assert summary["checklist"]["syllabus"] is True
    assert summary["checklist"]["cos"] is True
    assert summary["checklist"]["marksheets"] is True

    # 2. Test ZIP download
    zip_resp = await client.get(f"/courses/{course_id}/course-file/package.zip?term=2026-ODD")
    assert zip_resp.status_code == 200
    assert zip_resp.headers["content-type"] == "application/zip"
    assert 'attachment; filename="CourseFile_CS301_2026-ODD.zip"' in zip_resp.headers["content-disposition"]

    # Verify content is a valid ZIP
    content = zip_resp.content
    assert content.startswith(b"PK")
    with zipfile.ZipFile(io.BytesIO(content), "r") as zf:
        names = zf.namelist()
        assert any("00_COURSE_FILE_INDEX" in n for n in names)
        assert any("CO_PO_Articulation_Matrix.csv" in n for n in names)
        assert any("Marksheet_Midterm_1.csv" in n for n in names)


@pytest.mark.asyncio
async def test_course_file_cross_tenant_isolation(client, reg1, seed, session_factory):
    # Seed course in tenant 1
    async with session_factory() as s:
        course = Course(
            regulation_id=reg1["regulation"],
            code="CS999",
            title="Advanced Algorithms",
            credits=3,
            part=CoursePart.PART_III,
            semester=7,
            tenant_id=reg1["tenant"],
        )
        s.add(course)
        await s.commit()
        c_id = course.id

    # Login as tenant 2 (iqac@beta.edu)
    await login(client, seed["iqac2"])

    # Attempt to fetch summary of tenant 1 course -> 404
    summary_resp = await client.get(f"/courses/{c_id}/course-file/summary")
    assert summary_resp.status_code == 404

    # Attempt to download tenant 1 course file -> 404
    zip_resp = await client.get(f"/courses/{c_id}/course-file/package.zip")
    assert zip_resp.status_code == 404
