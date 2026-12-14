"""Idempotent comprehensive seeder across ALL tenants (ALPHA & SIT) and ALL modules.

Populates:
- Tenant roles & RBAC permissions (`lms.view`, `examinations.view`)
- Starter academic hierarchy for SIT (`tenant_id=2`) if empty (depts, programs, regulations,
  PEOs/POs/PSOs, courses, COs, students, enrollments, staff users, attendance, timetable)
- OBE Assessments, Questions, Marks, Rubrics, CQI Actions, Course Notes
- LMS & Lesson Plans (LectureDeliveryLog + CourseMaterial across all courses)
- Examinations & Seating (ExamHall, ExamSession, GeneratedExamPaper, SeatingAllocation)
- Hostel & Gatepasses (HostelBuilding, HostelRoom, HostelAllocation, HostelGatepass)
- Transport Fleet & Bus Routes (TransportVehicle, TransportRoute, TransportStop, TransportAllocation)
- Library & Catalog (LibraryPolicy, LibraryTitle, LibraryBookCopy, LibraryCirculation, LibraryReservation)
- Fees & Finance (FeeStructure, FeeItem, StudentFeeLedger, FeePayment: PAID / PARTIAL / UNPAID)
- Placements & Career Progression, Welfare & Mentoring/Grievances, Research & Scholars,
  HR & Monthly Payroll, Administration/Assets/Vendors/PRs/DMS/MoUs, and Alumni Events/Contributions.

Safe to re-run repeatedly: existing rows and user modifications are preserved.
"""
from __future__ import annotations

import asyncio
from datetime import date, datetime, timedelta, timezone
import sys
from pathlib import Path

# Ensure `backend/` is on sys.path when invoked directly or via `-m scripts.seed_all_modules`
ROOT_DIR = Path(__file__).resolve().parent.parent
if str(ROOT_DIR) not in sys.path:
    sys.path.insert(0, str(ROOT_DIR))

from fastapi import HTTPException
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.db import SessionFactory
from app.enums import (
    AssessmentKind,
    Bloom,
    CQIStatus,
    CQITargetKind,
    CoursePart,
    Role,
)
from app.models import (
    Assessment,
    AttendanceRecord,
    AttendanceSession,
    CO,
    COPOMap,
    COPSOMap,
    CQIAction,
    College,
    Course,
    CourseAssignment,
    CourseNote,
    Department,
    Enrollment,
    Mark,
    PEO,
    PEOMissionMap,
    PO,
    POPEOMap,
    PSO,
    Program,
    Question,
    Regulation,
    Rubric,
    RubricCriterion,
    Student,
    User,
)
from app.models.administration import (
    AssetItem,
    AssetMaintenanceLog,
    InstitutionDocument,
    MemorandumOfUnderstanding,
    PurchaseRequisition,
    Vendor,
)
from app.models.alumni import (
    AlumniContribution,
    AlumniEvent,
    AlumniProfile,
)
from app.models.campus_services import (
    HostelAllocation,
    HostelBuilding,
    HostelGatepass,
    HostelRoom,
    TransportAllocation,
    TransportRoute,
    TransportStop,
    TransportVehicle,
)
from app.models.examinations import ExamHall, ExamSession, GeneratedExamPaper, SeatingAllocation
from app.models.finance import FeePayment, FeeStructure
from app.models.hr import (
    EmployeeProfile,
    EmployeeSalaryStructure,
    LeaveApplication,
    LeaveType,
    PayrollRun,
    SalaryComponent,
)
from app.models.institution import TenantRole, UserRoleAssignment
from app.models.library import (
    LibraryBookCopy,
    LibraryCirculation,
    LibraryReservation,
    LibraryTitle,
)
from app.models.lms import CourseMaterial, LectureDeliveryLog, MaterialType, PedagogyType
from app.models.placements import (
    Company,
    DriveType,
    OfferStatus,
    OfferType,
    PlacementDrive,
    ProgressionType,
    StudentPlacementOffer,
    StudentProgression,
)
from app.models.research import (
    FundedProject,
    ResearchPatent,
    ResearchPublication,
    ResearchScholar,
)
from app.models.timetable import (
    AcademicSection,
    CampusRoom,
    TimetableEntry,
    TimetablePeriodTemplate,
)
from app.models.welfare import (
    GrievanceCategory,
    GrievanceComment,
    GrievanceTicket,
    MentorAssignment,
    MentoringSession,
)
from app.security import hash_password
from app.services.alumni import rsvp_alumni_event
from app.services.campus_services import (
    allocate_hostel_bed,
    allocate_transport_seat,
    request_hostel_gatepass,
    review_hostel_gatepass,
)
from app.services.exam_seating import generate_anti_cheating_seating
from app.services.finance import (
    get_or_create_student_ledger,
    record_fee_payment,
    upsert_fee_structure,
)
from app.services.hr import (
    apply_for_leave,
    compute_salary_breakdown,
    ensure_hr_defaults,
    review_leave_application,
    run_monthly_payroll,
    sync_staff_users_to_hr,
)
from app.services.institution import get_or_create_institution_config, seed_recommended_roles
from app.services.library import (
    get_or_create_library_policy,
    issue_book_copy,
    return_book_copy,
)
from app.services.question_paper_generator import generate_balanced_question_paper
from app.services.research import add_scholar_milestone_and_advance
from app.services.timetable import seed_default_bell_schedule
from app.services.welfare import (
    bulk_pair_mentees,
    ensure_welfare_defaults,
    submit_grievance_ticket,
)


async def refresh_portal_permissions(session: AsyncSession, tenant_id: int) -> None:
    """Ensure existing TenantRole presets include `lms.view` and `examinations.view`."""
    roles = (
        await session.execute(select(TenantRole).where(TenantRole.tenant_id == tenant_id))
    ).scalars().all()
    changed = False
    for r in roles:
        perms = list(r.permissions or [])
        additions: list[str] = []
        if r.code in ("STUDENT_PORTAL", "PARENT_PORTAL"):
            additions = ["lms.view", "examinations.view"]
        elif r.code == "RESEARCH_COORDINATOR":
            additions = ["lms.view", "examinations.view"]
        for p in additions:
            if p not in perms and "*" not in perms:
                perms.append(p)
                r.permissions = perms
                changed = True
    if changed:
        await session.commit()


