"""Student Information System (SIS) Router — 360° Profiles & Digital Document Vault.

Endpoints:
1. GET    /sis/requirements              - List configured required document types
2. POST   /sis/requirements              - Add/update a document checklist requirement
3. DELETE /sis/requirements/{req_id}     - Delete a requirement
4. POST   /sis/requirements/seed-defaults - Seed school/college document requirements
5. GET    /sis/compliance-summary        - Tenant-wide profile & document verification metrics + pending queue
6. GET    /sis/students/{student_id}/360 - Unified 360-degree Student Dossier (Staff or Self Student/Parent)
7. PUT    /sis/students/{student_id}/profile - Create/update StudentProfile & dynamic custom attributes
8. POST   /sis/students/{student_id}/documents/upload - Multipart PDF/image/doc upload (max 5MB)
9. POST   /sis/students/{student_id}/documents - Record external URL / reference document metadata
10. GET   /sis/documents/{doc_id}/file   - Download/stream uploaded binary document safely
11. PATCH /sis/documents/{doc_id}/verify - Verify or Reject a document with audit remarks
12. DELETE /sis/documents/{doc_id}       - Delete a student document
"""
from __future__ import annotations

from datetime import date, datetime, timezone
from typing import Any
from fastapi import APIRouter, Depends, File, Form, HTTPException, Query, Response, UploadFile, status
from pydantic import BaseModel, Field
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.auth import get_current_user
from app.db import get_session
from app.models import (
    AttendanceRecord,
    AttendanceSession,
    Course,
    Department,
    Enrollment,
    Program,
    Regulation,
    Student,
    StudentFeeLedger,
    StudentPlacementOffer,
    User,
)
from app.models.sis import StudentDocument, StudentDocumentRequirement, StudentProfile
from app.services.attendance import get_or_create_attendance_config
from app.services.institution import get_or_create_institution_config
from app.tenancy import get_tenant_id, require_owned, require_permission, scoped, user_has_permission

router = APIRouter(prefix="/sis", tags=["sis"])

_MAX_DOC_BYTES = 5 * 1024 * 1024  # 5 MB per file


DEFAULT_REQUIREMENTS_BY_TYPE: dict[str, list[dict[str, Any]]] = {
    "SCHOOL_K12": [
        {"doc_type": "PHOTO", "label": "Passport Size Photograph", "is_mandatory": True, "applicable_to": "SCHOOL_K12"},
        {"doc_type": "BIRTH_CERT", "label": "Official Birth Certificate", "is_mandatory": True, "applicable_to": "SCHOOL_K12"},
        {"doc_type": "TRANSFER_CERT", "label": "Previous School Transfer Certificate (TC)", "is_mandatory": False, "applicable_to": "SCHOOL_K12"},
        {"doc_type": "PARENT_ID", "label": "Parent / Guardian Govt ID Proof", "is_mandatory": True, "applicable_to": "SCHOOL_K12"},
        {"doc_type": "IMMUNIZATION_CERT", "label": "Medical Fitness / Immunization Record", "is_mandatory": False, "applicable_to": "SCHOOL_K12"},
    ],
    "COLLEGE_GENERIC": [
        {"doc_type": "PHOTO", "label": "Passport Size Photograph", "is_mandatory": True, "applicable_to": "ALL"},
        {"doc_type": "ID_PROOF", "label": "Aadhaar / Govt ID Proof", "is_mandatory": True, "applicable_to": "ALL"},
        {"doc_type": "MARKSHEET_10", "label": "10th / SSLC Marksheet", "is_mandatory": True, "applicable_to": "ALL"},
        {"doc_type": "MARKSHEET_12", "label": "12th / HSC / Diploma Marksheet", "is_mandatory": True, "applicable_to": "ALL"},
        {"doc_type": "TRANSFER_CERT", "label": "Transfer & Conduct Certificate (TC)", "is_mandatory": True, "applicable_to": "ALL"},
        {"doc_type": "COMMUNITY_CERT", "label": "Community / Category Certificate", "is_mandatory": False, "applicable_to": "ALL"},
        {"doc_type": "ANTI_RAGGING", "label": "Anti-Ragging Affidavit Undertaking", "is_mandatory": False, "applicable_to": "ALL"},
    ],
}


