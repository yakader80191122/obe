import re
from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, Field
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.db import get_session
from app.enums import ApprovalState, Role
from app.models import ApprovalWorkflow, College, Regulation, Student, TenantRole, User, UserRoleAssignment
from app.schemas.assessment import StudentIn, StudentOut
from app.security import hash_password
from app.services.institution import get_or_create_institution_config, seed_recommended_roles
from app.services.saas import record_audit_log
from app.services.workflow import get_or_create_workflow
from app.tenancy import get_tenant_id, require_owned, require_permission, require_roles, scoped

router = APIRouter(tags=["students"])
_staff = require_roles(Role.IQAC, Role.HOD, Role.FACULTY, Role.MODULE_COORDINATOR, Role.BOS)


async def _enrich_students_with_workflow(session: AsyncSession, students: list[Student], tenant_id: int) -> list[StudentOut]:
    if not students:
        return []
    s_ids = [s.id for s in students]
    wf_stmt = (
        scoped(select(ApprovalWorkflow), ApprovalWorkflow, tenant_id)
        .where(ApprovalWorkflow.entity_type == "student", ApprovalWorkflow.entity_id.in_(s_ids))
    )
    workflows = (await session.execute(wf_stmt)).scalars().all()
    wf_map = {wf.entity_id: wf.current_state.value for wf in workflows}

    out = []
    for s in students:
        status_val = wf_map.get(s.id, ApprovalState.BOS_APPROVED.value)
        out.append(
            StudentOut(
                id=s.id,
                regulation_id=s.regulation_id,
                roll_no=s.roll_no,
                name=s.name,
                email=s.email,
                phone=s.phone,
                approval_status=status_val,
            )
        )
    return out


@router.post("/regulations/{regulation_id}/students", response_model=StudentOut,
             status_code=status.HTTP_201_CREATED)
async def create_student(regulation_id: int, body: StudentIn,
                         tenant_id: int = Depends(get_tenant_id),
                         session: AsyncSession = Depends(get_session),
                         user: User = Depends(_staff)) -> StudentOut:
    await require_owned(session, Regulation, regulation_id, tenant_id)
    student = Student(
        regulation_id=regulation_id,
        roll_no=body.roll_no,
        name=body.name,
        email=body.email,
        phone=body.phone,
        tenant_id=tenant_id,
    )
    session.add(student)
    await session.commit()
    await session.refresh(student)

    # Role-based workflow state: Faculty submission goes to SUBMITTED; HOD/IQAC is auto-approved
    initial_state = ApprovalState.SUBMITTED if user.role == Role.FACULTY else ApprovalState.BOS_APPROVED
    await get_or_create_workflow(
        session,
        tenant_id=tenant_id,
        entity_type="student",
        entity_id=student.id,
        default_state=initial_state,
    )

    return StudentOut(
        id=student.id,
        regulation_id=student.regulation_id,
        roll_no=student.roll_no,
        name=student.name,
        email=student.email,
        phone=student.phone,
        approval_status=initial_state.value,
    )


@router.post("/regulations/{regulation_id}/students/bulk", response_model=list[StudentOut],
             status_code=status.HTTP_201_CREATED)
async def bulk_create_students(regulation_id: int, body: list[StudentIn],
                               tenant_id: int = Depends(get_tenant_id),
                               session: AsyncSession = Depends(get_session),
                               user: User = Depends(_staff)) -> list[StudentOut]:
    await require_owned(session, Regulation, regulation_id, tenant_id)
    initial_state = ApprovalState.SUBMITTED if user.role == Role.FACULTY else ApprovalState.BOS_APPROVED

    created = []
    for s_data in body:
        student = Student(
            regulation_id=regulation_id,
            roll_no=s_data.roll_no,
            name=s_data.name,
            email=s_data.email,
            phone=s_data.phone,
            tenant_id=tenant_id,
        )
        session.add(student)
        created.append(student)

    await session.commit()

    out = []
    for s in created:
        await session.refresh(s)
        await get_or_create_workflow(
            session,
            tenant_id=tenant_id,
            entity_type="student",
            entity_id=s.id,
            default_state=initial_state,
        )
        out.append(
            StudentOut(
                id=s.id,
                regulation_id=s.regulation_id,
                roll_no=s.roll_no,
                name=s.name,
                email=s.email,
                phone=s.phone,
                approval_status=initial_state.value,
            )
        )
    return out


@router.get("/regulations/{regulation_id}/students", response_model=list[StudentOut])
async def list_students(regulation_id: int,
                        tenant_id: int = Depends(get_tenant_id),
                        session: AsyncSession = Depends(get_session),
                        _: object = Depends(_staff)) -> list[StudentOut]:
    stmt = (scoped(select(Student), Student, tenant_id)
            .where(Student.regulation_id == regulation_id).order_by(Student.roll_no))
    students = list((await session.execute(stmt)).scalars().all())
    return await _enrich_students_with_workflow(session, students, tenant_id)