async def ensure_college_academics(session: AsyncSession, college: College) -> dict:
    """Ensure the college has staff, departments, courses, COs, students, enrollments, attendance & timetable."""
    tid = college.id
    prefix = college.code.upper()
    slug = college.code.lower()

    if not college.vision:
        college.vision = (
            f"To be a premier autonomous center at {college.name} fostering globally competent "
            "engineers through outcome-driven education and ethical research."
        )
    if not college.mission:
        college.mission = (
            "Deliver industry-aligned curricula with experiential learning, continuous quality "
            "improvement (CQI), and holistic student mentorship."
        )
    await get_or_create_institution_config(session, tid)

    # 1. Departments
    depts = (
        await session.execute(select(Department).where(Department.tenant_id == tid).order_by(Department.id))
    ).scalars().all()
    if not depts:
        cse = Department(
            tenant_id=tid,
            code="CSE",
            name="Computer Science & Engineering",
            vision="Advance computing innovation, software systems, and AI research.",
            mission="Impart algorithmic foundations and engineering rigor.",
        )
        ece = Department(
            tenant_id=tid,
            code="ECE",
            name="Electronics & Communication Engineering",
            vision="Lead embedded systems, VLSI, and signal processing education.",
            mission="Bridge hardware design and modern communication technologies.",
        )
        session.add_all([cse, ece])
        await session.flush()
        depts = [cse, ece]

    # 2. Recommended Tenant Roles & Staff/Student Users
    cfg = await get_or_create_institution_config(session, tid)
    await seed_recommended_roles(session, tid, cfg.institution_type)
    student_role = (
        await session.execute(select(TenantRole).where(TenantRole.tenant_id == tid, TenantRole.code == "STUDENT_PORTAL"))
    ).scalar_one_or_none()

    pw_hash = hash_password("pw")
    user_specs = [
        (f"hod@{slug}.edu", Role.HOD, f"Dr. Meenakshi S. ({prefix})", depts[0].id, "Professor & HOD", True, True, 16.0),
        (f"mc@{slug}.edu", Role.MODULE_COORDINATOR, f"Prof. Karthik N. ({prefix})", depts[0].id, "Associate Professor", False, True, 11.0),
        (f"bos@{slug}.edu", Role.BOS, f"Dr. Rajeshwari I. ({prefix})", depts[1 % len(depts)].id, "Professor & BoS Chair", True, True, 18.0),
        (f"faculty@{slug}.edu", Role.FACULTY, f"Dr. Senthil Kumar ({prefix})", depts[0].id, "Associate Professor", True, True, 10.0),
        (f"ct@{slug}.edu", Role.FACULTY, f"Ms. Divya Bharathi ({prefix})", depts[0].id, "Assistant Professor", False, True, 6.0),
        (f"student@{slug}.edu", Role.FACULTY, f"Arjun Venkat ({prefix})", depts[0].id, None, False, False, None),
    ]
    users_by_email: dict[str, User] = {
        u.email: u
        for u in (await session.execute(select(User).where(User.college_id == tid))).scalars().all()
    }
    for idx, (email, role, fname, dept_id, desig, phd, net_q, exp) in enumerate(user_specs, start=1):
        is_stu = email.startswith("student@")
        if email not in users_by_email:
            u = User(
                email=email,
                password_hash=pw_hash,
                role=role,
                college_id=tid,
                is_active=True,
                full_name=fname,
                department_id=dept_id,
                designation=desig,
                employee_code=None if is_stu else f"{prefix}-STF-{idx:03d}",
                highest_qualification="Ph.D." if phd else ("M.E." if not is_stu else None),
                phd_awarded=phd,
                net_set_qualified=net_q,
                experience_years=exp,
                date_of_joining=date(2020, 7, 1) if not is_stu else None,
            )
            session.add(u)
            await session.flush()
            users_by_email[email] = u

    # 3. Programs & Regulations
    progs = (
        await session.execute(select(Program).where(Program.tenant_id == tid).order_by(Program.id))
    ).scalars().all()
    if not progs:
        p1 = Program(
            tenant_id=tid,
            department_id=depts[0].id,
            name="B.E. Computer Science & Engineering",
            level="UG",
            degree="B.E.",
            duration_years=4,
            vision="Produce industry-ready software architects and AI engineers.",
            mission="Rigorous outcome-based curriculum and industry internships.",
        )
        p2 = Program(
            tenant_id=tid,
            department_id=depts[1 % len(depts)].id,
            name="B.E. Electronics & Communication Engineering",
            level="UG",
            degree="B.E.",
            duration_years=4,
            vision="Excel in embedded IoT and communication systems.",
            mission="Blend VLSI simulation laboratories with real-world capstone projects.",
        )
        session.add_all([p1, p2])
        await session.flush()
        progs = [p1, p2]

    regs = (
        await session.execute(select(Regulation).where(Regulation.tenant_id == tid).order_by(Regulation.id))
    ).scalars().all()
    if not regs:
        for p in progs:
            r = Regulation(tenant_id=tid, program_id=p.id, code=f"{prefix}-R2026-{p.id}", year=2026)
            session.add(r)
            await session.flush()
            regs.append(r)

    reg_primary = regs[0]

    # 4. PEOs, POs, PSOs (for primary regulation if absent)
    pos = (
        await session.execute(select(PO).where(PO.tenant_id == tid, PO.regulation_id == reg_primary.id).order_by(PO.id))
    ).scalars().all()
    if not pos:
        po_defs = [
            ("PO1", "Engineering Knowledge: Apply mathematics, science, and engineering fundamentals."),
            ("PO2", "Problem Analysis: Identify, formulate, and analyze complex engineering problems."),
            ("PO3", "Design & Development: Design solutions meeting public health, safety, and environmental needs."),
            ("PO4", "Conduct Investigations: Use research-based knowledge and experiments to draw valid conclusions."),
            ("PO5", "Modern Tool Usage: Create, select, and apply appropriate modern IT/engineering tools."),
            ("PO6", "The Engineer and Society: Apply reasoning informed by contextual societal and legal responsibilities."),
        ]
        for code, stmt_txt in po_defs:
            po = PO(tenant_id=tid, regulation_id=reg_primary.id, code=code, statement=stmt_txt)
            session.add(po)
            await session.flush()
            pos.append(po)

    peos = (
        await session.execute(select(PEO).where(PEO.tenant_id == tid, PEO.regulation_id == reg_primary.id))
    ).scalars().all()
    if not peos:
        for idx, txt in enumerate([
            "PEO1: Graduates build resilient computing and engineering systems across global enterprises.",
            "PEO2: Graduates pursue lifelong learning, R&D patents, and postgraduate specialization.",
            "PEO3: Graduates uphold professional ethics, teamwork, and societal leadership.",
        ], start=1):
            peo = PEO(tenant_id=tid, regulation_id=reg_primary.id, code=f"PEO{idx}", statement=txt)
            session.add(peo)
            await session.flush()
            peos.append(peo)
            session.add(PEOMissionMap(tenant_id=tid, regulation_id=reg_primary.id, peo_id=peo.id, mission_code="M1", weight=3))
        for p_idx, po in enumerate(pos):
            session.add(POPEOMap(tenant_id=tid, po_id=po.id, peo_id=peos[p_idx % len(peos)].id))

    psos = (
        await session.execute(select(PSO).where(PSO.tenant_id == tid, PSO.regulation_id == reg_primary.id))
    ).scalars().all()
    if not psos:
        for idx, txt in enumerate([
            "PSO1: Architect scalable cloud-native applications, distributed databases, and secure APIs.",
            "PSO2: Apply AI, data analytics, and embedded automation to solve regional industry challenges.",
        ], start=1):
            pso = PSO(tenant_id=tid, regulation_id=reg_primary.id, code=f"PSO{idx}", statement=txt)
            session.add(pso)
            await session.flush()
            psos.append(pso)

    # 5. Courses & COs
    courses = (
        await session.execute(select(Course).where(Course.tenant_id == tid).order_by(Course.id))
    ).scalars().all()
    if not courses:
        course_specs = [
            (regs[0].id, f"{prefix}301", "Data Structures & Algorithms", 4, CoursePart.PART_III, 3),
            (regs[0].id, f"{prefix}302", "Database Management Systems", 4, CoursePart.PART_III, 3),
            (regs[-1].id, f"{prefix}401", "Machine Learning & Applied AI", 3, CoursePart.PART_IV, 5),
            (regs[-1].id, f"{prefix}402", "Embedded IoT Systems Design", 3, CoursePart.PART_III, 5),
        ]
        for reg_id, ccode, title, cr, part, sem in course_specs:
            c = Course(
                tenant_id=tid,
                regulation_id=reg_id,
                code=ccode,
                title=title,
                credits=cr,
                part=part,
                semester=sem,
                syllabus=f"Unit 1: Foundations of {title}; Unit 2: Core Architectures; Unit 3: Design Patterns; Unit 4: Optimization & Case Studies.",
            )
            session.add(c)
            await session.flush()
            courses.append(c)

            co_defs = [
                ("CO1", f"Understand fundamental principles and abstractions in {title}.", Bloom.K2),
                ("CO2", f"Apply problem-solving techniques to implement {title} workflows.", Bloom.K3),
                ("CO3", f"Analyze algorithmic trade-offs and system bottlenecks in {title}.", Bloom.K4),
                ("CO4", f"Design and evaluate production-grade solutions using {title}.", Bloom.K5),
            ]
            for co_idx, (co_code, co_stmt, bl) in enumerate(co_defs):
                co = CO(tenant_id=tid, course_id=c.id, code=co_code, statement=co_stmt, bloom=bl)
                session.add(co)
                await session.flush()
                if pos:
                    session.add(COPOMap(tenant_id=tid, co_id=co.id, po_id=pos[co_idx % len(pos)].id, weight=3))
                    session.add(COPOMap(tenant_id=tid, co_id=co.id, po_id=pos[(co_idx + 1) % len(pos)].id, weight=2))
                if psos:
                    session.add(COPSOMap(tenant_id=tid, co_id=co.id, pso_id=psos[co_idx % len(psos)].id, weight=3))

    # 6. Students & Enrollments
    students = (
        await session.execute(select(Student).where(Student.tenant_id == tid).order_by(Student.id))
    ).scalars().all()
    if not students:
        sample_names = [
            "Arjun Venkat", "Priya Darshini", "Karthik Subramanian", "Sneha Ramesh",
            "Rohan Krishnan", "Ananya Natarajan", "Vikram Aditya", "Meera Nair",
            "Siddharth Menon", "Divya Shree", "Aditya Prakash", "Kavya Sridhar",
        ]
        for idx, sname in enumerate(sample_names, start=1):
            r_no = f"26{prefix[:2]}{idx:03d}"
            s_email = f"student@{slug}.edu" if idx == 1 else f"{r_no.lower()}@{slug}.edu"
            st = Student(
                tenant_id=tid,
                regulation_id=regs[0].id if idx <= 6 else regs[-1].id,
                roll_no=r_no,
                name=sname,
                email=s_email,
                phone=f"+91 98402 {10000 + idx}",
            )
            session.add(st)
            await session.flush()
            students.append(st)

    # Link student portal user email & UserRoleAssignment to a Student record
    stu_user = users_by_email.get(f"student@{slug}.edu")
    if stu_user and students:
        matched_stu = next((s for s in students if s.email and s.email.lower() == stu_user.email.lower()), None)
        if matched_stu is None:
            matched_stu = students[0]
            if matched_stu.email is None:
                matched_stu.email = stu_user.email
        if student_role is not None:
            ura = (
                await session.execute(
                    select(UserRoleAssignment).where(
                        UserRoleAssignment.tenant_id == tid, UserRoleAssignment.user_id == stu_user.id
                    )
                )
            ).scalar_one_or_none()
            if ura is None:
                session.add(
                    UserRoleAssignment(
                        tenant_id=tid,
                        user_id=stu_user.id,
                        tenant_role_id=student_role.id,
                        linked_student_id=matched_stu.id,
                    )
                )

    # Ensure every student has >= 2 enrollments in "2026-Odd"
    existing_enr = set(
        (
            await session.execute(
                select(Enrollment.student_id, Enrollment.course_id).where(Enrollment.tenant_id == tid)
            )
        ).all()
    )
    for idx, st in enumerate(students):
        for c in courses[:2]:
            if (st.id, c.id) not in existing_enr:
                session.add(Enrollment(tenant_id=tid, student_id=st.id, course_id=c.id, term="2026-Odd"))
                existing_enr.add((st.id, c.id))
        if len(courses) >= 4 and idx % 2 == 1:
            for c in courses[2:4]:
                if (st.id, c.id) not in existing_enr:
                    session.add(Enrollment(tenant_id=tid, student_id=st.id, course_id=c.id, term="2026-Odd"))
                    existing_enr.add((st.id, c.id))

    # 7. Staff Course Assignments
    faculty_user = (
        next((u for u in users_by_email.values() if u.role == Role.FACULTY), None)
        or next((u for u in users_by_email.values() if u.role == Role.HOD), None)
        or next(iter(users_by_email.values()), None)
    )
    if faculty_user and courses:
        existing_ca = set(
            (
                await session.execute(
                    select(CourseAssignment.user_id, CourseAssignment.course_id).where(
                        CourseAssignment.tenant_id == tid
                    )
                )
            ).all()
        )
        for c in courses:
            if (faculty_user.id, c.id) not in existing_ca:
                session.add(CourseAssignment(tenant_id=tid, user_id=faculty_user.id, course_id=c.id))

    # 8. Timetable & Attendance (if absent for this college)
    await seed_default_bell_schedule(session, tid)
    tt_count = (
        await session.execute(select(func.count(TimetableEntry.id)).where(TimetableEntry.tenant_id == tid))
    ).scalar_one()
    if tt_count == 0 and courses:
        periods = (
            await session.execute(
                select(TimetablePeriodTemplate)
                .where(TimetablePeriodTemplate.tenant_id == tid, TimetablePeriodTemplate.is_break.is_(False))
                .order_by(TimetablePeriodTemplate.period_number)
            )
        ).scalars().all()
        room = (
            await session.execute(select(CampusRoom).where(CampusRoom.tenant_id == tid))
        ).scalars().first()
        if room is None:
            room = CampusRoom(tenant_id=tid, code="LH-101", name="Lecture Hall 101", building="Main Block", capacity=60, room_type="LECTURE")
            session.add(room)
            await session.flush()
        sec = (
            await session.execute(select(AcademicSection).where(AcademicSection.tenant_id == tid))
        ).scalars().first()
        if sec is None:
            sec = AcademicSection(
                tenant_id=tid,
                regulation_id=reg_primary.id,
                term="2026-Odd",
                semester=3,
                code=f"{prefix}-CSE-A",
                name="Section A (CSE Sem 3)",
                homeroom_id=room.id,
                coordinator_user_id=faculty_user.id if faculty_user else None,
            )
            session.add(sec)
            await session.flush()
        if periods and faculty_user:
            days = ["MON", "TUE", "WED", "THU", "FRI"]
            for idx, day_code in enumerate(days):
                c = courses[idx % len(courses)]
                p = periods[idx % len(periods)]
                session.add(
                    TimetableEntry(
                        tenant_id=tid,
                        term="2026-Odd",
                        section_id=sec.id,
                        course_id=c.id,
                        faculty_id=faculty_user.id,
                        room_id=room.id,
                        day_of_week=day_code,
                        period_number=p.period_number,
                        slot_type="LECTURE",
                    )
                )

    att_count = (
        await session.execute(select(func.count(AttendanceSession.id)).where(AttendanceSession.tenant_id == tid))
    ).scalar_one()
    if att_count == 0 and courses and students and faculty_user:
        for d_off in range(3):
            att_s = AttendanceSession(
                tenant_id=tid,
                course_id=courses[0].id,
                faculty_id=faculty_user.id,
                date=date.today() - timedelta(days=d_off + 1),
                slot="Hour 1 (09:00 - 10:00)",
                term="2026-Odd",
                topic=f"Lecture Module {d_off + 1}",
            )
            session.add(att_s)
            await session.flush()
            for s_idx, stu in enumerate(students[:6]):
                session.add(
                    AttendanceRecord(
                        tenant_id=tid,
                        session_id=att_s.id,
                        student_id=stu.id,
                        status="ABSENT" if (d_off == 1 and s_idx == 2) else "PRESENT",
                    )
                )

    await session.commit()
    return {
        "depts": depts,
        "progs": progs,
        "regs": regs,
        "courses": courses,
        "students": students,
        "users": list(users_by_email.values()),
        "faculty_user": faculty_user,
    }