class RequirementIn(BaseModel):
    doc_type: str = Field(..., min_length=2, max_length=60)
    label: str = Field(..., min_length=2, max_length=150)
    is_mandatory: bool = True
    applicable_to: str = "ALL"


class StudentProfileIn(BaseModel):
    name: str | None = None
    email: str | None = None
    phone: str | None = None
    admission_no: str | None = None
    date_of_birth: date | None = None
    gender: str | None = None
    blood_group: str | None = None
    category_quota: str | None = None
    nationality: str | None = "Indian"
    address_line: str | None = None
    city: str | None = None
    state: str | None = None
    pincode: str | None = None
    guardian_name: str | None = None
    guardian_relation: str | None = None
    guardian_phone: str | None = None
    guardian_email: str | None = None
    emergency_contact: str | None = None
    photo_data_url: str | None = None
    academic_status: str = "ACTIVE"
    section_or_batch: str | None = None
    extra_attributes: dict[str, Any] = Field(default_factory=dict)


class DocumentMetaIn(BaseModel):
    doc_type: str = Field(..., min_length=2, max_length=60)
    title: str = Field(..., min_length=2, max_length=200)
    document_number: str | None = None
    external_url: str | None = None
    remarks: str | None = None


class DocumentVerifyIn(BaseModel):
    status: str = Field(..., description="VERIFIED | REJECTED | PENDING")
    remarks: str | None = None


def _ensure_student_read_access(user: User, student_id: int) -> None:
    """Allow staff with `sis.profiles.view`, OR Student/Parent accessing their own linked_student_id."""
    if user_has_permission(user, "sis.profiles.view"):
        return
    if user_has_permission(user, "sis.self.view"):
        linked_id = getattr(user, "_linked_student_id", None)
        if linked_id == student_id:
            return
        raise HTTPException(
            status.HTTP_403_FORBIDDEN,
            "Self-service portal accounts can only view their own linked student profile.",
        )
    raise HTTPException(status.HTTP_403_FORBIDDEN, "Missing permission to view student profile")


def _ensure_document_upload_access(user: User, student_id: int) -> None:
    if user_has_permission(user, "sis.documents.upload", "sis.profiles.edit"):
        if user_has_permission(user, "sis.profiles.view"):
            return
        # Self-service portal upload allowed ONLY on own student record
        if getattr(user, "_linked_student_id", None) == student_id:
            return
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Cannot upload documents for another student")
    raise HTTPException(status.HTTP_403_FORBIDDEN, "Missing permission to upload student documents")


def _serialize_doc(d: StudentDocument) -> dict[str, Any]:
    return {
        "id": d.id,
        "student_id": d.student_id,
        "doc_type": d.doc_type,
        "title": d.title,
        "document_number": d.document_number,
        "file_name": d.file_name,
        "mime_type": d.mime_type,
        "file_size": d.file_size,
        "has_file": bool(d.file_blob is not None),
        "external_url": d.external_url,
        "status": d.status,
        "verified_by_id": d.verified_by_id,
        "verified_at": d.verified_at.isoformat() if d.verified_at else None,
        "remarks": d.remarks,
        "created_at": d.created_at.isoformat() if d.created_at else None,
    }


def _serialize_profile(p: StudentProfile | None) -> dict[str, Any] | None:
    if p is None:
        return None
    return {
        "id": p.id,
        "student_id": p.student_id,
        "admission_no": p.admission_no,
        "date_of_birth": p.date_of_birth.isoformat() if p.date_of_birth else None,
        "gender": p.gender,
        "blood_group": p.blood_group,
        "category_quota": p.category_quota,
        "nationality": p.nationality,
        "address_line": p.address_line,
        "city": p.city,
        "state": p.state,
        "pincode": p.pincode,
        "guardian_name": p.guardian_name,
        "guardian_relation": p.guardian_relation,
        "guardian_phone": p.guardian_phone,
        "guardian_email": p.guardian_email,
        "emergency_contact": p.emergency_contact,
        "photo_data_url": p.photo_data_url,
        "academic_status": p.academic_status,
        "section_or_batch": p.section_or_batch,
        "extra_attributes": p.extra_attributes or {},
    }