@router.get("/students", response_model=list[StudentOut])
async def list_all_students(
    search: str | None = None,
    tenant_id: int = Depends(get_tenant_id),
    session: AsyncSession = Depends(get_session),
    _: object = Depends(require_roles(Role.IQAC, Role.HOD, Role.FACULTY, Role.MODULE_COORDINATOR, Role.BOS, perm="sis.profiles.view")),
) -> list[StudentOut]:
    stmt = scoped(select(Student), Student, tenant_id)
    if search:
        stmt = stmt.where(Student.roll_no.ilike(f"%{search}%") | Student.name.ilike(f"%{search}%"))
    stmt = stmt.order_by(Student.roll_no)
    students = list((await session.execute(stmt)).scalars().all())
    return await _enrich_students_with_workflow(session, students, tenant_id)


@router.get("/org/programs/{program_id}/active-roster")
async def get_active_roster(program_id: int,
                            term: str | None = None,
                            tenant_id: int = Depends(get_tenant_id),
                            session: AsyncSession = Depends(get_session),
                            _: object = Depends(_staff)):
    from app.models import Course, Enrollment
    
    regs = (await session.execute(
        scoped(select(Regulation), Regulation, tenant_id)
        .where(Regulation.program_id == program_id)
    )).scalars().all()
    
    reg_ids = [r.id for r in regs]
    if not reg_ids:
        return []
        
    students = (await session.execute(
        scoped(select(Student), Student, tenant_id)
        .where(Student.regulation_id.in_(reg_ids))
        .order_by(Student.roll_no)
    )).scalars().all()
    
    enroll_stmt = scoped(select(Enrollment), Enrollment, tenant_id)
    if term:
        enroll_stmt = enroll_stmt.where(Enrollment.term == term)
    enrollments = (await session.execute(enroll_stmt)).scalars().all()
    
    student_enrollments = {}
    for e in enrollments:
        student_enrollments.setdefault(e.student_id, []).append(e.course_id)
        
    courses = (await session.execute(
        scoped(select(Course), Course, tenant_id)
        .where(Course.regulation_id.in_(reg_ids))
    )).scalars().all()
    
    course_semesters = {c.id: c.semester for c in courses}
    
    wf_stmt = (
        scoped(select(ApprovalWorkflow), ApprovalWorkflow, tenant_id)
        .where(ApprovalWorkflow.entity_type == "student", ApprovalWorkflow.entity_id.in_([s.id for s in students]))
    )
    workflows = (await session.execute(wf_stmt)).scalars().all()
    wf_map = {wf.entity_id: wf.current_state.value for wf in workflows}

    out = []
    for s in students:
        enrolled_courses = student_enrollments.get(s.id, [])
        student_sems = sorted(list(set(
            course_semesters[c_id]
            for c_id in enrolled_courses
            if course_semesters.get(c_id) is not None
        )))
        active_sem = student_sems[-1] if student_sems else None
        past_sems = [sem for sem in student_sems if sem < active_sem] if active_sem else []
        
        reg_year = next((r.year for r in regs if r.id == s.regulation_id), None)
        b_year = reg_year
        if s.roll_no and len(s.roll_no) >= 2 and s.roll_no[:2].isdigit():
            b_year = 2000 + int(s.roll_no[:2])

        out.append({
            "id": s.id,
            "roll_no": s.roll_no,
            "name": s.name,
            "email": s.email or f"{s.roll_no.lower()}@crescent.edu",
            "phone": s.phone or "+91 98765 43210",
            "regulation_id": s.regulation_id,
            "active_semester": active_sem,
            "past_semesters": past_sems,
            "enrolled_course_ids": enrolled_courses,
            "batch_year": b_year,
            "approval_status": wf_map.get(s.id, "approved"),
        })
        
    return out


class ProvisionStudentLoginsIn(BaseModel):
    student_ids: list[int] | None = None
    default_password: str = Field(default="welcome123", min_length=6, max_length=128)
    email_domain: str | None = Field(default=None, max_length=120)