async def seed_obe_rubrics_assessments_cqi(session: AsyncSession, college: College, ctx: dict) -> None:
    tid = college.id
    courses: list[Course] = ctx["courses"]
    students: list[Student] = ctx["students"]
    faculty_user: User | None = ctx["faculty_user"]
    if not courses:
        return

    first_co = (
        await session.execute(select(CO).where(CO.tenant_id == tid, CO.course_id == courses[0].id).order_by(CO.id))
    ).scalars().first()

    # Rubrics
    if first_co:
        rub = (
            await session.execute(select(Rubric).where(Rubric.tenant_id == tid, Rubric.name == "Engineering Lab & Viva Rubric"))
        ).scalar_one_or_none()
        if rub is None:
            rub = Rubric(
                tenant_id=tid,
                name="Engineering Lab & Viva Rubric",
                description="Standardized criterion rubric for laboratory experiments and project reviews.",
                component_type="LAB",
            )
            session.add(rub)
            await session.flush()
            for cname, max_m, bl in [
                ("Problem Formulation & Algorithm", 10.0, Bloom.K3),
                ("Implementation & Test Coverage", 10.0, Bloom.K4),
                ("Technical Documentation & Viva", 5.0, Bloom.K2),
            ]:
                session.add(
                    RubricCriterion(
                        tenant_id=tid,
                        rubric_id=rub.id,
                        co_id=first_co.id,
                        name=cname,
                        description=f"Evaluates {cname.lower()}",
                        max_marks=max_m,
                        bloom=bl,
                        performance_levels=[
                            {"label": "Exemplary", "score": max_m},
                            {"label": "Proficient", "score": round(max_m * 0.75, 1)},
                            {"label": "Developing", "score": round(max_m * 0.5, 1)},
                        ],
                    )
                )

    # Assessments + Questions + Marks
    for c in courses[:2]:
        cos = (await session.execute(select(CO).where(CO.tenant_id == tid, CO.course_id == c.id).order_by(CO.id))).scalars().all()
        if not cos:
            continue
        asm = (
            await session.execute(select(Assessment).where(Assessment.tenant_id == tid, Assessment.course_id == c.id, Assessment.name == "CAT-1"))
        ).scalar_one_or_none()
        if asm is None:
            asm = Assessment(
                tenant_id=tid,
                course_id=c.id,
                kind=AssessmentKind.INTERNAL_TEST,
                name="CAT-1",
                term="2026-Odd",
                duration="90 Minutes",
                instructions="Answer all Part A and Part B questions. CO mapping indicated per question.",
            )
            session.add(asm)
            await session.flush()

        q_count = (await session.execute(select(func.count(Question.id)).where(Question.assessment_id == asm.id))).scalar_one()
        if q_count == 0:
            q1 = Question(tenant_id=tid, assessment_id=asm.id, co_id=cos[0].id, number="Q1", max_marks=10.0, bloom=Bloom.K2, text="Explain core architectural concepts.", section="Part A", unit=1)
            q2 = Question(tenant_id=tid, assessment_id=asm.id, co_id=cos[1 % len(cos)].id, number="Q2", max_marks=20.0, bloom=Bloom.K4, text="Analyze complexity and design optimal workflow.", section="Part B", unit=2)
            session.add_all([q1, q2])
            await session.flush()
            for idx, st in enumerate(students[:6]):
                session.add(Mark(tenant_id=tid, question_id=q1.id, student_id=st.id, marks=8.5 if idx % 3 != 2 else 4.5))
                session.add(Mark(tenant_id=tid, question_id=q2.id, student_id=st.id, marks=17.0 if idx % 3 != 2 else 9.0))

        # CQI Action
        cqi_exists = (
            await session.execute(select(CQIAction).where(CQIAction.tenant_id == tid, CQIAction.course_id == c.id))
        ).scalars().first()
        if cqi_exists is None and ctx["regs"]:
            session.add(
                CQIAction(
                    tenant_id=tid,
                    regulation_id=c.regulation_id,
                    term="2026-Odd",
                    target_kind=CQITargetKind.CO,
                    target_id=cos[0].id,
                    target_code=cos[0].code,
                    course_id=c.id,
                    observed_level=58.5,
                    target_level=70.0,
                    diagnosis=f"{cos[0].code} attainment at 58.5% in {c.code} due to multi-step analytical proofs.",
                    action="Scheduled 2 extra tutorial sessions and guided coding labs prior to CAT-2.",
                    status=CQIStatus.APPROVED if courses.index(c) == 0 else CQIStatus.DRAFT,
                )
            )

        if faculty_user:
            note_exists = (
                await session.execute(select(CourseNote).where(CourseNote.tenant_id == tid, CourseNote.course_id == c.id))
            ).scalars().first()
            if note_exists is None:
                session.add(
                    CourseNote(
                        tenant_id=tid,
                        course_id=c.id,
                        term="2026-Odd",
                        author_id=faculty_user.id,
                        note_type="COURSE_FILE_REVIEW",
                        content=f"Completed Unit 1-3 pedagogy alignment & question bank audit for {c.code}.",
                    )
                )

    await session.commit()