@router.get("/requirements")
async def list_document_requirements(
    tenant_id: int = Depends(get_tenant_id),
    session: AsyncSession = Depends(get_session),
    _: User = Depends(require_permission("sis.profiles.view", "sis.self.view")),
):
    """List required document checklist rules configured for this institution."""
    reqs = (
        await session.execute(
            scoped(select(StudentDocumentRequirement), StudentDocumentRequirement, tenant_id)
            .order_by(StudentDocumentRequirement.id)
        )
    ).scalars().all()
    return [
        {
            "id": r.id,
            "doc_type": r.doc_type,
            "label": r.label,
            "is_mandatory": r.is_mandatory,
            "applicable_to": r.applicable_to,
        }
        for r in reqs
    ]


@router.post("/requirements", status_code=status.HTTP_201_CREATED)
async def upsert_document_requirement(
    body: RequirementIn,
    tenant_id: int = Depends(get_tenant_id),
    session: AsyncSession = Depends(get_session),
    _: User = Depends(require_permission("sis.documents.verify", "institution.config.manage")),
):
    """Add or update a required student document type."""
    code = body.doc_type.strip().upper().replace(" ", "_")
    existing = (
        await session.execute(
            scoped(select(StudentDocumentRequirement), StudentDocumentRequirement, tenant_id).where(
                StudentDocumentRequirement.doc_type == code
            )
        )
    ).scalar_one_or_none()
    if existing is None:
        existing = StudentDocumentRequirement(
            tenant_id=tenant_id,
            doc_type=code,
            label=body.label.strip(),
            is_mandatory=body.is_mandatory,
            applicable_to=body.applicable_to,
        )
        session.add(existing)
    else:
        existing.label = body.label.strip()
        existing.is_mandatory = body.is_mandatory
        existing.applicable_to = body.applicable_to

    await session.commit()
    await session.refresh(existing)
    return {
        "id": existing.id,
        "doc_type": existing.doc_type,
        "label": existing.label,
        "is_mandatory": existing.is_mandatory,
        "applicable_to": existing.applicable_to,
    }


@router.delete("/requirements/{req_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_document_requirement(
    req_id: int,
    tenant_id: int = Depends(get_tenant_id),
    session: AsyncSession = Depends(get_session),
    _: User = Depends(require_permission("sis.documents.verify", "institution.config.manage")),
):
    req = await require_owned(session, StudentDocumentRequirement, req_id, tenant_id)
    await session.delete(req)
    await session.commit()


@router.post("/requirements/seed-defaults")
async def seed_default_requirements(
    institution_type: str | None = Query(default=None),
    tenant_id: int = Depends(get_tenant_id),
    session: AsyncSession = Depends(get_session),
    _: User = Depends(require_permission("sis.documents.verify", "institution.config.manage")),
):
    """Populate standard document checklists matching School K-12 or College mode."""
    cfg = await get_or_create_institution_config(session, tenant_id)
    target_type = institution_type or cfg.institution_type
    key = "SCHOOL_K12" if target_type == "SCHOOL_K12" else "COLLEGE_GENERIC"

    existing_codes = {
        r.doc_type
        for r in (
            await session.execute(scoped(select(StudentDocumentRequirement), StudentDocumentRequirement, tenant_id))
        ).scalars().all()
    }
    created = []
    for item in DEFAULT_REQUIREMENTS_BY_TYPE[key]:
        if item["doc_type"] in existing_codes:
            continue
        req = StudentDocumentRequirement(tenant_id=tenant_id, **item)
        session.add(req)
        created.append(req)

    await session.commit()
    reqs = (
        await session.execute(
            scoped(select(StudentDocumentRequirement), StudentDocumentRequirement, tenant_id)
            .order_by(StudentDocumentRequirement.id)
        )
    ).scalars().all()
    return [
        {
            "id": r.id,
            "doc_type": r.doc_type,
            "label": r.label,
            "is_mandatory": r.is_mandatory,
            "applicable_to": r.applicable_to,
        }
        for r in reqs
    ]


