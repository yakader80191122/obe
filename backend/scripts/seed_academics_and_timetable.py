"""Seed realistic test data for the 5 Academics & Timetable modules:
1. Admissions & Enrolment (/admissions)
2. Timetable & Course Reg (/timetable)
3. Attendance & Alerts (/attendance)
4. LMS & Lesson Plans (/lms)
5. Examinations & Seating (/examinations)
"""
import asyncio
from datetime import date, datetime, timedelta, timezone
import random
import sys
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from sqlalchemy import delete, select, text
from app.db import SessionFactory
from app.enums import Role
from app.models import (
    CO,
    AcademicSection,
    AttendanceConfig,
    AttendanceRecord,
    AttendanceSession,
    CampusRoom,
    Course,
    CourseMaterial,
    CourseOfferingQuota,
    CourseRegistrationRequest,
    Enrollment,
    ExamHall,
    ExamSession,
    GeneratedExamPaper,
    LectureDeliveryLog,
    MaterialType,
    PedagogyType,
    RegistrationWindow,
    SeatingAllocation,
    Student,
    StudentDocument,
    StudentDocumentRequirement,
    StudentProfile,
    TimetableEntry,
    TimetablePeriodTemplate,
    User,
)
from app.services.exam_seating import generate_anti_cheating_seating
from app.services.question_paper_generator import generate_balanced_question_paper