async def seed_lms_data(session: AsyncSession, college: College, ctx: dict) -> None:
    tid = college.id
    courses: list[Course] = ctx["courses"]
    faculty_user: User | None = ctx["faculty_user"]
    if not courses or not faculty_user:
        return

    pedagogies = [
        PedagogyType.CHALK_AND_TALK,
        PedagogyType.PPT_PRESENTATION,
        PedagogyType.FLIPPED_CLASSROOM,
        PedagogyType.LAB_DEMONSTRATION,
        PedagogyType.CASE_STUDY,
    ]
    unit_topics = [
        (1, "Course Overview, Fundamentals & Core Abstractions", 90),
        (2, "Algorithmic Formulation & Structured Design", 60),
        (3, "System Implementation, Labs & Case Analysis", 120),
        (4, "Performance Optimization & Enterprise Deployment", 60),
    ]

    for c in courses:
        cos = (await session.execute(select(CO).where(CO.tenant_id == tid, CO.course_id == c.id).order_by(CO.id))).scalars().all()
        existing_topics = set(
            (
                await session.execute(
                    select(LectureDeliveryLog.unit, LectureDeliveryLog.topic).where(
                        LectureDeliveryLog.tenant_id == tid, LectureDeliveryLog.course_id == c.id
                    )
                )
            ).all()
        )
        for u_idx, (unit_no, topic_tpl, dur_mins) in enumerate(unit_topics):
            topic = f"{c.code}: {topic_tpl}"
            if (unit_no, topic) in existing_topics:
                continue
            co = cos[u_idx % len(cos)] if cos else None
            session.add(
                LectureDeliveryLog(
                    tenant_id=tid,
                    course_id=c.id,
                    co_id=co.id if co else None,
                    faculty_id=faculty_user.id,
                    term="2026-Odd",
                    lecture_no=u_idx + 1,
                    delivery_date=date.today() - timedelta(days=(4 - unit_no) * 5),
                    unit=unit_no,
                    topic=topic,
                    pedagogy=pedagogies[u_idx % len(pedagogies)],
                    duration_minutes=dur_mins,
                    remarks="Delivered with interactive whiteboard examples and formative quiz.",
                )
            )

        existing_mats = set(
            (
                await session.execute(
                    select(CourseMaterial.title).where(CourseMaterial.tenant_id == tid, CourseMaterial.course_id == c.id)
                )
            ).scalars().all()
        )
        mat_specs = [
            (1, f"{c.code} Unit 1-2 Comprehensive Lecture Notes", MaterialType.LECTURE_NOTES, f"https://resources.campuspulse360.com/{college.code.lower()}/{c.code.lower()}-notes.pdf"),
            (2, f"{c.code} Interactive Architecture & Lab Slides", MaterialType.PRESENTATION_SLIDES, f"https://resources.campuspulse360.com/{college.code.lower()}/{c.code.lower()}-slides.pdf"),
            (3, f"{c.code} Walkthrough Video & Practice Assignment", MaterialType.ASSIGNMENT_BRIEF, f"https://resources.campuspulse360.com/{college.code.lower()}/{c.code.lower()}-lab-sheet.pdf"),
        ]
        for u_no, title, mtype, url in mat_specs:
            if title in existing_mats:
                continue
            co = cos[(u_no - 1) % len(cos)] if cos else None
            session.add(
                CourseMaterial(
                    tenant_id=tid,
                    course_id=c.id,
                    co_id=co.id if co else None,
                    unit=u_no,
                    title=title,
                    material_type=mtype,
                    file_url=url,
                    description=f"Verified faculty study pack aligned with {co.code if co else 'Course'} outcomes.",
                    uploaded_by=faculty_user.id,
                )
            )

    await session.commit()


async def seed_examinations_data(session: AsyncSession, college: College, ctx: dict) -> None:
    tid = college.id
    courses: list[Course] = ctx["courses"]

    # Halls
    hall_specs = [
        ("LH-101", "Main Academic Block - Hall 101", 5, 6, 2),
        ("LH-102", "Main Academic Block - Hall 102", 5, 6, 2),
        ("AUD-01", "Dr. APJ Abdul Kalam Exam Hall", 6, 6, 2),
    ]
    halls: list[ExamHall] = (
        await session.execute(select(ExamHall).where(ExamHall.tenant_id == tid).order_by(ExamHall.id))
    ).scalars().all()
    hall_codes = {h.hall_code for h in halls}
    for code, name, rows, cols, spb in hall_specs:
        if code not in hall_codes:
            h = ExamHall(
                tenant_id=tid,
                hall_code=code,
                name=name,
                rows=rows,
                cols=cols,
                benches_per_col=1,
                seats_per_bench=spb,
                total_capacity=rows * cols * spb,
            )
            session.add(h)
            await session.flush()
            halls.append(h)
            hall_codes.add(code)

    # Sessions
    sessions_list: list[ExamSession] = (
        await session.execute(select(ExamSession).where(ExamSession.tenant_id == tid).order_by(ExamSession.id))
    ).scalars().all()
    if not sessions_list:
        for idx, (sname, sslot, off) in enumerate([
            ("End Semester Theory Day 1", "FN", 14),
            ("End Semester Theory Day 2", "AN", 16),
            ("Continuous Assessment Test - II", "FN", 7),
        ]):
            es = ExamSession(
                tenant_id=tid,
                name=sname,
                session_date=date.today() + timedelta(days=off),
                slot=sslot,
                academic_year="2026-2027",
            )
            session.add(es)
            await session.flush()
            sessions_list.append(es)
    await session.commit()

    # Papers
    existing_paper_courses = set(
        (
            await session.execute(
                select(GeneratedExamPaper.course_id).where(GeneratedExamPaper.tenant_id == tid)
            )
        ).scalars().all()
    )
    for idx, c in enumerate(courses[:3]):
        if c.id not in existing_paper_courses:
            await generate_balanced_question_paper(
                session,
                tid,
                course_id=c.id,
                title=f"End Semester Examination — {c.code}",
                duration_minutes=180,
                max_marks=100.0,
                exam_session_id=sessions_list[idx % len(sessions_list)].id if sessions_list else None,
            )

    # Seating Allocations
    existing_seats = (
        await session.execute(select(func.count(SeatingAllocation.id)).where(SeatingAllocation.tenant_id == tid))
    ).scalar_one()
    if existing_seats == 0 and halls and sessions_list and len(courses) >= 2:
        try:
            await generate_anti_cheating_seating(
                session,
                tid,
                exam_session_id=sessions_list[0].id,
                hall_ids=[h.id for h in halls[:2]],
                course_ids=[c.id for c in courses[:2]],
                term="2026-Odd",
            )
        except Exception as exc:
            print(f"  [WARN] seating skip for {college.code}: {exc}")