@router.get("/compliance-summary")
async def get_sis_compliance_summary(
    tenant_id: int = Depends(get_tenant_id),
    session: AsyncSession = Depends(get_session),
    _: User = Depends(require_permission("sis.profiles.view")),
):
    """Overview of profile completion, verified documents, and pending verification queue."""
    students = (
        await session.execute(scoped(select(Student), Student, tenant_id).order_by(Student.roll_no))
    ).scalars().all()
    student_map = {s.id: s for s in students}
    total_students = len(students)

    profiles_count = (
        await session.execute(
            scoped(select(func.count(StudentProfile.id)), StudentProfile, tenant_id)
        )
    ).scalar_one()

    docs = (
        await session.execute(
            scoped(select(StudentDocument), StudentDocument, tenant_id).order_by(StudentDocument.id.desc())
        )
    ).scalars().all()

    pending_docs = []
    verified_count = 0
    rejected_count = 0
    for d in docs:
        if d.status == "VERIFIED":
            verified_count += 1
        elif d.status == "REJECTED":
            rejected_count += 1
        else:
            st = student_map.get(d.student_id)
            pending_docs.append({
                **_serialize_doc(d),
                "roll_no": st.roll_no if st else None,
                "student_name": st.name if st else None,
            })

    return {
        "total_students": total_students,
        "profiles_completed": profiles_count,
        "profile_completion_pct": round((profiles_count / total_students) * 100, 1) if total_students else 0.0,
        "total_documents": len(docs),
        "verified_documents": verified_count,
        "pending_documents": len(pending_docs),
        "rejected_documents": rejected_count,
        "pending_queue": pending_docs[:50],
    }