async def seed():
    async with SessionFactory() as session:
        tenant_id = 1
        print("🌱 Seeding Academics & Timetable modules for tenant 1...")

        # -------------------------------------------------------------
        # 0. Fetch Core References
        # -------------------------------------------------------------
        courses = (await session.execute(
            select(Course).where(Course.tenant_id == tenant_id).order_by(Course.id)
        )).scalars().all()
        course_map = {c.id: c for c in courses}
        print(f"Loaded {len(courses)} courses.")

        students = (await session.execute(
            select(Student).where(Student.tenant_id == tenant_id).order_by(Student.id)
        )).scalars().all()
        print(f"Loaded {len(students)} students.")

        users = (await session.execute(
            select(User).where(User.college_id == tenant_id).order_by(User.id)
        )).scalars().all()
        faculty_users = [u for u in users if u.role in (Role.FACULTY, Role.HOD, Role.MODULE_COORDINATOR)]
        primary_faculty = faculty_users[0] if faculty_users else users[0]

        # -------------------------------------------------------------
        # 1. Admissions & Enrolment: Seed SIS Profiles & Document Vault
        # -------------------------------------------------------------
        print("\n--- 1. Admissions & Enrolment (SIS Profiles) ---")
        doc_reqs = (await session.execute(
            select(StudentDocumentRequirement).where(StudentDocumentRequirement.tenant_id == tenant_id)
        )).scalars().all()
        if not doc_reqs:
            req1 = StudentDocumentRequirement(
                tenant_id=tenant_id,
                doc_type="10TH_MARKSHEET",
                label="10th Standard Marksheet / SSC Certificate",
                is_mandatory=True,
                applicable_to="ALL",
            )
            req2 = StudentDocumentRequirement(
                tenant_id=tenant_id,
                doc_type="12TH_MARKSHEET",
                label="12th Standard Higher Secondary Marksheet",
                is_mandatory=True,
                applicable_to="ALL",
            )
            req3 = StudentDocumentRequirement(
                tenant_id=tenant_id,
                doc_type="COMMUNITY_CERT",
                label="Community / Category Certificate",
                is_mandatory=False,
                applicable_to="ALL",
            )
            session.add_all([req1, req2, req3])
            await session.flush()
            doc_reqs = [req1, req2, req3]

        existing_profiles = (await session.execute(
            select(StudentProfile.student_id).where(StudentProfile.tenant_id == tenant_id)
        )).scalars().all()
        existing_profile_sids = set(existing_profiles)

        for s in students:
            if s.id not in existing_profile_sids:
                prof = StudentProfile(
                    tenant_id=tenant_id,
                    student_id=s.id,
                    admission_no=f"ADM-2026-{s.roll_no}",
                    date_of_birth=date(2005, random.randint(1, 12), random.randint(1, 28)),
                    gender=random.choice(["Male", "Female"]),
                    blood_group=random.choice(["O+", "A+", "B+", "AB+", "O-"]),
                    category_quota=random.choice(["General / Merit", "OBC", "SC/ST", "Management"]),
                    nationality="Indian",
                    address_line=f"#{random.randint(1, 150)}, Alpha Campus Road, Sector {random.randint(1, 12)}",
                    city="Chennai",
                    state="Tamil Nadu",
                    pincode="600001",
                    guardian_name=f"Guardian of {s.name}",
                    guardian_relation=random.choice(["Father", "Mother", "Guardian"]),
                    guardian_phone=f"+91 98{random.randint(10000000, 99999999)}",
                    guardian_email=f"parent.{s.roll_no.lower()}@gmail.com",
                    emergency_contact=f"+91 94{random.randint(10000000, 99999999)}",
                    academic_status="ACTIVE",
                    section_or_batch="Section A",
                    extra_attributes={
                        "previous_school": "Higher Secondary Public School",
                        "hsc_percentage": round(random.uniform(78.0, 96.5), 1),
                        "hostel_required": random.choice([True, False]),
                    },
                )
                session.add(prof)

                doc = StudentDocument(
                    tenant_id=tenant_id,
                    student_id=s.id,
                    doc_type="10TH_MARKSHEET",
                    title=f"{s.roll_no} 10th Secondary Marksheet",
                    document_number=f"DOC-10TH-{s.roll_no}",
                    file_name=f"{s.roll_no}_10th_Marksheet.pdf",
                    mime_type="application/pdf",
                    file_size=random.randint(150000, 450000),
                    external_url=f"/vault/documents/{s.roll_no}_10th.pdf",
                    status="VERIFIED",
                    verified_by_id=primary_faculty.id,
                    verified_at=datetime.now(timezone.utc).replace(tzinfo=None),
                    remarks="All original seals and grades verified.",
                )
                session.add(doc)
        await session.flush()
        print(f"Verified {len(students)} SIS student profiles & onboarding document records.")

        # -------------------------------------------------------------
        # 2. Timetable & Course Reg
        # -------------------------------------------------------------
        print("\n--- 2. Timetable & Course Reg ---")
        existing_rooms = (await session.execute(
            select(CampusRoom).where(CampusRoom.tenant_id == tenant_id)
        )).scalars().all()
        room_by_code = {r.code: r for r in existing_rooms}

        new_rooms_defs = [
            ("LH-101", "Main Lecture Hall 101", "A-Block", 70, "LECTURE"),
            ("LH-102", "Main Lecture Hall 102", "A-Block", 70, "LECTURE"),
            ("CS-LAB-1", "Turing Computing & AI Lab", "B-Block", 45, "LAB"),
            ("CS-LAB-2", "Von Neumann Systems Lab", "B-Block", 40, "LAB"),
            ("ME-WS", "Advanced Mechanical Workshop", "C-Block", 50, "WORKSHOP"),
            ("AUD-1", "Central Auditorium & Seminar Hall", "Central Block", 250, "SEMINAR"),
            ("LH-201", "Management Classroom 201", "MBA Block", 60, "LECTURE"),
            ("LH-202", "Commerce Lecture Hall 202", "Arts Block", 60, "LECTURE"),
        ]
        for code, name, bldg, cap, rtype in new_rooms_defs:
            if code not in room_by_code:
                r = CampusRoom(
                    tenant_id=tenant_id,
                    code=code,
                    name=name,
                    building=bldg,
                    capacity=cap,
                    room_type=rtype,
                )
                session.add(r)
                await session.flush()
                room_by_code[code] = r
        print(f"Verified {len(room_by_code)} campus rooms.")

        # Bell Schedule
        periods = (await session.execute(
            select(TimetablePeriodTemplate).where(TimetablePeriodTemplate.tenant_id == tenant_id).order_by(TimetablePeriodTemplate.period_number)
        )).scalars().all()
        if not periods:
            default_bell = [
                (1, "Period 1", "08:30", "09:25", False),
                (2, "Period 2", "09:25", "10:20", False),
                (3, "Tea Break", "10:20", "10:40", True),
                (4, "Period 3", "10:40", "11:35", False),
                (5, "Period 4", "11:35", "12:30", False),
                (6, "Lunch Break", "12:30", "13:30", True),
                (7, "Period 5", "13:30", "14:25", False),
                (8, "Period 6", "14:25", "15:20", False),
                (9, "Period 7 (Labs/Tutorial)", "15:20", "16:15", False),
            ]
            for pnum, lbl, st, et, ib in default_bell:
                p = TimetablePeriodTemplate(
                    tenant_id=tenant_id,
                    period_number=pnum,
                    label=lbl,
                    start_time=st,
                    end_time=et,
                    is_break=ib,
                )
                session.add(p)
            await session.flush()
            periods = (await session.execute(
                select(TimetablePeriodTemplate).where(TimetablePeriodTemplate.tenant_id == tenant_id).order_by(TimetablePeriodTemplate.period_number)
            )).scalars().all()
        teaching_periods = [p for p in periods if not p.is_break]
        print(f"Verified {len(periods)} bell schedule periods ({len(teaching_periods)} teaching slots).")

        # Academic Sections
        existing_secs = (await session.execute(
            select(AcademicSection).where(AcademicSection.tenant_id == tenant_id)
        )).scalars().all()
        sec_map = {s.code: s for s in existing_secs}

        sections_def = [
            ("SEC-CSE-A", "CSE 2026 Batch A", 1, "2026-Odd", 1, room_by_code.get("LH-101")),
            ("SEC-AI-A", "AI/DS 2026 Batch A", 2, "2026-Odd", 1, room_by_code.get("CS-LAB-1")),
            ("SEC-BCOM-A", "B.Com 2026 Batch A", 3, "2026-Odd", 1, room_by_code.get("LH-202")),
            ("SEC-MBA-A", "MBA 2026 Batch A", 5, "2026-Odd", 1, room_by_code.get("LH-201")),
            ("SEC-MECH-A", "Mechanical 2026 Batch A", 7, "2026-Odd", 1, room_by_code.get("ME-WS")),
        ]
        for scode, sname, reg_id, term_str, sem, room in sections_def:
            if scode not in sec_map:
                sec = AcademicSection(
                    tenant_id=tenant_id,
                    regulation_id=reg_id,
                    term=term_str,
                    semester=sem,
                    code=scode,
                    name=sname,
                    homeroom_id=room.id if room else None,
                    coordinator_user_id=primary_faculty.id,
                )
                session.add(sec)
                await session.flush()
                sec_map[scode] = sec
        print(f"Verified {len(sec_map)} academic sections.")

        # Registration Window & Quotas
        active_window = (await session.execute(
            select(RegistrationWindow).where(RegistrationWindow.tenant_id == tenant_id, RegistrationWindow.term == "2026-Odd")
        )).scalar_one_or_none()
        if not active_window:
            active_window = RegistrationWindow(
                tenant_id=tenant_id,
                regulation_id=1,
                term="2026-Odd",
                title="Fall 2026 CBCS Elective & Course Registration",
                mode="CBCS_ELECTIVE",
                min_credits=16,
                max_credits=28,
                is_open=True,
            )
            session.add(active_window)
            await session.flush()
            print("Opened active Course Registration Window (2026-Odd).")

        existing_quotas = (await session.execute(
            select(CourseOfferingQuota.course_id).where(CourseOfferingQuota.tenant_id == tenant_id, CourseOfferingQuota.term == "2026-Odd")
        )).scalars().all()
        quota_cids = set(existing_quotas)
        for c in courses[:8]:
            if c.id not in quota_cids:
                quota = CourseOfferingQuota(
                    tenant_id=tenant_id,
                    course_id=c.id,
                    term="2026-Odd",
                    max_seats=60,
                    is_elective=True,
                )
                session.add(quota)
        await session.flush()

        # Seed Term 2026-Odd Enrollments and Student Course Registration Requests
        for c in courses[:4]:
            enrs = (await session.execute(
                select(Enrollment.student_id).where(
                    Enrollment.tenant_id == tenant_id,
                    Enrollment.course_id == c.id,
                    Enrollment.term == "2026-Odd",
                )
            )).scalars().all()
            enr_sids = set(enrs)
            for s in students[:25]:
                if s.id not in enr_sids:
                    session.add(Enrollment(
                        tenant_id=tenant_id,
                        student_id=s.id,
                        course_id=c.id,
                        term="2026-Odd",
                    ))
        await session.flush()

        existing_reqs = (await session.execute(
            select(CourseRegistrationRequest.student_id).where(CourseRegistrationRequest.tenant_id == tenant_id, CourseRegistrationRequest.term == "2026-Odd")
        )).scalars().all()
        if not existing_reqs:
            for s in students[:15]:
                for c in courses[:3]:
                    req = CourseRegistrationRequest(
                        tenant_id=tenant_id,
                        student_id=s.id,
                        course_id=c.id,
                        term="2026-Odd",
                        status="APPROVED",
                        remarks="Academic advisor approved regular course enrollment.",
                    )
                    session.add(req)
            await session.flush()
            print("Seeded student course registration requests (CBCS).")

        # Timetable Entries
        existing_entries_count = (await session.execute(
            select(text("COUNT(*)")).select_from(TimetableEntry).where(TimetableEntry.tenant_id == tenant_id)
        )).scalar()

        if existing_entries_count == 0:
            print("Generating weekly master timetable entries...")
            days = ["MON", "TUE", "WED", "THU", "FRI"]
            cse_sec = sec_map.get("SEC-CSE-A")
            cse_courses = [c for c in courses if c.regulation_id == 1]

            if cse_sec and cse_courses and teaching_periods:
                c_idx = 0
                for day in days:
                    for period in teaching_periods[:4]:
                        course = cse_courses[c_idx % len(cse_courses)]
                        c_idx += 1
                        room = room_by_code.get("CS-LAB-1") if "lab" in course.title.lower() else room_by_code.get("LH-101")
                        entry = TimetableEntry(
                            tenant_id=tenant_id,
                            term="2026-Odd",
                            section_id=cse_sec.id,
                            course_id=course.id,
                            faculty_id=primary_faculty.id,
                            room_id=room.id if room else None,
                            day_of_week=day,
                            period_number=period.period_number,
                            slot_type="LAB" if "lab" in course.title.lower() else "LECTURE",
                        )
                        session.add(entry)
            await session.flush()
            print(f"Generated complete timetable schedule for CSE Section A.")

        # -------------------------------------------------------------
        # 3. Attendance & Alerts
        # -------------------------------------------------------------
        print("\n--- 3. Attendance & Alerts ---")
        att_cfg = (await session.execute(
            select(AttendanceConfig).where(AttendanceConfig.tenant_id == tenant_id)
        )).scalar_one_or_none()
        if not att_cfg:
            att_cfg = AttendanceConfig(
                tenant_id=tenant_id,
                threshold_pct=75.0,
                condonation_min_pct=65.0,
            )
            session.add(att_cfg)
            await session.flush()

        existing_att_sessions = (await session.execute(
            select(AttendanceSession).where(AttendanceSession.tenant_id == tenant_id)
        )).scalars().all()

        if len(existing_att_sessions) < 5:
            print("Seeding past attendance sessions & records for Course 1 & Course 2...")
            target_courses = [c for c in courses if c.id in (1, 2, 4)]
            base_date = date.today() - timedelta(days=20)

            for crs in target_courses:
                enrolled_sids = (await session.execute(
                    select(Enrollment.student_id).where(Enrollment.tenant_id == tenant_id, Enrollment.course_id == crs.id)
                )).scalars().all()
                if not enrolled_sids:
                    continue

                for i in range(10):
                    sess_date = base_date + timedelta(days=i * 2)
                    sess = AttendanceSession(
                        tenant_id=tenant_id,
                        course_id=crs.id,
                        faculty_id=primary_faculty.id,
                        date=sess_date,
                        slot=f"Hour {((i % 4) + 1)} (09:00 - 10:00)",
                        term="2026-Odd",
                        topic=f"Lecture {i+1} on Core Curriculum Topics",
                    )
                    session.add(sess)
                    await session.flush()

                    for idx, sid in enumerate(enrolled_sids):
                        if idx >= len(enrolled_sids) - 2:
                            st = "ABSENT" if (i % 3 != 0) else "PRESENT"  # ~33% attendance (triggering alert!)
                        elif idx % 5 == 0:
                            st = "LATE" if (i % 4 == 0) else "PRESENT"
                        else:
                            st = "PRESENT" if (i % 8 != 0) else "ABSENT"  # ~88% attendance

                        rec = AttendanceRecord(
                            tenant_id=tenant_id,
                            session_id=sess.id,
                            student_id=sid,
                            status=st,
                            remarks="Flagged by biometric scanner" if st == "LATE" else None,
                        )
                        session.add(rec)
            await session.flush()
            print("Generated 30 attendance sessions with records and statutory low-attendance alerts (<75%).")

        # -------------------------------------------------------------
        # 4. LMS & Lesson Plans
        # -------------------------------------------------------------
        print("\n--- 4. LMS & Lesson Plans ---")
        existing_logs = (await session.execute(
            select(LectureDeliveryLog).where(LectureDeliveryLog.tenant_id == tenant_id)
        )).scalars().all()

        if len(existing_logs) < 5:
            print("Seeding delivered lecture logs and syllabus progress...")
            for crs in courses[:3]:
                cos = (await session.execute(
                    select(CO).where(CO.tenant_id == tenant_id, CO.course_id == crs.id).order_by(CO.code)
                )).scalars().all()
                co_ids = [c.id for c in cos] or [None]

                topics_list = [
                    (1, 1, f"Foundations of {crs.title}: Theoretical Framework", PedagogyType.CHALK_AND_TALK),
                    (2, 1, f"Core Theorems and Analytical Proofs in {crs.code}", PedagogyType.CHALK_AND_TALK),
                    (3, 1, "Benchmarking Industry Case Studies & Applications", PedagogyType.CASE_STUDY),
                    (4, 2, "Algorithmic Paradigms & Mathematical Complexity", PedagogyType.PPT_PRESENTATION),
                    (5, 2, "Interactive Problem Solving & Flipped Classroom Lab", PedagogyType.FLIPPED_CLASSROOM),
                    (6, 2, "Mid-Semester Practical Evaluation & Code Review", PedagogyType.PROBLEM_SOLVING),
                    (7, 3, "Advanced Modern Architectures & Scalability", PedagogyType.PPT_PRESENTATION),
                    (8, 3, "Capstone Milestone & Outcome Attainment Review", PedagogyType.BLENDED_LEARNING),
                ]

                log_date = date.today() - timedelta(days=25)
                for lec_no, unit, top, ped in topics_list:
                    co_choice = co_ids[(unit - 1) % len(co_ids)] if co_ids else None
                    log_date += timedelta(days=2)
                    log = LectureDeliveryLog(
                        tenant_id=tenant_id,
                        course_id=crs.id,
                        faculty_id=primary_faculty.id,
                        co_id=co_choice,
                        term="2026-Odd",
                        lecture_no=lec_no,
                        delivery_date=log_date,
                        unit=unit,
                        topic=top,
                        pedagogy=ped,
                        duration_minutes=60,
                        remarks="All learning outcomes satisfied. Excellent student engagement.",
                    )
                    session.add(log)
            await session.flush()
            print("Seeded 24 lecture delivery logs across active courses.")

        # Course Materials
        existing_mats = (await session.execute(
            select(CourseMaterial).where(CourseMaterial.tenant_id == tenant_id)
        )).scalars().all()
        if len(existing_mats) < 5:
            print("Seeding digital course materials...")
            for crs in courses[:3]:
                cos = (await session.execute(
                    select(CO).where(CO.tenant_id == tenant_id, CO.course_id == crs.id).order_by(CO.code)
                )).scalars().all()
                co_1 = cos[0].id if len(cos) > 0 else None
                co_2 = cos[1].id if len(cos) > 1 else None

                m1 = CourseMaterial(
                    tenant_id=tenant_id,
                    course_id=crs.id,
                    uploaded_by=primary_faculty.id,
                    co_id=co_1,
                    title=f"{crs.code} Complete Lecture Notes & Compendium (Units 1-3)",
                    unit=1,
                    material_type=MaterialType.LECTURE_NOTES,
                    file_url=f"/materials/{crs.code}_Lecture_Notes.pdf",
                    description="Standard institutional course handouts, lecture slides, and derivations.",
                )
                m2 = CourseMaterial(
                    tenant_id=tenant_id,
                    course_id=crs.id,
                    uploaded_by=primary_faculty.id,
                    co_id=co_2,
                    title=f"MIT OpenCourseWare Reference Video Series for {crs.title}",
                    unit=2,
                    material_type=MaterialType.VIDEO_LECTURE,
                    external_link="https://ocw.mit.edu/courses/electrical-engineering-and-computer-science/",
                    description="Curated high-impact video lectures for advanced concept clarity.",
                )
                m3 = CourseMaterial(
                    tenant_id=tenant_id,
                    course_id=crs.id,
                    uploaded_by=primary_faculty.id,
                    co_id=co_1,
                    title=f"{crs.code} Lab Worksheets & Industry Case Studies",
                    unit=1,
                    material_type=MaterialType.LAB_MANUAL,
                    file_url=f"/materials/{crs.code}_Worksheets.pdf",
                    description="Laboratory assignments with Bloom-level categorized exercises.",
                )
                session.add_all([m1, m2, m3])
            await session.flush()
            print("Seeded 9 digital course materials (PDF notes, video links, lab manuals).")

        # -------------------------------------------------------------
        # 5. Examinations & Seating
        # -------------------------------------------------------------
        print("\n--- 5. Examinations & Seating ---")
        existing_halls = (await session.execute(
            select(ExamHall).where(ExamHall.tenant_id == tenant_id)
        )).scalars().all()
        hall_map = {h.hall_code: h for h in existing_halls}

        halls_def = [
            ("EH-101", "Examination Hall 101 (Main Block)", 5, 6, 2),  # 60 seats
            ("EH-102", "Examination Hall 102 (Science Wing)", 4, 5, 2),  # 40 seats
            ("EH-201", "Examination Hall 201 (IT Block)", 5, 5, 2),    # 50 seats
        ]
        for hcode, hname, r, c, spb in halls_def:
            if hcode not in hall_map:
                h = ExamHall(
                    tenant_id=tenant_id,
                    hall_code=hcode,
                    name=hname,
                    rows=r,
                    cols=c,
                    benches_per_col=1,
                    seats_per_bench=spb,
                    total_capacity=r * c * spb,
                )
                session.add(h)
                await session.flush()
                hall_map[hcode] = h
        print(f"Verified {len(hall_map)} examination halls (Capacity: {sum(h.total_capacity for h in hall_map.values())} seats).")

        existing_exam_sess = (await session.execute(
            select(ExamSession).where(ExamSession.tenant_id == tenant_id)
        )).scalars().all()
        sess_name_map = {s.name: s for s in existing_exam_sess}

        exam_sessions_def = [
            ("Nov/Dec 2026 End-Semester Examinations — Day 1", date.today() + timedelta(days=12), "FN", "2026-2027"),
            ("Nov/Dec 2026 End-Semester Examinations — Day 2", date.today() + timedelta(days=14), "FN", "2026-2027"),
            ("Continuous Assessment Test (CAT-2) — Morning", date.today() - timedelta(days=10), "FN", "2026-2027"),
        ]
        created_sessions = []
        for sname, sdate, slot, ay in exam_sessions_def:
            if sname not in sess_name_map:
                es = ExamSession(
                    tenant_id=tenant_id,
                    name=sname,
                    session_date=sdate,
                    slot=slot,
                    academic_year=ay,
                )
                session.add(es)
                await session.flush()
                sess_name_map[sname] = es
                created_sessions.append(es)
            else:
                created_sessions.append(sess_name_map[sname])
        print(f"Verified {len(sess_name_map)} examination timetable sessions.")

        existing_papers = (await session.execute(
            select(GeneratedExamPaper).where(GeneratedExamPaper.tenant_id == tenant_id)
        )).scalars().all()

        if not existing_papers:
            print("Generating balanced exam question papers with Bloom & CO matrices...")
            for crs in courses[:2]:
                try:
                    paper = await generate_balanced_question_paper(
                        session=session,
                        tenant_id=tenant_id,
                        course_id=crs.id,
                        title=f"End Semester Examination — {crs.title}",
                        duration_minutes=180,
                        max_marks=100.0,
                        exam_session_id=created_sessions[0].id if created_sessions else None,
                    )
                    print(f"  ✓ Generated question paper for {crs.code}.")
                except Exception as e:
                    print(f"  ⚠️ Could not generate paper for {crs.code}: {e}")

        existing_seating = (await session.execute(
            select(SeatingAllocation).where(SeatingAllocation.tenant_id == tenant_id)
        )).scalars().all()

        if not existing_seating and created_sessions and hall_map:
            print("Running bipartite anti-cheating seating allocation algorithm...")
            try:
                target_sess = created_sessions[0]
                target_halls = [hall_map["EH-101"].id, hall_map["EH-102"].id]
                alloc_res = await generate_anti_cheating_seating(
                    session=session,
                    tenant_id=tenant_id,
                    exam_session_id=target_sess.id,
                    hall_ids=target_halls,
                    course_ids=[courses[0].id, courses[1].id],
                    term="2026-Odd",
                )
                print(f"  ✓ Anti-cheating seating engine executed! Response: {alloc_res.get('total_allocated', 0)} seated.")
            except Exception as e:
                print(f"  ⚠️ Could not run seating engine: {e}")

        await session.commit()
        print("\n🎉 ALL ACADEMICS & TIMETABLE DATA SEEDED AND COMMITTED SUCCESSFULLY!")


if __name__ == "__main__":
    asyncio.run(seed())