async def seed_hostel_and_transport(session: AsyncSession, college: College, ctx: dict) -> None:
    tid = college.id
    students: list[Student] = ctx["students"]
    users: list[User] = ctx["users"]
    reviewer = next((u for u in users if u.role in (Role.IQAC, Role.HOD)), users[0] if users else None)

    # 1. Hostels
    buildings = (
        await session.execute(select(HostelBuilding).where(HostelBuilding.tenant_id == tid).order_by(HostelBuilding.id))
    ).scalars().all()
    if not buildings:
        b1 = HostelBuilding(
            tenant_id=tid,
            code="BH-01",
            name="Visvesvaraya Boys Residence",
            gender_type="BOYS",
            total_floors=3,
            warden_name="Mr. R. Karthikeyan",
            warden_phone="+91 98401 11223",
            notes="24x7 Wi-Fi, biometric entry, solar hot water & reading lounge.",
        )
        b2 = HostelBuilding(
            tenant_id=tid,
            code="GH-01",
            name="Kalpana Chawla Girls Residence",
            gender_type="GIRLS",
            total_floors=3,
            warden_name="Dr. S. Kavitha",
            warden_phone="+91 98401 44556",
            notes="Resident warden, dedicated study hall, and medical bay.",
        )
        session.add_all([b1, b2])
        await session.flush()
        buildings = [b1, b2]

        for b in buildings:
            for r_no, fl, rtype, cap, fee in [
                ("101", 1, "NON_AC_4SHARING", 4, 5500.0),
                ("102", 1, "NON_AC_3SHARING", 3, 6500.0),
                ("201", 2, "AC_2SHARING", 2, 8500.0),
            ]:
                session.add(
                    HostelRoom(
                        tenant_id=tid,
                        building_id=b.id,
                        room_number=r_no,
                        floor_number=fl,
                        room_type=rtype,
                        capacity=cap,
                        monthly_fee=fee,
                        amenities="Study Desk, Wardrobe, High-Speed Wi-Fi",
                        is_active=True,
                    )
                )
        await session.commit()

    rooms = (
        await session.execute(select(HostelRoom).where(HostelRoom.tenant_id == tid).order_by(HostelRoom.id))
    ).scalars().all()
    h_alloc_count = (
        await session.execute(select(func.count(HostelAllocation.id)).where(HostelAllocation.tenant_id == tid))
    ).scalar_one()
    if h_alloc_count == 0 and rooms and students:
        for idx, stu in enumerate(students[:6]):
            room = rooms[idx % len(rooms)]
            try:
                await allocate_hostel_bed(
                    session,
                    tid,
                    student_id=stu.id,
                    room_id=room.id,
                    bed_number=f"Bed-{(idx % room.capacity) + 1}",
                    mess_plan="VEG" if idx % 2 == 0 else "NON_VEG",
                    academic_year="2026-2027",
                    remarks="Allotted during 2026-27 academic onboarding",
                )
            except HTTPException:
                continue

    gp_count = (
        await session.execute(select(func.count(HostelGatepass.id)).where(HostelGatepass.tenant_id == tid))
    ).scalar_one()
    active_h = (
        await session.execute(
            select(HostelAllocation).where(HostelAllocation.tenant_id == tid, HostelAllocation.status == "ACTIVE")
        )
    ).scalars().all()
    if gp_count == 0 and active_h:
        now = datetime.now(timezone.utc)
        for idx, ha in enumerate(active_h[:3]):
            gp = await request_hostel_gatepass(
                session,
                tid,
                student_id=ha.student_id,
                pass_type=["HOME_WEEKEND", "LOCAL_OUTING", "MEDICAL"][idx % 3],
                departure_at=now + timedelta(days=idx + 1, hours=2),
                expected_return_at=now + timedelta(days=idx + 3, hours=10),
                destination=["Chennai", "Coimbatore", "City Hospital"][idx % 3],
                reason=["Family weekend visit", "Hackathon & library visit", "Dental checkup"][idx % 3],
                guardian_contact="+91 98400 77889",
            )
            if reviewer and idx == 1:
                await review_hostel_gatepass(session, gp, reviewer.id, "APPROVED", "Parent confirmed via phone.")
            elif reviewer and idx == 2:
                await review_hostel_gatepass(session, gp, reviewer.id, "APPROVED", "Cleared by warden.")
                await review_hostel_gatepass(session, gp, reviewer.id, "RETURNED", "Returned to campus gate.")

    # 2. Transport
    vehicles = (
        await session.execute(select(TransportVehicle).where(TransportVehicle.tenant_id == tid).order_by(TransportVehicle.id))
    ).scalars().all()
    if not vehicles:
        pc = college.code[:2].upper()
        veh_specs = [
            (f"TN-01-{pc}-4410", "BUS-01", "COLLEGE_BUS", 45, "Mr. Selvamani R.", "+91 98410 22001", "Mr. Kumar", "+91 98410 22002", date.today() + timedelta(days=180), date.today() + timedelta(days=240), "GPS-B01"),
            (f"TN-01-{pc}-4422", "BUS-02", "COLLEGE_BUS", 40, "Mr. Murugan K.", "+91 98410 22003", "Mr. Mani", "+91 98410 22004", date.today() + timedelta(days=15), date.today() + timedelta(days=120), "GPS-B02"),
            (f"TN-01-{pc}-4435", "VAN-03", "SHUTTLE_VAN", 20, "Mr. Velu P.", "+91 98410 22005", None, None, date.today() + timedelta(days=210), date.today() + timedelta(days=300), "GPS-V03"),
        ]
        for vno, bcode, vtype, cap, dname, dph, aname, aph, ins, fc, gps in veh_specs:
            v = TransportVehicle(
                tenant_id=tid,
                vehicle_no=vno,
                bus_code=bcode,
                vehicle_type=vtype,
                capacity=cap,
                driver_name=dname,
                driver_phone=dph,
                attendant_name=aname,
                attendant_phone=aph,
                insurance_expiry=ins,
                fc_expiry=fc,
                gps_tracker_id=gps,
                is_active=True,
            )
            session.add(v)
            await session.flush()
            vehicles.append(v)

    routes = (
        await session.execute(select(TransportRoute).where(TransportRoute.tenant_id == tid).order_by(TransportRoute.id))
    ).scalars().all()
    if not routes and vehicles:
        route_specs = [
            ("RT-01", "North City Express Corridor", vehicles[0].id, "Central Railway Junction", 11500.0, [
                (1, "Central Junction Bus Bay", "07:15 AM", "05:35 PM", 11500.0),
                (2, "Anna Nagar Roundabout", "07:35 AM", "05:15 PM", 10500.0),
                (3, "Bypass Toll Plaza", "07:55 AM", "04:55 PM", 9000.0),
            ]),
            ("RT-02", "South Ring Road Shuttle", vehicles[1 % len(vehicles)].id, "Gandhi Nagar Terminus", 9500.0, [
                (1, "Gandhi Nagar Arch", "07:20 AM", "05:30 PM", 9500.0),
                (2, "Collectorate Stop", "07:40 AM", "05:10 PM", 8800.0),
                (3, "University Colony Gate", "08:00 AM", "04:50 PM", 8000.0),
            ]),
            ("RT-03", "IT Park & Metro Feeder", vehicles[-1].id, "Metro Phase-II Hub", 8000.0, [
                (1, "Metro Phase-II Exit B", "07:45 AM", "05:10 PM", 8000.0),
                (2, "Software Tech Park Gate", "08:05 AM", "04:50 PM", 7500.0),
            ]),
        ]
        for rcode, rname, vid, spoint, tfee, stops in route_specs:
            rt = TransportRoute(
                tenant_id=tid,
                route_code=rcode,
                route_name=rname,
                vehicle_id=vid,
                start_point=spoint,
                end_point=f"{college.code} Main Campus",
                term_fee=tfee,
                is_active=True,
            )
            session.add(rt)
            await session.flush()
            for ord_no, sname, ptime, dtime, sfee in stops:
                session.add(
                    TransportStop(
                        tenant_id=tid,
                        route_id=rt.id,
                        stop_order=ord_no,
                        stop_name=sname,
                        pickup_time=ptime,
                        drop_time=dtime,
                        stop_fee=sfee,
                    )
                )
            routes.append(rt)
        await session.commit()

    t_alloc_count = (
        await session.execute(select(func.count(TransportAllocation.id)).where(TransportAllocation.tenant_id == tid))
    ).scalar_one()
    if t_alloc_count == 0 and routes and students:
        # Use students[6:] if available so hostel & transport cohorts showcase variety, plus first few
        candidates = students[6:12] if len(students) >= 10 else students[:5]
        for idx, stu in enumerate(candidates):
            rt = routes[idx % len(routes)]
            stops = (
                await session.execute(select(TransportStop).where(TransportStop.route_id == rt.id).order_by(TransportStop.stop_order))
            ).scalars().all()
            if not stops:
                continue
            try:
                await allocate_transport_seat(
                    session,
                    tid,
                    student_id=stu.id,
                    route_id=rt.id,
                    stop_id=stops[idx % len(stops)].id,
                    academic_year="2026-2027",
                    pickup_guardian_name=f"Parent of {stu.name.split()[0]}",
                )
            except HTTPException:
                continue


async def seed_library_data(session: AsyncSession, college: College, ctx: dict) -> None:
    tid = college.id
    students: list[Student] = ctx["students"]
    faculty_user: User | None = ctx["faculty_user"]
    users: list[User] = ctx["users"]
    issuer = next((u for u in users if u.role in (Role.IQAC, Role.HOD)), faculty_user or (users[0] if users else None))
    if not issuer:
        return

    await get_or_create_library_policy(session, tid)
    titles = (
        await session.execute(select(LibraryTitle).where(LibraryTitle.tenant_id == tid).order_by(LibraryTitle.id))
    ).scalars().all()
    if not titles:
        catalog = [
            ("978-0262046305", "Introduction to Algorithms (CLRS)", "Thomas H. Cormen", "MIT Press", "4th Ed", 2022, "TEXTBOOK", "CSE", "QA76.6.C662", None, False),
            ("978-0078022159", "Database System Concepts", "Abraham Silberschatz", "McGraw Hill", "7th Ed", 2020, "TEXTBOOK", "CSE", "QA76.9.D3", None, False),
            ("978-1119456339", "Operating System Concepts", "Abraham Silberschatz", "Wiley", "10th Ed", 2021, "TEXTBOOK", "CSE", "QA76.76.O63", None, False),
            ("978-0134685991", "Effective Java", "Joshua Bloch", "Addison-Wesley", "3rd Ed", 2018, "REFERENCE", "CSE", "QA76.73.J38", None, True),
            ("978-1492032649", "Hands-On Machine Learning with Scikit-Learn & PyTorch", "Aurelien Geron", "O'Reilly Media", "3rd Ed", 2023, "EBOOK", "AI & DS", "Q325.5", "https://openlibrary.org/books/OL38221010M", False),
            ("978-0131995086", "Digital Signal Processing", "John G. Proakis", "Pearson", "4th Ed", 2021, "JOURNAL", "ECE", "TK5102.9", "https://ieeexplore.ieee.org/xpl/RecentIssue.jsp?punumber=78", False),
        ]
        existing_accs = set(
            (await session.execute(select(LibraryBookCopy.accession_no).where(LibraryBookCopy.tenant_id == tid))).scalars().all()
        )
        seq = len(existing_accs) + 1001
        for idx, (isbn, tname, auth, pub, ed, yr, cat, dept_subj, call_no, durl, ref_only) in enumerate(catalog):
            t = LibraryTitle(
                tenant_id=tid,
                isbn=isbn,
                title=tname,
                author=auth,
                publisher=pub,
                edition=ed,
                publication_year=yr,
                category=cat,
                department_or_subject=dept_subj,
                call_number=call_no,
                reading_level="UG / PG",
                digital_url=durl,
                is_reference_only=ref_only,
            )
            session.add(t)
            await session.flush()
            titles.append(t)
            for c_idx in range(3):
                acc = f"{college.code[:3].upper()}-ACC-{seq}"
                seq += 1
                session.add(
                    LibraryBookCopy(
                        tenant_id=tid,
                        title_id=t.id,
                        accession_no=acc,
                        shelf_location=f"Rack-{chr(65 + idx)}-{c_idx + 1}",
                        condition="GOOD",
                        status="AVAILABLE",
                    )
                )
        await session.commit()

    circ_count = (
        await session.execute(select(func.count(LibraryCirculation.id)).where(LibraryCirculation.tenant_id == tid))
    ).scalar_one()
    copies = (
        await session.execute(
            select(LibraryBookCopy).where(LibraryBookCopy.tenant_id == tid, LibraryBookCopy.status == "AVAILABLE").order_by(LibraryBookCopy.id)
        )
    ).scalars().all()
    if circ_count == 0 and copies and students:
        loaned_ids: list[int] = []
        for idx in range(min(4, len(copies), len(students))):
            # Skip reference-only copy if any
            c = copies[idx]
            try:
                if idx == 3 and faculty_user:
                    circ = await issue_book_copy(
                        session,
                        tid,
                        accession_no=c.accession_no,
                        borrower_type="STAFF",
                        student_id=None,
                        staff_user_id=faculty_user.id,
                        issued_by_id=issuer.id,
                        issue_date=date.today() - timedelta(days=5),
                        remarks="Faculty reference issue for lab preparation",
                    )
                else:
                    # Make idx=0 overdue (25 days ago) so overdue tracking/fines show immediately!
                    back_days = 25 if idx == 0 else (7 + idx)
                    circ = await issue_book_copy(
                        session,
                        tid,
                        accession_no=c.accession_no,
                        borrower_type="STUDENT",
                        student_id=students[idx].id,
                        staff_user_id=None,
                        issued_by_id=issuer.id,
                        issue_date=date.today() - timedelta(days=back_days),
                        remarks="Issued for semester coursework",
                    )
                loaned_ids.append(circ.id)
            except HTTPException:
                continue
        if len(loaned_ids) >= 3:
            try:
                await return_book_copy(session, tid, loaned_ids[2], return_date=date.today(), fine_paid=True, remarks="Returned in good condition.")
            except HTTPException:
                pass

    res_count = (
        await session.execute(select(func.count(LibraryReservation.id)).where(LibraryReservation.tenant_id == tid))
    ).scalar_one()
    if res_count == 0 and titles and len(students) >= 2:
        session.add(LibraryReservation(tenant_id=tid, title_id=titles[0].id, student_id=students[-1].id, reserved_date=date.today(), status="ACTIVE"))
        if len(titles) > 1:
            session.add(LibraryReservation(tenant_id=tid, title_id=titles[1].id, student_id=students[-2].id, reserved_date=date.today(), status="ACTIVE"))
        await session.commit()