@router.get("/students/{student_id}/360")
async def get_student_360_dossier(
    student_id: int,
    tenant_id: int = Depends(get_tenant_id),
    session: AsyncSession = Depends(get_session),
    user: User = Depends(get_current_user),
):
    """Comprehensive 360° Student Dossier uniting Core OBE + Attendance + Finance + SIS Vault."""
    _ensure_student_read_access(user, student_id)

    student = await require_owned(session, Student, student_id, tenant_id)
    reg = await session.get(Regulation, student.regulation_id)
    prog = await session.get(Program, reg.program_id) if reg else None
    dept = await session.get(Department, prog.department_id) if prog else None

    profile = (
        await session.execute(
            scoped(select(StudentProfile), StudentProfile, tenant_id).where(
                StudentProfile.student_id == student_id
            )
        )
    ).scalar_one_or_none()

    docs = (
        await session.execute(
            scoped(select(StudentDocument), StudentDocument, tenant_id)
            .where(StudentDocument.student_id == student_id)
            .order_by(StudentDocument.id.desc())
        )
    ).scalars().all()

    reqs = (
        await session.execute(
            scoped(select(StudentDocumentRequirement), StudentDocumentRequirement, tenant_id)
            .order_by(StudentDocumentRequirement.id)
        )
    ).scalars().all()

    docs_by_type: dict[str, StudentDocument] = {}
    for d in docs:
        if d.doc_type not in docs_by_type:
            docs_by_type[d.doc_type] = d

    checklist = []
    mandatory_total = 0
    mandatory_verified = 0
    for req in reqs:
        matched = docs_by_type.get(req.doc_type)
        doc_status = matched.status if matched else "MISSING"
        if req.is_mandatory:
            mandatory_total += 1
            if doc_status == "VERIFIED":
                mandatory_verified += 1
        checklist.append({
            "doc_type": req.doc_type,
            "label": req.label,
            "is_mandatory": req.is_mandatory,
            "status": doc_status,
            "document": _serialize_doc(matched) if matched else None,
        })

    # Attendance summary + full Present/Absent/Course/Semester/Term register
    att_cfg = await get_or_create_attendance_config(session, tenant_id)
    att_rows = (
        await session.execute(
            select(AttendanceRecord, AttendanceSession, Course, Regulation)
            .join(AttendanceSession, AttendanceSession.id == AttendanceRecord.session_id)
            .join(Course, Course.id == AttendanceSession.course_id)
            .outerjoin(Regulation, Regulation.id == Course.regulation_id)
            .where(
                AttendanceRecord.tenant_id == tenant_id,
                AttendanceRecord.student_id == student_id,
            )
            .order_by(AttendanceSession.date.desc(), AttendanceRecord.id.desc())
        )
    ).all()

    att_total = len(att_rows)
    att_present_only = sum(1 for r, _, _, _ in att_rows if r.status == "PRESENT")
    att_absent = sum(1 for r, _, _, _ in att_rows if r.status == "ABSENT")
    att_on_duty = sum(1 for r, _, _, _ in att_rows if r.status == "ON_DUTY")
    att_late = sum(1 for r, _, _, _ in att_rows if r.status == "LATE")
    att_present = sum(1 for r, _, _, _ in att_rows if r.status in ("PRESENT", "ON_DUTY", "LATE"))
    att_pct = round((att_present / att_total) * 100, 1) if att_total > 0 else 100.0

    course_att_buckets: dict[tuple[int, str], dict[str, Any]] = {}
    att_log: list[dict[str, Any]] = []
    for rec, sess, course, c_reg in att_rows:
        sem = course.semester or 1
        year_study = (sem + 1) // 2 if sem > 0 else 1
        term_str = sess.term or "2026-Odd"
        reg_year = c_reg.year if c_reg else None
        reg_code = c_reg.code if c_reg else None

        key = (course.id, term_str)
        bucket = course_att_buckets.get(key)
        if bucket is None:
            bucket = {
                "course_id": course.id,
                "course_code": course.code,
                "course_title": course.title,
                "semester": sem,
                "year_of_study": year_study,
                "term": term_str,
                "regulation_code": reg_code,
                "regulation_year": reg_year,
                "sessions_total": 0,
                "present_count": 0,
                "absent_count": 0,
                "on_duty_count": 0,
                "late_count": 0,
                "attended_count": 0,
            }
            course_att_buckets[key] = bucket

        bucket["sessions_total"] += 1
        if rec.status == "PRESENT":
            bucket["present_count"] += 1
            bucket["attended_count"] += 1
        elif rec.status == "ON_DUTY":
            bucket["on_duty_count"] += 1
            bucket["attended_count"] += 1
        elif rec.status == "LATE":
            bucket["late_count"] += 1
            bucket["attended_count"] += 1
        elif rec.status == "ABSENT":
            bucket["absent_count"] += 1

        att_log.append({
            "id": rec.id,
            "date": sess.date.isoformat(),
            "slot": sess.slot,
            "term": term_str,
            "topic": sess.topic,
            "status": rec.status,
            "remarks": rec.remarks,
            "course_id": course.id,
            "course_code": course.code,
            "course_title": course.title,
            "semester": sem,
            "year_of_study": year_study,
            "regulation_code": reg_code,
            "regulation_year": reg_year,
        })

    att_courses = []
    for b in sorted(course_att_buckets.values(), key=lambda x: (x["term"], x["semester"], x["course_code"])):
        pct = round((b["attended_count"] / b["sessions_total"]) * 100, 1) if b["sessions_total"] > 0 else 100.0
        elig = (
            "ELIGIBLE"
            if pct >= att_cfg.threshold_pct
            else ("CONDONATION_RISK" if pct >= att_cfg.condonation_min_pct else "DETAINED")
        )
        att_courses.append({**b, "percentage": pct, "eligibility": elig})

    # Finance summary
    ledgers = (
        await session.execute(
            scoped(select(StudentFeeLedger), StudentFeeLedger, tenant_id).where(
                StudentFeeLedger.student_id == student_id
            )
        )
    ).scalars().all()
    total_due = sum(l.total_due for l in ledgers)
    total_paid = sum(l.total_paid for l in ledgers)
    total_balance = sum(l.balance for l in ledgers)

    # Enrollments & Placement summary
    enrollments_count = (
        await session.execute(
            scoped(select(func.count(Enrollment.id)), Enrollment, tenant_id).where(
                Enrollment.student_id == student_id
            )
        )
    ).scalar_one()
    offers_count = (
        await session.execute(
            scoped(select(func.count(StudentPlacementOffer.id)), StudentPlacementOffer, tenant_id).where(
                StudentPlacementOffer.student_id == student_id
            )
        )
    ).scalar_one()

    cfg = await get_or_create_institution_config(session, tenant_id)

    return {
        "student": {
            "id": student.id,
            "roll_no": student.roll_no,
            "name": student.name,
            "email": student.email,
            "phone": student.phone,
            "regulation_id": student.regulation_id,
            "regulation_code": reg.code if reg else None,
            "regulation_year": reg.year if reg else None,
            "program_name": prog.name if prog else None,
            "program_level": prog.level if prog else None,
            "department_name": dept.name if dept else None,
            "department_code": dept.code if dept else None,
        },
        "profile": _serialize_profile(profile),
        "institution_custom_fields": cfg.student_custom_fields or [],
        "terminology": cfg.terminology or {},
        "documents": [_serialize_doc(d) for d in docs],
        "checklist": checklist,
        "checklist_completion": {
            "mandatory_total": mandatory_total,
            "mandatory_verified": mandatory_verified,
            "pct": round((mandatory_verified / mandatory_total) * 100, 1) if mandatory_total else 100.0,
        },
        "campus_summary": {
            "attendance": {
                "sessions_total": att_total,
                "sessions_attended": att_present,
                "present_count": att_present_only,
                "absent_count": att_absent,
                "on_duty_count": att_on_duty,
                "late_count": att_late,
                "threshold_pct": att_cfg.threshold_pct,
                "percentage": att_pct,
                "courses": att_courses,
                "records": att_log,
            },
            "finance": {
                "total_due": total_due,
                "total_paid": total_paid,
                "balance": total_balance,
                "status": "PAID" if total_due > 0 and total_balance <= 0 else ("PARTIAL" if total_paid > 0 else ("UNPAID" if total_due > 0 else "NO_DUES")),
            },
            "enrollments_count": enrollments_count,
            "placement_offers_count": offers_count,
        },
    }