@router.post("/students/provision-logins")
async def provision_student_logins(
    body: ProvisionStudentLoginsIn,
    tenant_id: int = Depends(get_tenant_id),
    session: AsyncSession = Depends(get_session),
    _: User = Depends(require_permission("institution.roles.manage", "sis.profiles.edit", "admissions.import.manage")),
) -> dict:
    """Create or link STUDENT_PORTAL logins in bulk using student emails (or roll-number fallback)."""
    college = await session.get(College, tenant_id)
    fallback_domain = (
        body.email_domain.strip().lower().lstrip("@")
        if body.email_domain and body.email_domain.strip()
        else (f"{re.sub(r'[^a-z0-9]', '', college.code.lower())}.edu" if college else "campus.edu")
    )

    cfg = await get_or_create_institution_config(session, tenant_id)
    seeded_roles = await seed_recommended_roles(session, tenant_id, cfg.institution_type)
    student_portal_role = next((r for r in seeded_roles if r.code == "STUDENT_PORTAL"), None)
    if student_portal_role is None:
        student_portal_role = (
            await session.execute(
                scoped(select(TenantRole), TenantRole, tenant_id).where(TenantRole.code == "STUDENT_PORTAL")
            )
        ).scalar_one_or_none()
    if student_portal_role is None:
        raise HTTPException(status.HTTP_500_INTERNAL_SERVER_ERROR, "STUDENT_PORTAL role preset unavailable")

    stmt = scoped(select(Student), Student, tenant_id).order_by(Student.roll_no)
    if body.student_ids:
        stmt = stmt.where(Student.id.in_(body.student_ids))
    students = list((await session.execute(stmt)).scalars().all())
    if not students:
        return {
            "created": 0,
            "linked": 0,
            "already_provisioned": 0,
            "skipped_count": 0,
            "default_email_domain": fallback_domain,
            "skipped": [],
            "credentials": [],
        }

    existing_assignments = (
        await session.execute(
            scoped(select(UserRoleAssignment), UserRoleAssignment, tenant_id).where(
                UserRoleAssignment.linked_student_id.is_not(None)
            )
        )
    ).scalars().all()
    linked_user_id_by_student = {
        a.linked_student_id: a.user_id for a in existing_assignments if a.linked_student_id is not None
    }
    linked_users = {}
    if linked_user_id_by_student:
        u_rows = (
            await session.execute(select(User).where(User.id.in_(list(linked_user_id_by_student.values()))))
        ).scalars().all()
        linked_users = {u.id: u for u in u_rows}

    candidate_emails = set()
    computed_email_by_student: dict[int, str] = {}
    for s in students:
        if s.email and s.email.strip():
            em = s.email.strip().lower()
        else:
            slug = re.sub(r"[^a-z0-9._-]", "", s.roll_no.strip().lower()) or f"student{s.id}"
            em = f"{slug}@{fallback_domain}"
        computed_email_by_student[s.id] = em
        candidate_emails.add(em)

    existing_users_by_email: dict[str, User] = {}
    if candidate_emails:
        u_matches = (
            await session.execute(select(User).where(func.lower(User.email).in_(list(candidate_emails))))
        ).scalars().all()
        existing_users_by_email = {u.email.lower(): u for u in u_matches}

    existing_assignments_by_user = {a.user_id: a for a in existing_assignments}

    pwd_hash = hash_password(body.default_password)
    created = 0
    linked = 0
    already_provisioned = 0
    skipped: list[dict] = []
    credentials: list[dict] = []

    for s in students:
        if s.id in linked_user_id_by_student:
            already_provisioned += 1
            existing_u = linked_users.get(linked_user_id_by_student[s.id])
            credentials.append({
                "student_id": s.id,
                "roll_no": s.roll_no,
                "name": s.name,
                "email": existing_u.email if existing_u else computed_email_by_student[s.id],
                "status": "ALREADY_ACTIVE",
            })
            continue

        login_email = computed_email_by_student[s.id]
        matched_user = existing_users_by_email.get(login_email)
        if matched_user is not None:
            if matched_user.college_id != tenant_id or matched_user.role != Role.FACULTY or matched_user.id in existing_assignments_by_user:
                skipped.append({
                    "student_id": s.id,
                    "roll_no": s.roll_no,
                    "name": s.name,
                    "email": login_email,
                    "reason": "Email already assigned to another account",
                })
                continue

            if not s.email:
                s.email = login_email
            session.add(
                UserRoleAssignment(
                    tenant_id=tenant_id,
                    user_id=matched_user.id,
                    tenant_role_id=student_portal_role.id,
                    linked_student_id=s.id,
                )
            )
            linked += 1
            credentials.append({
                "student_id": s.id,
                "roll_no": s.roll_no,
                "name": s.name,
                "email": login_email,
                "status": "LINKED_EXISTING",
            })
            continue

        if not s.email:
            s.email = login_email

        new_user = User(
            email=login_email,
            password_hash=pwd_hash,
            role=Role.FACULTY,
            college_id=tenant_id,
            is_active=True,
            full_name=s.name,
            phone=s.phone,
        )
        session.add(new_user)
        await session.flush()

        existing_users_by_email[login_email] = new_user
        assignment = UserRoleAssignment(
            tenant_id=tenant_id,
            user_id=new_user.id,
            tenant_role_id=student_portal_role.id,
            linked_student_id=s.id,
        )
        session.add(assignment)
        existing_assignments_by_user[new_user.id] = assignment
        created += 1
        credentials.append({
            "student_id": s.id,
            "roll_no": s.roll_no,
            "name": s.name,
            "email": login_email,
            "status": "CREATED",
        })

    await record_audit_log(
        session,
        action="PROVISION_STUDENT_LOGINS",
        entity_type="students",
        college_id=tenant_id,
        severity="INFO",
        details=f"created={created}, linked={linked}, already_provisioned={already_provisioned}",
    )
    await session.commit()
    return {
        "created": created,
        "linked": linked,
        "already_provisioned": already_provisioned,
        "skipped_count": len(skipped),
        "default_email_domain": fallback_domain,
        "skipped": skipped,
        "credentials": credentials,
    }