async def seed_finance_data(session: AsyncSession, college: College, ctx: dict) -> None:
    tid = college.id
    progs: list[Program] = ctx["progs"]
    students: list[Student] = ctx["students"]
    users: list[User] = ctx["users"]
    collector = next((u for u in users if u.role in (Role.IQAC, Role.HOD)), users[0] if users else None)

    for p in progs:
        existing_fs = (
            await session.execute(
                select(FeeStructure).where(
                    FeeStructure.tenant_id == tid,
                    FeeStructure.program_id == p.id,
                    FeeStructure.academic_year == "2026-2027",
                )
            )
        ).scalars().first()
        if existing_fs is None:
            await upsert_fee_structure(
                session,
                tid,
                program_id=p.id,
                academic_year="2026-2027",
                quota="Merit",
                items=[
                    {"head_name": "Tuition & Academic Fee", "amount": 65000.0},
                    {"head_name": "Computing & Lab Facilities", "amount": 8500.0},
                    {"head_name": "Library & E-Resources", "amount": 2500.0},
                    {"head_name": "University Examination Fee", "amount": 3000.0},
                ],
            )

    for idx, stu in enumerate(students[:10]):
        ledger = await get_or_create_student_ledger(session, tid, stu.id, "2026-2027")
        pay_count = (
            await session.execute(select(func.count(FeePayment.id)).where(FeePayment.ledger_id == ledger.id))
        ).scalar_one()
        if pay_count == 0 and ledger.total_due > 0:
            if idx < 4:
                # Full payment -> PAID
                await record_fee_payment(
                    session,
                    tid,
                    student_id=stu.id,
                    amount=ledger.total_due,
                    payment_mode=["UPI", "NET_BANKING", "CARD", "NEFT"][idx % 4],
                    transaction_ref=f"TXN-{college.code}-{202600 + idx}",
                    notes="Full Academic Year 2026-27 Fee Settlement",
                    collector_id=collector.id if collector else None,
                    academic_year="2026-2027",
                )
            elif idx < 7:
                # Partial installment -> PARTIAL
                await record_fee_payment(
                    session,
                    tid,
                    student_id=stu.id,
                    amount=round(ledger.total_due * 0.5, 2),
                    payment_mode="UPI",
                    transaction_ref=f"TXN-{college.code}-P{202600 + idx}",
                    notes="Term-1 Installment Received",
                    collector_id=collector.id if collector else None,
                    academic_year="2026-2027",
                )