@router.put("/students/{student_id}/profile")
async def upsert_student_profile(
    student_id: int,
    body: StudentProfileIn,
    tenant_id: int = Depends(get_tenant_id),
    session: AsyncSession = Depends(get_session),
    _: User = Depends(require_permission("sis.profiles.edit")),
):
    """Create or update a student's comprehensive profile and dynamic custom metadata."""
    student = await require_owned(session, Student, student_id, tenant_id)

    if body.name is not None and body.name.strip():
        student.name = body.name.strip()
    if body.email is not None:
        student.email = body.email.strip() or None
    if body.phone is not None:
        student.phone = body.phone.strip() or None

    profile = (
        await session.execute(
            scoped(select(StudentProfile), StudentProfile, tenant_id).where(
                StudentProfile.student_id == student_id
            )
        )
    ).scalar_one_or_none()

    if profile is None:
        profile = StudentProfile(tenant_id=tenant_id, student_id=student_id)
        session.add(profile)

    profile.admission_no = body.admission_no
    profile.date_of_birth = body.date_of_birth
    profile.gender = body.gender
    profile.blood_group = body.blood_group
    profile.category_quota = body.category_quota
    profile.nationality = body.nationality
    profile.address_line = body.address_line
    profile.city = body.city
    profile.state = body.state
    profile.pincode = body.pincode
    profile.guardian_name = body.guardian_name
    profile.guardian_relation = body.guardian_relation
    profile.guardian_phone = body.guardian_phone
    profile.guardian_email = body.guardian_email
    profile.emergency_contact = body.emergency_contact
    if body.photo_data_url is not None:
        profile.photo_data_url = body.photo_data_url
    profile.academic_status = body.academic_status
    profile.section_or_batch = body.section_or_batch
    profile.extra_attributes = body.extra_attributes

    await session.commit()
    await session.refresh(profile)
    return _serialize_profile(profile)


