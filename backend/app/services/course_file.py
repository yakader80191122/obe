from collections import defaultdict
from datetime import date
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models import (
    Assessment,
    CO,
    COPOMap,
    COPSOMap,
    College,
    Course,
    CourseAssignment,
    CourseNote,
    CQIAction,
    CurriculumRevisionLog,
    Department,
    Mark,
    PO,
    Program,
    PSO,
    Question,
    Regulation,
    Student,
    User,
)
from app.reports.course_file_zip import (
    AssessmentItem,
    AssessmentQuestionItem,
    BoSItem,
    COAttainmentRow,
    COItem,
    CourseFileBundle,
    CQINoteItem,
    MatrixEntry,
    PerformanceSample,
    StudentScoreRow,
)
from app.services.attainment import compute_course_co, config_for_regulation
from app.tenancy import scoped


async def gather_course_file_data(
    session: AsyncSession, tenant_id: int, course_id: int, term: str | None = None
) -> CourseFileBundle:
    # 1. Course & Hierarchy
    course = (await session.execute(
        scoped(select(Course), Course, tenant_id).where(Course.id == course_id)
    )).scalar_one()

    reg = (await session.execute(
        scoped(select(Regulation), Regulation, tenant_id).where(Regulation.id == course.regulation_id)
    )).scalar_one()

    prog = (await session.execute(
        scoped(select(Program), Program, tenant_id).where(Program.id == reg.program_id)
    )).scalar_one()

    dept = (await session.execute(
        scoped(select(Department), Department, tenant_id).where(Department.id == prog.department_id)
    )).scalar_one()

    college = (await session.execute(
        select(College).where(College.id == tenant_id)
    )).scalar_one()

    # Faculty in-charge
    faculty_assign = (await session.execute(
        scoped(select(CourseAssignment), CourseAssignment, tenant_id).where(CourseAssignment.course_id == course.id)
    )).scalars().first()
    faculty_name = "Faculty In-Charge"
    if faculty_assign:
        f_user = (await session.execute(
            select(User).where(User.id == faculty_assign.user_id)
        )).scalar_one_or_none()
        if f_user:
            faculty_name = f_user.email.split("@")[0].replace(".", " ").title()

    # 2. COs
    cos_raw = list((await session.execute(
        scoped(select(CO), CO, tenant_id).where(CO.course_id == course.id).order_by(CO.id)
    )).scalars().all())
    cos = [COItem(code=c.code, statement=c.statement, bloom=c.bloom.value) for c in cos_raw]
    co_by_id = {c.id: c for c in cos_raw}

    # 3. POs & PSOs
    pos_raw = list((await session.execute(
        scoped(select(PO), PO, tenant_id).where(PO.regulation_id == reg.id).order_by(PO.id)
    )).scalars().all())
    po_codes = [p.code for p in pos_raw]
    po_by_id = {p.id: p for p in pos_raw}

    psos_raw = list((await session.execute(
        scoped(select(PSO), PSO, tenant_id).where(PSO.regulation_id == reg.id).order_by(PSO.id)
    )).scalars().all())
    pso_codes = [ps.code for ps in psos_raw]
    pso_by_id = {ps.id: ps for ps in psos_raw}

    # 4. Matrices
    co_ids = [c.id for c in cos_raw]
    co_po_mappings: list[MatrixEntry] = []
    co_pso_mappings: list[MatrixEntry] = []
    if co_ids:
        po_maps = (await session.execute(
            scoped(select(COPOMap), COPOMap, tenant_id).where(COPOMap.co_id.in_(co_ids))
        )).scalars().all()
        for pm in po_maps:
            if pm.co_id in co_by_id and pm.po_id in po_by_id:
                co_po_mappings.append(MatrixEntry(
                    co_code=co_by_id[pm.co_id].code,
                    outcome_code=po_by_id[pm.po_id].code,
                    weight=pm.weight,
                ))

        pso_maps = (await session.execute(
            scoped(select(COPSOMap), COPSOMap, tenant_id).where(COPSOMap.co_id.in_(co_ids))
        )).scalars().all()
        for psm in pso_maps:
            if psm.co_id in co_by_id and psm.pso_id in pso_by_id:
                co_pso_mappings.append(MatrixEntry(
                    co_code=co_by_id[psm.co_id].code,
                    outcome_code=pso_by_id[psm.pso_id].code,
                    weight=psm.weight,
                ))

    # 5. Assessments & Questions
    ass_stmt = (
        scoped(select(Assessment), Assessment, tenant_id)
        .where(Assessment.course_id == course.id)
        .order_by(Assessment.id)
    )
    if term:
        ass_stmt = ass_stmt.where(Assessment.term == term)
    assessments_raw = list((await session.execute(ass_stmt)).scalars().all())

    assessments: list[AssessmentItem] = []
    ass_ids = [a.id for a in assessments_raw]
    questions_by_ass: dict[int, list[Question]] = defaultdict(list)
    if ass_ids:
        qs = (await session.execute(
            scoped(select(Question), Question, tenant_id)
            .where(Question.assessment_id.in_(ass_ids))
            .order_by(Question.id)
        )).scalars().all()
        for q in qs:
            questions_by_ass[q.assessment_id].append(q)

    for a in assessments_raw:
        q_items = []
        for q in questions_by_ass.get(a.id, []):
            co_code = co_by_id[q.co_id].code if q.co_id in co_by_id else "CO?"
            q_items.append(AssessmentQuestionItem(
                number=q.number,
                max_marks=q.max_marks,
                bloom=q.bloom.value,
                co_code=co_code,
                text=q.text,
                section=q.section,
            ))
        assessments.append(AssessmentItem(
            id=a.id,
            name=a.name,
            kind=a.kind.value,
            term=a.term,
            duration=a.duration,
            instructions=a.instructions,
            questions=q_items,
        ))

    # 6. Student Scores and Marksheet
    marksheet_by_assessment: dict[str, list[StudentScoreRow]] = {}
    sample_scripts: list[PerformanceSample] = []

    all_q_ids = [q.id for q_list in questions_by_ass.values() for q in q_list]
    if all_q_ids:
        all_marks = list((await session.execute(
            scoped(select(Mark), Mark, tenant_id).where(Mark.question_id.in_(all_q_ids))
        )).scalars().all())

        st_ids = list({m.student_id for m in all_marks})
        students_by_id: dict[int, Student] = {}
        if st_ids:
            sts = (await session.execute(
                scoped(select(Student), Student, tenant_id).where(Student.id.in_(st_ids))
            )).scalars().all()
            students_by_id = {s.id: s for s in sts}

        marks_by_ass_st: dict[int, dict[int, dict[str, float]]] = defaultdict(lambda: defaultdict(dict))
        for m in all_marks:
            # find assessment_id for this question
            for ass_id, q_list in questions_by_ass.items():
                matching_q = next((q for q in q_list if q.id == m.question_id), None)
                if matching_q:
                    marks_by_ass_st[ass_id][m.student_id][matching_q.number] = m.marks
                    break

        for a in assessments:
            q_list = questions_by_ass.get(a.id, [])
            total_possible = sum(q.max_marks for q in q_list)
            st_scores = marks_by_ass_st.get(a.id, {})
            score_rows: list[StudentScoreRow] = []

            for st_id, q_marks in st_scores.items():
                st = students_by_id.get(st_id)
                roll = st.roll_no if st else f"ST-{st_id}"
                name = st.name if st else f"Student {st_id}"
                tot = sum(q_marks.values())
                pct = (tot / total_possible * 100.0) if total_possible > 0 else 0.0
                score_rows.append(StudentScoreRow(
                    roll_no=roll,
                    name=name,
                    marks=q_marks,
                    total=tot,
                    max_possible=total_possible,
                    pct=pct,
                ))

            score_rows.sort(key=lambda x: x.pct, reverse=True)
            marksheet_by_assessment[a.name] = score_rows

            # Compute sample performance scripts (High, Median, Low)
            if score_rows:
                high_scorer = score_rows[0]
                mid_scorer = score_rows[len(score_rows) // 2]
                low_scorer = score_rows[-1]

                sample_scripts.append(PerformanceSample(
                    category="High Scorer (Top Performance)",
                    roll_no=high_scorer.roll_no,
                    name=high_scorer.name,
                    assessment_name=a.name,
                    score=high_scorer.total,
                    max_marks=high_scorer.max_possible,
                    pct=high_scorer.pct,
                    analysis=f"Exemplary demonstration of critical concepts and algorithmic problem solving ({high_scorer.pct:.1f}%).",
                ))
                if len(score_rows) > 1 and mid_scorer.roll_no != high_scorer.roll_no:
                    sample_scripts.append(PerformanceSample(
                        category="Median Scorer (Class Benchmark)",
                        roll_no=mid_scorer.roll_no,
                        name=mid_scorer.name,
                        assessment_name=a.name,
                        score=mid_scorer.total,
                        max_marks=mid_scorer.max_possible,
                        pct=mid_scorer.pct,
                        analysis=f"Sound conceptual understanding with scope for depth in higher-order Bloom levels ({mid_scorer.pct:.1f}%).",
                    ))
                if len(score_rows) > 2 and low_scorer.roll_no not in (high_scorer.roll_no, mid_scorer.roll_no):
                    sample_scripts.append(PerformanceSample(
                        category="Low Scorer (Remedial Action Focus)",
                        roll_no=low_scorer.roll_no,
                        name=low_scorer.name,
                        assessment_name=a.name,
                        score=low_scorer.total,
                        max_marks=low_scorer.max_possible,
                        pct=low_scorer.pct,
                        analysis=f"Attainment gap detected in core foundational topics ({low_scorer.pct:.1f}%). Scheduled for peer-assisted learning.",
                    ))

    # 7. Direct CO Attainment
    cfg = await config_for_regulation(session, tenant_id, course.regulation_id)
    target_lvl = cfg.target_level if cfg else 2.0
    co_results = await compute_course_co(session, tenant_id, course, term)
    co_res_by_id = {r.co_id: r for r in co_results}

    attainment_rows: list[COAttainmentRow] = []
    for c in cos_raw:
        res = co_res_by_id.get(c.id)
        intl = res.internal_level if res else None
        extl = res.external_level if res else None
        dl = res.level if res else None
        status = "Met" if (dl is not None and dl >= target_lvl) else ("Gap" if dl is not None else "No data")
        attainment_rows.append(COAttainmentRow(
            co_code=c.code,
            statement=c.statement,
            internal_level=intl,
            external_level=extl,
            direct_level=dl,
            target_level=target_lvl,
            status=status,
        ))

    # 8. CQI Actions for this course
    cqi_stmt = (
        scoped(select(CQIAction), CQIAction, tenant_id)
        .where(CQIAction.course_id == course.id)
    )
    if term:
        cqi_stmt = cqi_stmt.where(CQIAction.term == term)
    cqi_actions_raw = list((await session.execute(cqi_stmt)).scalars().all())
    cqi_actions = [
        CQINoteItem(
            target_code=a.target_code,
            term=a.term,
            observed_level=a.observed_level,
            target_level=a.target_level,
            diagnosis=a.diagnosis,
            action=a.action,
            status=a.status.value,
        ) for a in cqi_actions_raw
    ]

    # 9. Faculty Notes
    fn_stmt = scoped(select(CourseNote), CourseNote, tenant_id).where(CourseNote.course_id == course.id)
    if term:
        fn_stmt = fn_stmt.where(CourseNote.term == term)
    c_notes = (await session.execute(fn_stmt)).scalars().all()
    faculty_notes = [{"term": n.term, "note_type": n.note_type, "content": n.content} for n in c_notes]

    # 10. BoS Curriculum Revisions
    bos_stmt = (
        scoped(select(CurriculumRevisionLog), CurriculumRevisionLog, tenant_id)
        .where(CurriculumRevisionLog.course_id == course.id)
    )
    if term:
        bos_stmt = bos_stmt.where(CurriculumRevisionLog.effective_term == term)
    bos_raw = list((await session.execute(bos_stmt)).scalars().all())
    bos_revisions = [
        BoSItem(
            meeting_no=b.meeting_no,
            meeting_date=b.meeting_date,
            agenda_item=b.agenda_item,
            revision_type=b.revision_type,
            recommendation=b.recommendation,
            action_taken=b.action_taken,
            effective_term=b.effective_term,
            status=b.status,
        ) for b in bos_raw
    ]

    effective_cycle = term or (assessments[0].term if assessments else "2026-ODD")

    return CourseFileBundle(
        college_name=college.name,
        department_name=dept.name,
        program_name=prog.name,
        regulation_code=reg.code,
        regulation_year=reg.year,
        course_code=course.code,
        course_title=course.title,
        credits=course.credits,
        semester=course.semester,
        part=course.part.value,
        term=effective_cycle,
        academic_year="2026-2027",
        faculty_name=faculty_name,
        generated_on=date.today().isoformat(),
        cos=cos,
        co_po_mappings=co_po_mappings,
        co_pso_mappings=co_pso_mappings,
        po_codes=po_codes,
        pso_codes=pso_codes,
        assessments=assessments,
        marksheet_by_assessment=marksheet_by_assessment,
        attainment_rows=attainment_rows,
        sample_scripts=sample_scripts,
        cqi_actions=cqi_actions,
        faculty_notes=faculty_notes,
        bos_revisions=bos_revisions,
    )


async def get_course_file_summary(
    session: AsyncSession, tenant_id: int, course_id: int, term: str | None = None
) -> dict:
    course = (await session.execute(
        scoped(select(Course), Course, tenant_id).where(Course.id == course_id)
    )).scalar_one()

    co_count = len((await session.execute(
        scoped(select(CO), CO, tenant_id).where(CO.course_id == course.id)
    )).scalars().all())

    po_maps_count = len((await session.execute(
        scoped(select(COPOMap), COPOMap, tenant_id)
        .join(CO, CO.id == COPOMap.co_id)
        .where(CO.course_id == course.id)
    )).scalars().all())

    ass_stmt = (
        scoped(select(Assessment), Assessment, tenant_id)
        .where(Assessment.course_id == course.id)
    )
    if term:
        ass_stmt = ass_stmt.where(Assessment.term == term)
    ass_list = list((await session.execute(ass_stmt)).scalars().all())
    ass_count = len(ass_list)

    ass_ids = [a.id for a in ass_list]
    marks_count = 0
    if ass_ids:
        q_ids = (await session.execute(
            scoped(select(Question.id), Question, tenant_id).where(Question.assessment_id.in_(ass_ids))
        )).scalars().all()
        if q_ids:
            marks_count = len((await session.execute(
                scoped(select(Mark.id), Mark, tenant_id).where(Mark.question_id.in_(q_ids))
            )).scalars().all())

    cqi_count = len((await session.execute(
        scoped(select(CQIAction), CQIAction, tenant_id).where(CQIAction.course_id == course.id)
    )).scalars().all())

    bos_count = len((await session.execute(
        scoped(select(CurriculumRevisionLog), CurriculumRevisionLog, tenant_id)
        .where(CurriculumRevisionLog.course_id == course.id)
    )).scalars().all())

    notes_count = len((await session.execute(
        scoped(select(CourseNote), CourseNote, tenant_id).where(CourseNote.course_id == course.id)
    )).scalars().all())

    checklist = {
        "syllabus": True,
        "cos": co_count > 0,
        "matrices": po_maps_count > 0,
        "assessments": ass_count > 0,
        "marksheets": marks_count > 0,
        "attainment": marks_count > 0 and co_count > 0,
        "sample_scripts": marks_count > 0,
        "cqi_and_notes": (cqi_count > 0 or notes_count > 0 or bos_count > 0),
    }

    is_audit_ready = all([
        checklist["syllabus"],
        checklist["cos"],
        checklist["matrices"],
        checklist["assessments"],
        checklist["marksheets"],
    ])

    return {
        "course_id": course.id,
        "course_code": course.code,
        "course_title": course.title,
        "credits": course.credits,
        "semester": course.semester,
        "co_count": co_count,
        "po_maps_count": po_maps_count,
        "assessment_count": ass_count,
        "marks_count": marks_count,
        "cqi_count": cqi_count,
        "bos_count": bos_count,
        "notes_count": notes_count,
        "checklist": checklist,
        "is_audit_ready": is_audit_ready,
    }