async def seed_placements_welfare_research_hr_admin_alumni(session: AsyncSession, college: College, ctx: dict) -> None:
    tid = college.id
    depts: list[Department] = ctx["depts"]
    students: list[Student] = ctx["students"]
    users: list[User] = ctx["users"]
    admin_user = next((u for u in users if u.role in (Role.IQAC, Role.HOD)), users[0] if users else None)
    faculty_user = ctx["faculty_user"] or admin_user

    # 1. PLACEMENTS
    companies = (await session.execute(select(Company).where(Company.tenant_id == tid).order_by(Company.id))).scalars().all()
    if not companies:
        comp_specs = [
            ("Tata Consultancy Services", "IT Services & Consulting", "https://tcs.com", "campus.india@tcs.com"),
            ("Zoho Corporation", "SaaS & Enterprise Software", "https://zoho.com", "university@zohocorp.com"),
            ("Bosch Global Software", "Automotive & Embedded Systems", "https://bosch.in", "earlycareers@bosch.com"),
            ("Infosys Limited", "Digital Transformation & AI", "https://infosys.com", "talent@infosys.com"),
        ]
        for name, ind, web, mail in comp_specs:
            c = Company(tenant_id=tid, name=name, industry=ind, website=web, contact_email=mail, contact_phone="+91 44 6611 0000")
            session.add(c)
            await session.flush()
            companies.append(c)

    drives = (await session.execute(select(PlacementDrive).where(PlacementDrive.tenant_id == tid).order_by(PlacementDrive.id))).scalars().all()
    if not drives and companies:
        for idx, (title, role_name, ctc, off) in enumerate([
            ("Zoho Product Engineering Campus Drive", "Member Technical Staff", 10.5, 10),
            ("TCS Ninja & Digital Hiring Drive", "Systems Engineer (Digital)", 7.2, 20),
            ("Bosch Embedded Firmware Assessment", "Associate Firmware Engineer", 8.8, 28),
        ]):
            d = PlacementDrive(
                tenant_id=tid,
                company_id=companies[idx % len(companies)].id,
                title=title,
                academic_year="2026-2027",
                drive_date=date.today() + timedelta(days=off),
                drive_type=DriveType.ON_CAMPUS,
                job_role=role_name,
                ctc_lpa=ctc,
                min_cgpa=7.0,
                eligible_departments="CSE, ECE",
                description="Aptitude, Coding Assessment & Technical Interview Rounds.",
            )
            session.add(d)
            await session.flush()
            drives.append(d)

    offer_count = (await session.execute(select(func.count(StudentPlacementOffer.id)).where(StudentPlacementOffer.tenant_id == tid))).scalar_one()
    if offer_count == 0 and companies and students:
        for idx in range(min(4, len(students))):
            session.add(
                StudentPlacementOffer(
                    tenant_id=tid,
                    student_id=students[idx].id,
                    company_id=companies[idx % len(companies)].id,
                    drive_id=drives[idx % len(drives)].id if drives else None,
                    academic_year="2026-2027",
                    offer_type=OfferType.INTERNSHIP if idx == 3 else OfferType.PLACEMENT,
                    job_role=["Member Technical Staff", "Software Developer", "Embedded Engineer", "ML Research Intern"][idx],
                    ctc_lpa=[12.4, 8.5, 9.2, 4.8][idx],
                    offer_date=date.today() - timedelta(days=12 - idx * 2),
                    status=OfferStatus.ACCEPTED,
                )
            )
    prog_count = (await session.execute(select(func.count(StudentProgression.id)).where(StudentProgression.tenant_id == tid))).scalar_one()
    if prog_count == 0 and len(students) >= 6:
        session.add(
            StudentProgression(
                tenant_id=tid,
                student_id=students[4].id,
                academic_year="2026-2027",
                progression_type=ProgressionType.HIGHER_STUDIES,
                institution_or_startup="IIT Madras",
                program_or_sector="M.Tech Artificial Intelligence",
                exam_qualified="GATE CS 2026 (AIR 412)",
                remarks="Admitted under teaching fellowship.",
            )
        )
        session.add(
            StudentProgression(
                tenant_id=tid,
                student_id=students[5].id,
                academic_year="2026-2027",
                progression_type=ProgressionType.ENTREPRENEURSHIP,
                institution_or_startup="AgroPulse Robotics Pvt Ltd",
                program_or_sector="AgriTech & Precision IoT",
                exam_qualified="MSME Incubation Grant",
                remarks="Incubated at Campus Innovation Cell.",
            )
        )
    await session.commit()

    # 2. WELFARE, MENTORING & GRIEVANCES
    await ensure_welfare_defaults(session, tid)
    mentor_count = (await session.execute(select(func.count(MentorAssignment.id)).where(MentorAssignment.tenant_id == tid))).scalar_one()
    if mentor_count == 0 and faculty_user and students:
        await bulk_pair_mentees(session, tid, faculty_user.id, [s.id for s in students[:6]], "2026-2027", "Assigned cohort mentor")
    msess_count = (await session.execute(select(func.count(MentoringSession.id)).where(MentoringSession.tenant_id == tid))).scalar_one()
    if msess_count == 0 and faculty_user and len(students) >= 2:
        for idx in range(2):
            session.add(
                MentoringSession(
                    tenant_id=tid,
                    mentor_user_id=faculty_user.id,
                    student_id=students[idx].id,
                    session_date=date.today() - timedelta(days=4 - idx),
                    session_type="CAREER_GUIDANCE" if idx == 0 else "ACADEMIC_RISK",
                    topics_discussed="Reviewed CAT-1 performance, LMS progress & placement coding prep.",
                    action_plan="Complete Unit-3 lab sheets and weekly LeetCode targets.",
                    parent_attended=idx == 1,
                    attendance_risk_flag=False,
                    follow_up_date=date.today() + timedelta(days=14),
                )
            )
        await session.commit()

    grv_count = (await session.execute(select(func.count(GrievanceTicket.id)).where(GrievanceTicket.tenant_id == tid))).scalar_one()
    if grv_count == 0 and admin_user and students:
        cats = (await session.execute(select(GrievanceCategory).where(GrievanceCategory.tenant_id == tid))).scalars().all()
        cat_map = {c.code: c for c in cats}
        t1 = await submit_grievance_ticket(
            session, tid, admin_user.id, students[0].id,
            cat_map.get("ACADEMIC_EXAM", cats[0]).id if cats else None,
            "Lab Server GPU Quota Increase Request",
            "Students working on Machine Learning capstone need extended CUDA session time after 5 PM.",
            priority="MEDIUM",
        )
        t2 = await submit_grievance_ticket(
            session, tid, admin_user.id, students[1 % len(students)].id,
            cat_map.get("HOSTEL_MESS", cats[0]).id if cats else None,
            "Hostel Block Wi-Fi Access Point Upgrade",
            "Second floor wing 201 experiences packet drops during evening online quizzes.",
            priority="HIGH",
        )
        t2.status = "RESOLVED"
        t2.assigned_to_user_id = admin_user.id
        t2.resolution_summary = "IT team replaced Dual-Band AP on 2nd floor corridor."
        t2.resolved_at = datetime.now(timezone.utc)
        session.add(GrievanceComment(tenant_id=tid, ticket_id=t1.id, author_user_id=admin_user.id, author_label="IQAC Helpdesk", comment_text="Forwarded to Central Computing Facility for evening slot scheduling.", is_internal_note=False))
        await session.commit()

    # 3. RESEARCH & IPR
    pub_count = (await session.execute(select(func.count(ResearchPublication.id)).where(ResearchPublication.tenant_id == tid))).scalar_one()
    if pub_count == 0 and faculty_user:
        d_id = depts[0].id if depts else None
        for idx, (title, venue, ind_type, yr, imp_f, cit, ver_st) in enumerate([
            ("Federated Outcome Analytics for Multi-Campus Academic Governance", "IEEE Transactions on Learning Technologies", "SCI", 2026, 4.1, 14, "VERIFIED"),
            ("Anti-Cheating Bipartite Seating Optimization using Constraint Solvers", "Springer Education & Information Technologies", "SCOPUS", 2025, 3.8, 22, "VERIFIED"),
            ("Low-Power Edge Anomaly Detection in Campus Microgrids", "Elsevier Sustainable Energy Systems", "SCOPUS", 2026, 5.2, 6, "SUBMITTED"),
        ]):
            session.add(
                ResearchPublication(
                    tenant_id=tid,
                    faculty_user_id=faculty_user.id,
                    department_id=d_id,
                    author_name=faculty_user.full_name or "Dr. Faculty",
                    co_authors="Dr. Meenakshi S., Arjun Venkat",
                    title=title,
                    pub_type="JOURNAL",
                    indexing=ind_type,
                    journal_or_venue=venue,
                    publication_year=yr,
                    academic_year="2026-2027",
                    doi=f"10.1109/CP360.{yr}.{100 + idx}",
                    impact_factor=imp_f,
                    citations_count=cit,
                    verification_status=ver_st,
                )
            )
    pat_count = (await session.execute(select(func.count(ResearchPatent.id)).where(ResearchPatent.tenant_id == tid))).scalar_one()
    if pat_count == 0 and faculty_user:
        d_id = depts[0].id if depts else None
        session.add(ResearchPatent(tenant_id=tid, faculty_user_id=faculty_user.id, department_id=d_id, application_no=f"IN-PAT-2026-{tid}01", title="Smart Biometric Hostel Gatepass Verification Terminal", inventors="Dr. Senthil Kumar, Mr. Karthik N.", jurisdiction="INDIA", status="PUBLISHED", filing_date=date(2025, 11, 12)))
        session.add(ResearchPatent(tenant_id=tid, faculty_user_id=faculty_user.id, department_id=d_id, application_no=f"IN-PAT-2025-{tid}02", title="Automated Bloom-Balanced Examination Blueprint Engine", inventors="Dr. Meenakshi S., Dr. Rajeshwari I.", jurisdiction="INDIA", status="GRANTED", filing_date=date(2024, 6, 4), grant_date=date(2026, 1, 18)))

    fp_count = (await session.execute(select(func.count(FundedProject.id)).where(FundedProject.tenant_id == tid))).scalar_one()
    if fp_count == 0 and faculty_user:
        d_id = depts[0].id if depts else None
        session.add(FundedProject(tenant_id=tid, pi_user_id=faculty_user.id, department_id=d_id, pi_name=faculty_user.full_name or "Dr. Senthil Kumar", project_title="AI-Driven Predictive Retention Lab Modernization", project_type="RESEARCH_GRANT", funding_agency="DST-SERB India", sanction_ref_no=f"SERB/CRG/2026/{tid}18", sanctioned_amount=1850000.0, amount_received=1100000.0, start_date=date(2026, 1, 10), end_date=date(2028, 1, 9), status="ONGOING"))
        session.add(FundedProject(tenant_id=tid, pi_user_id=faculty_user.id, department_id=d_id, pi_name="Dr. Meenakshi S.", project_title="Industry 4.0 IoT Testbed Consultancy", project_type="CONSULTANCY", funding_agency="Bosch Mobility Solutions", sanction_ref_no=f"CON/BOSCH/2026/{tid}05", sanctioned_amount=650000.0, amount_received=650000.0, start_date=date(2025, 8, 1), end_date=date(2026, 7, 31), status="COMPLETED"))

    sch_count = (await session.execute(select(func.count(ResearchScholar.id)).where(ResearchScholar.tenant_id == tid))).scalar_one()
    if sch_count == 0:
        sc = ResearchScholar(
            tenant_id=tid,
            department_id=depts[0].id if depts else None,
            registration_no=f"PHD-{college.code}-2601",
            scholar_name="Nithya Balasubramanian",
            program_type="PHD",
            registration_mode="FULL_TIME",
            guide_name=faculty_user.full_name if faculty_user and faculty_user.full_name else "Dr. Senthil Kumar",
            research_area="Graph Neural Networks for Outcome Attainment Forecasting",
            enrollment_date=date(2024, 7, 15),
            current_stage="COURSEWORK",
            status="ACTIVE",
        )
        session.add(sc)
        await session.flush()
        await add_scholar_milestone_and_advance(session, tid, sc, "DC_REVIEW", date.today() - timedelta(days=30), "COMPLETED", "Doctoral Committee approved synopsis proposal.")
    await session.commit()

    # 4. HR & PAYROLL
    await ensure_hr_defaults(session, tid)
    await sync_staff_users_to_hr(session, tid)
    emps = (await session.execute(select(EmployeeProfile).where(EmployeeProfile.tenant_id == tid, EmployeeProfile.is_active.is_(True)))).scalars().all()
    scomps = (await session.execute(select(SalaryComponent).where(SalaryComponent.tenant_id == tid, SalaryComponent.is_active.is_(True)))).scalars().all()
    if emps and scomps:
        comp_dicts = [
            {"code": sc.code, "name": sc.name, "component_type": sc.component_type, "calc_mode": sc.calc_mode, "value": sc.default_value}
            for sc in scomps
        ]
        for idx, emp in enumerate(emps):
            struct = (
                await session.execute(select(EmployeeSalaryStructure).where(EmployeeSalaryStructure.employee_id == emp.id))
            ).scalar_one_or_none()
            if struct is None:
                basic = 55000.0 if idx == 0 else (45000.0 if idx == 1 else 36000.0)
                _, _, gross, ded, net = compute_salary_breakdown(basic, comp_dicts)
                session.add(
                    EmployeeSalaryStructure(
                        tenant_id=tid,
                        employee_id=emp.id,
                        pay_grade="AGP-7000" if idx < 2 else "AGP-6000",
                        basic_pay=basic,
                        components_json=comp_dicts,
                        gross_monthly=gross,
                        total_deductions=ded,
                        net_monthly=net,
                        effective_from=date(2026, 1, 1),
                    )
                )
        await session.commit()

    leave_count = (await session.execute(select(func.count(LeaveApplication.id)).where(LeaveApplication.tenant_id == tid))).scalar_one()
    ltypes = (await session.execute(select(LeaveType).where(LeaveType.tenant_id == tid))).scalars().all()
    if leave_count == 0 and emps and ltypes and admin_user:
        cl = next((l for l in ltypes if l.code == "CL"), ltypes[0])
        app1 = await apply_for_leave(session, tid, emps[0], cl, date.today() + timedelta(days=5), date.today() + timedelta(days=6), 2.0, "Attending IEEE International Conference", "2026-2027")
        await review_leave_application(session, tid, app1, admin_user.id, "APPROVED", "Approved on academic duty.")
        if len(emps) > 1:
            await apply_for_leave(session, tid, emps[1], cl, date.today() + timedelta(days=12), date.today() + timedelta(days=12), 1.0, "Personal family event", "2026-2027")

    prun_count = (await session.execute(select(func.count(PayrollRun.id)).where(PayrollRun.tenant_id == tid))).scalar_one()
    if prun_count == 0 and admin_user and emps:
        today = date.today()
        prev_m = 12 if today.month == 1 else today.month - 1
        prev_y = today.year - 1 if today.month == 1 else today.year
        try:
            run = await run_monthly_payroll(session, tid, admin_user.id, prev_m, prev_y)
            run.status = "FINALIZED"
            await session.commit()
        except HTTPException:
            pass

    # 5. ADMINISTRATION, VENDORS, PRs, DMS, MoUs
    asset_count = (await session.execute(select(func.count(AssetItem.id)).where(AssetItem.tenant_id == tid))).scalar_one()
    if asset_count == 0:
        d_id = depts[0].id if depts else None
        for tag, aname, cat, room, val in [
            (f"{college.code}-IT-001", "Dell PowerEdge R750 Campus ERP Server", "IT", "Server Room A", 640000.0),
            (f"{college.code}-LAB-002", "NVIDIA RTX Workstation Cluster (4-Node)", "LAB_EQUIPMENT", "AI Research Lab", 920000.0),
            (f"{college.code}-FUR-003", "Ergonomic Examination Hall Dual-Benches (60 Units)", "FURNITURE", "Exam Block LH-101", 390000.0),
        ]:
            a = AssetItem(tenant_id=tid, asset_tag=tag, name=aname, category=cat, department_id=d_id, location_room=room, purchase_date=date(2025, 3, 15), purchase_value=val, warranty_expiry=date.today() + timedelta(days=365), amc_expiry=date.today() + timedelta(days=45), condition="GOOD")
            session.add(a)
            await session.flush()
            if cat == "IT":
                session.add(AssetMaintenanceLog(tenant_id=tid, asset_id=a.id, service_date=date.today() - timedelta(days=20), service_type="PREVENTIVE_AMC", vendor_name="Apex Enterprise Infra", cost=12500.0, remarks="Firmware & UPS battery health verified.", next_service_due=date.today() + timedelta(days=160)))

    vendors = (await session.execute(select(Vendor).where(Vendor.tenant_id == tid))).scalars().all()
    if not vendors:
        for vcode, vname, vcat in [
            ("VND-IT01", "Apex Enterprise IT Solutions", "IT_HARDWARE"),
            ("VND-LAB2", "Scientech Instruments India", "LAB_CONSUMABLES"),
        ]:
            v = Vendor(tenant_id=tid, vendor_code=vcode, name=vname, category=vcat, gstin="33AABCA1234F1Z5", contact_person="Mr. Prakash", phone="+91 44 2811 9900", email=f"sales@{vcode.lower()}.example", is_approved=True)
            session.add(v)
            await session.flush()
            vendors.append(v)

    req_count = (await session.execute(select(func.count(PurchaseRequisition.id)).where(PurchaseRequisition.tenant_id == tid))).scalar_one()
    if req_count == 0 and admin_user and vendors:
        session.add(
            PurchaseRequisition(
                tenant_id=tid,
                req_no=f"PR-{college.code}-0001",
                department_id=depts[0].id if depts else None,
                vendor_id=vendors[0].id,
                requested_by_user_id=admin_user.id,
                title="Annual Networking Switch Upgrade (Academic Block)",
                items_json=[{"item_name": "Cisco 48-Port PoE+ Switch", "qty": 3, "unit_price": 42000.0, "subtotal": 126000.0}],
                total_estimated_amount=126000.0,
                status="APPROVED",
                po_number=f"PO-{college.code}-2026-11",
                remarks="Approved in Purchase Committee Q1 meeting.",
            )
        )

    doc_count = (await session.execute(select(func.count(InstitutionDocument.id)).where(InstitutionDocument.tenant_id == tid))).scalar_one()
    if doc_count == 0 and admin_user:
        for dcode, title, cat, auth, exp in [
            ("AICTE-EOA-2026", "AICTE Extension of Approval (2026-27)", "AFFILIATION_ORDER", "All India Council for Technical Education", date.today() + timedelta(days=320)),
            ("NAAC-SSR-2025", "NAAC Accreditation Grade Certificate & IQAC Charter", "ACCREDITATION", "NAAC Bengaluru", date.today() + timedelta(days=900)),
            ("FIRE-NOC-2026", "Campus Fire & Life Safety Compliance NOC", "STATUTORY_NOC", "State Fire & Rescue Dept", date.today() + timedelta(days=40)),
        ]:
            session.add(InstitutionDocument(tenant_id=tid, doc_code=dcode, title=title, category=cat, issuing_authority=auth, version="v1.0", issue_date=date(2026, 1, 15), expiry_date=exp, uploaded_by_id=admin_user.id, remarks="Audit-ready statutory record."))

    mou_count = (await session.execute(select(func.count(MemorandumOfUnderstanding.id)).where(MemorandumOfUnderstanding.tenant_id == tid))).scalar_one()
    if mou_count == 0:
        session.add(MemorandumOfUnderstanding(tenant_id=tid, partner_name="Zoho Creator Academic Alliance", partner_type="INDUSTRY", purpose="Low-Code Cloud Center of Excellence & Faculty FDPs", signed_date=date(2025, 9, 10), valid_until=date(2028, 9, 9), coordinator_name="Dr. Meenakshi S.", activities_summary="240 students trained; 12 capstone apps deployed.", status="ACTIVE"))
        session.add(MemorandumOfUnderstanding(tenant_id=tid, partner_name="NASSCOM FutureSkills Prime", partner_type="INDUSTRY", purpose="AI & Cybersecurity Certification Track", signed_date=date(2025, 11, 20), valid_until=date.today() + timedelta(days=45), coordinator_name="Dr. Senthil Kumar", activities_summary="Co-branded skill badges mapped to open electives.", status="ACTIVE"))

    # 6. ALUMNI PROFILES, EVENTS & CONTRIBUTIONS
    al_profiles = (await session.execute(select(AlumniProfile).where(AlumniProfile.tenant_id == tid).order_by(AlumniProfile.id))).scalars().all()
    if not al_profiles:
        for rno, fname, gy, comp, desig, city in [
            ("20CS014", "Sundararajan V.", 2020, "Google India", "Senior Software Engineer", "Bengaluru"),
            ("21EC008", "Deepika Padmanabhan", 2021, "Qualcomm", "Staff VLSI Architect", "Hyderabad"),
            ("19CS042", "Raghuram K.", 2019, "Freshworks", "Engineering Manager", "Chennai"),
        ]:
            ap = AlumniProfile(
                tenant_id=tid,
                roll_no=rno,
                full_name=fname,
                email=f"{rno.lower()}@alumni.{college.code.lower()}.edu",
                graduation_year=gy,
                program_or_grade="B.E. Engineering",
                chapter=city,
                current_company=comp,
                designation=desig,
                city=city,
                is_mentor_volunteer=True,
                referral_open=True,
                is_verified=True,
            )
            session.add(ap)
            await session.flush()
            al_profiles.append(ap)

    ev_count = (await session.execute(select(func.count(AlumniEvent.id)).where(AlumniEvent.tenant_id == tid))).scalar_one()
    if ev_count == 0 and al_profiles:
        ev1 = AlumniEvent(tenant_id=tid, title="Annual Homecoming & Tech Conclave 2026", event_type="ANNUAL_MEET", event_date=date.today() + timedelta(days=35), location_or_link=f"{college.code} Main Auditorium", chapter="Chennai", speaker_alumni_id=al_profiles[0].id, description="Keynotes, department reunions & student startup showcase.", status="UPCOMING")
        ev2 = AlumniEvent(tenant_id=tid, title="Mock Technical Interviews for Final Year Cohort", event_type="WEBINAR", event_date=date.today() + timedelta(days=12), location_or_link="https://meet.campuspulse360.com/alumni-prep", chapter="Bengaluru", speaker_alumni_id=al_profiles[-1].id, description="Live system design & DSA coaching by alumni volunteers.", status="UPCOMING")
        session.add_all([ev1, ev2])
        await session.flush()
        for ap in al_profiles[:2]:
            await rsvp_alumni_event(session, tid, ev1, ap, "GOING", "Confirmed keynote attendance")

    contrib_count = (await session.execute(select(func.count(AlumniContribution.id)).where(AlumniContribution.tenant_id == tid))).scalar_one()
    if contrib_count == 0 and al_profiles:
        session.add(AlumniContribution(tenant_id=tid, alumni_id=al_profiles[0].id, contribution_type="FINANCIAL_ENDOWMENT", title="Merit-cum-Means Coding Scholarship Fund", amount_value=150000.0, contribution_date=date.today() - timedelta(days=20), academic_year="2026-2027", remarks="Supports 5 first-gen engineering scholars."))
        session.add(AlumniContribution(tenant_id=tid, alumni_id=al_profiles[-1].id, contribution_type="LAB_EQUIPMENT", title="2 Raspberry Pi Cluster Kits Sponsored", amount_value=45000.0, contribution_date=date.today() - timedelta(days=10), academic_year="2026-2027", remarks="Donated to Embedded IoT Lab."))

    await session.commit()


async def seed_all() -> None:
    async with SessionFactory() as session:
        colleges = (await session.execute(select(College).order_by(College.id))).scalars().all()
        if not colleges:
            print("[WARN] No colleges found in DB.")
            return

        for college in colleges:
            print(f"\n=== Seeding Tenant {college.id}: {college.code} ({college.name.strip()}) ===")
            await refresh_portal_permissions(session, college.id)
            ctx = await ensure_college_academics(session, college)
            await seed_obe_rubrics_assessments_cqi(session, college, ctx)
            await seed_lms_data(session, college, ctx)
            await seed_examinations_data(session, college, ctx)
            await seed_hostel_and_transport(session, college, ctx)
            await seed_library_data(session, college, ctx)
            await seed_finance_data(session, college, ctx)
            await seed_placements_welfare_research_hr_admin_alumni(session, college, ctx)
            print(f"[OK] Completed seeding for {college.code}")


if __name__ == "__main__":
    asyncio.run(seed_all())