@router.post("/students/{student_id}/documents/upload", status_code=status.HTTP_201_CREATED)
async def upload_student_document_file(
    student_id: int,
    doc_type: str = Form(...),
    title: str = Form(...),
    document_number: str | None = Form(default=None),
    remarks: str | None = Form(default=None),
    file: UploadFile = File(...),
    tenant_id: int = Depends(get_tenant_id),
    session: AsyncSession = Depends(get_session),
    user: User = Depends(get_current_user),
):
    """Upload a physical scan/PDF/image certificate (up to 5 MB) to the student document vault."""
    _ensure_document_upload_access(user, student_id)
    await require_owned(session, Student, student_id, tenant_id)

    raw = await file.read()
    if len(raw) == 0:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, "Uploaded file is empty")
    if len(raw) > _MAX_DOC_BYTES:
        raise HTTPException(status.HTTP_413_CONTENT_TOO_LARGE, "File exceeds 5 MB limit")

    doc = StudentDocument(
        tenant_id=tenant_id,
        student_id=student_id,
        doc_type=doc_type.strip().upper().replace(" ", "_"),
        title=title.strip(),
        document_number=document_number,
        file_name=file.filename or "document.bin",
        mime_type=file.content_type or "application/octet-stream",
        file_size=len(raw),
        file_blob=raw,
        status="PENDING",
        remarks=remarks,
    )
    session.add(doc)
    await session.commit()
    await session.refresh(doc)
    return _serialize_doc(doc)


@router.post("/students/{student_id}/documents", status_code=status.HTTP_201_CREATED)
async def create_student_document_meta(
    student_id: int,
    body: DocumentMetaIn,
    tenant_id: int = Depends(get_tenant_id),
    session: AsyncSession = Depends(get_session),
    user: User = Depends(get_current_user),
):
    """Create a reference-URL or digital document record without binary upload."""
    _ensure_document_upload_access(user, student_id)
    await require_owned(session, Student, student_id, tenant_id)

    doc = StudentDocument(
        tenant_id=tenant_id,
        student_id=student_id,
        doc_type=body.doc_type.strip().upper().replace(" ", "_"),
        title=body.title.strip(),
        document_number=body.document_number,
        external_url=body.external_url,
        status="PENDING",
        remarks=body.remarks,
    )
    session.add(doc)
    await session.commit()
    await session.refresh(doc)
    return _serialize_doc(doc)


@router.get("/documents/{doc_id}/file")
async def download_student_document_file(
    doc_id: int,
    tenant_id: int = Depends(get_tenant_id),
    session: AsyncSession = Depends(get_session),
    user: User = Depends(get_current_user),
) -> Response:
    """Securely stream binary document content (checks tenant + role/self ownership)."""
    doc = await require_owned(session, StudentDocument, doc_id, tenant_id)
    _ensure_student_read_access(user, doc.student_id)

    if doc.file_blob is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "No binary file attached to this document record")

    safe_name = (doc.file_name or "document").replace('"', "")
    return Response(
        content=doc.file_blob,
        media_type=doc.mime_type or "application/octet-stream",
        headers={"Content-Disposition": f'inline; filename="{safe_name}"'},
    )


@router.patch("/documents/{doc_id}/verify")
async def verify_student_document(
    doc_id: int,
    body: DocumentVerifyIn,
    tenant_id: int = Depends(get_tenant_id),
    session: AsyncSession = Depends(get_session),
    user: User = Depends(require_permission("sis.documents.verify")),
):
    """Officer verification action: VERIFIED, REJECTED, or reset to PENDING."""
    next_status = body.status.strip().upper()
    if next_status not in {"VERIFIED", "REJECTED", "PENDING"}:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, "Status must be VERIFIED, REJECTED, or PENDING")

    doc = await require_owned(session, StudentDocument, doc_id, tenant_id)
    doc.status = next_status
    doc.remarks = body.remarks
    if next_status in {"VERIFIED", "REJECTED"}:
        doc.verified_by_id = user.id
        doc.verified_at = datetime.now(timezone.utc)
    else:
        doc.verified_by_id = None
        doc.verified_at = None

    await session.commit()
    await session.refresh(doc)
    return _serialize_doc(doc)


@router.delete("/documents/{doc_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_student_document(
    doc_id: int,
    tenant_id: int = Depends(get_tenant_id),
    session: AsyncSession = Depends(get_session),
    user: User = Depends(get_current_user),
):
    doc = await require_owned(session, StudentDocument, doc_id, tenant_id)
    if not user_has_permission(user, "sis.documents.verify", "sis.profiles.edit"):
        if not (user_has_permission(user, "sis.self.view") and getattr(user, "_linked_student_id", None) == doc.student_id and doc.status != "VERIFIED"):
            raise HTTPException(status.HTTP_403_FORBIDDEN, "Insufficient permission to delete this document")
    await session.delete(doc)
    await session.commit()

