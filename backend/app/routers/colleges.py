from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import delete, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.db import get_session
from app.enums import Role
from app.models import (
    Assessment,
    AttainmentConfig,
    CO,
    COPOMap,
    COPSOMap,
    CQIAction,
    College,
    Course,
    CourseAssignment,
    DemoLead,
    Department,
    Enrollment,
    Mark,
    PEO,
    PO,
    POPEOMap,
    Program,
    PSO,
    Question,
    Regulation,
    Student,
    User,
)
from app.models.institution import TenantInstitutionConfig
from app.schemas.org import CollegeIn, CollegeOut, CollegeUpdateIn, InstitutionConfigUpdateIn
from app.schemas.users import CollegeAdminIn, UserOut
from app.security import hash_password
from app.services.institution import (
    ALL_MODULES,
    INSTITUTION_PRESETS,
    apply_institution_config_updates,
    get_or_create_institution_config,
    serialize_institution_config,
)
from app.services.saas import (
    compute_trial_days_left,
    get_or_create_tenant_subscription,
    record_audit_log,
)
from app.tenancy import require_roles

router = APIRouter(prefix="/colleges", tags=["colleges"])


@router.get("/branding")
async def get_public_college_branding(
    code: str | None = None,
    host: str | None = None,
    session: AsyncSession = Depends(get_session),
) -> dict:
    """Public white-label branding lookup by college code or custom subdomain host."""
    lookup_code = (code or "").strip().upper()
    if not lookup_code and host:
        clean_host = host.split(":", 1)[0].strip().lower()
        parts = [p for p in clean_host.split(".") if p]
        if len(parts) >= 3 and parts[0] not in {"www", "api", "app", "localhost"}:
            lookup_code = parts[0].upper()

    if not lookup_code:
        return {"matched": False, "brand_name": "CampusPulse", "primary_color": "#423A8E", "logo_url": None}

    c = (await session.execute(select(College).where(College.code == lookup_code))).scalar_one_or_none()
    if c is None:
        return {"matched": False, "brand_name": "CampusPulse", "primary_color": "#423A8E", "logo_url": None}

    cfg = (
        await session.execute(select(TenantInstitutionConfig).where(TenantInstitutionConfig.tenant_id == c.id))
    ).scalar_one_or_none()
    return {
        "matched": True,
        "college_id": c.id,
        "code": c.code,
        "brand_name": c.name,
        "logo_url": c.logo_url,
        "primary_color": c.primary_color or "#423A8E",
        "institution_type": cfg.institution_type if cfg else "ENGINEERING_TECH",
    }


@router.post("", response_model=CollegeOut, status_code=status.HTTP_201_CREATED)
async def create_college(
    body: CollegeIn,
    session: AsyncSession = Depends(get_session),
    _: object = Depends(require_roles(Role.SUPER_ADMIN)),
) -> dict:
    if body.institution_type is not None and body.institution_type not in INSTITUTION_PRESETS:
        raise HTTPException(
            status.HTTP_422_UNPROCESSABLE_CONTENT,
            f"Invalid institution_type. Expected one of: {', '.join(INSTITUTION_PRESETS)}",
        )

    college = College(
        name=body.name,
        code=body.code.upper(),
        logo_url=body.logo_url,
        primary_color=body.primary_color,
        vision=body.vision,
        mission=body.mission,
    )
    session.add(college)
    await session.flush()

    cfg = await get_or_create_institution_config(session, college.id)
    if body.institution_type is not None or body.enabled_modules is not None:
        apply_institution_config_updates(
            cfg,
            institution_type=body.institution_type or cfg.institution_type,
            apply_preset_defaults=body.apply_preset_defaults and body.institution_type is not None,
            enabled_modules=body.enabled_modules,
        )
    sub, plan = await get_or_create_tenant_subscription(
        session, college.id, plan_key=body.plan, status_val="TRIAL", commit=False
    )
    await record_audit_log(
        session,
        action="CREATE_COLLEGE_TENANT",
        entity_type="college",
        entity_id=college.id,
        college_id=college.id,
        severity="INFO",
        details=f"Onboarded {college.name} ({college.code})",
    )
    await session.commit()
    await session.refresh(cfg)
    await session.refresh(sub)

    return {
        "id": college.id,
        "name": college.name,
        "code": college.code,
        "logo_url": college.logo_url,
        "primary_color": college.primary_color,
        "vision": college.vision,
        "mission": college.mission,
        "admin_email": None,
        "institution_type": cfg.institution_type,
        "enabled_modules": cfg.enabled_modules,
        "plan_code": plan.code,
        "plan_name": plan.name,
        "subscription_status": sub.status,
        "trial_days_left": compute_trial_days_left(sub),
    }


@router.get("", response_model=list[CollegeOut])
async def list_colleges(
    session: AsyncSession = Depends(get_session),
    _: object = Depends(require_roles(Role.SUPER_ADMIN)),
) -> list[dict]:
    result = await session.execute(select(College).order_by(College.id))
    colleges = result.scalars().all()
    cfg_rows = (await session.execute(select(TenantInstitutionConfig))).scalars().all()
    cfg_by_tenant = {cfg.tenant_id: cfg for cfg in cfg_rows}
    out = []
    for c in colleges:
        admin_user = (
            await session.execute(
                select(User).where(User.college_id == c.id, User.role == Role.IQAC)
            )
        ).scalars().first()
        cfg = cfg_by_tenant.get(c.id)
        sub, plan = await get_or_create_tenant_subscription(session, c.id, commit=False)
        out.append({
            "id": c.id,
            "name": c.name,
            "code": c.code,
            "logo_url": c.logo_url,
            "primary_color": c.primary_color,
            "vision": c.vision,
            "mission": c.mission,
            "admin_email": admin_user.email if admin_user else None,
            "institution_type": cfg.institution_type if cfg else "ENGINEERING_TECH",
            "enabled_modules": cfg.enabled_modules if cfg else dict(ALL_MODULES),
            "plan_code": plan.code,
            "plan_name": plan.name,
            "subscription_status": sub.status,
            "trial_days_left": compute_trial_days_left(sub),
        })
    await session.commit()
    return out


from pydantic import BaseModel, EmailStr, Field


class PublicCollegeSignupIn(BaseModel):
    name: str
    code: str
    admin_email: EmailStr
    admin_password: str
    plan: str = "growth"
    institution_type: str = "ENGINEERING_TECH"


class DemoLeadIn(BaseModel):
    institution_name: str = Field(min_length=2, max_length=200)
    contact_name: str = Field(min_length=2, max_length=150)
    email: EmailStr
    phone: str | None = Field(default=None, max_length=40)
    institution_type: str = "ENGINEERING_TECH"
    student_count_band: str | None = Field(default=None, max_length=60)
    message: str | None = Field(default=None, max_length=2000)


class DemoLeadStatusPatchIn(BaseModel):
    status: str = Field(pattern="^(NEW|CONTACTED|CONVERTED|ARCHIVED)$")


@router.post("/demo-request", status_code=status.HTTP_201_CREATED)
async def submit_demo_request(
    body: DemoLeadIn,
    session: AsyncSession = Depends(get_session),
) -> dict:
    """Public landing-page demo inquiry stored for Super Admin sales follow-up."""
    inst_type = body.institution_type if body.institution_type in INSTITUTION_PRESETS else "ENGINEERING_TECH"
    lead = DemoLead(
        institution_name=body.institution_name.strip(),
        contact_name=body.contact_name.strip(),
        email=str(body.email).strip().lower(),
        phone=body.phone.strip() if body.phone else None,
        institution_type=inst_type,
        student_count_band=body.student_count_band.strip() if body.student_count_band else None,
        message=body.message.strip() if body.message else None,
        status="NEW",
    )
    session.add(lead)
    await session.commit()
    await session.refresh(lead)
    return {
        "id": lead.id,
        "status": lead.status,
        "institution_name": lead.institution_name,
        "message": "Demo request received. Our onboarding team will contact you shortly.",
    }


@router.get("/demo-leads")
async def list_demo_leads(
    session: AsyncSession = Depends(get_session),
    _: object = Depends(require_roles(Role.SUPER_ADMIN)),
) -> list[dict]:
    rows = (await session.execute(select(DemoLead).order_by(DemoLead.created_at.desc(), DemoLead.id.desc()))).scalars().all()
    return [
        {
            "id": r.id,
            "institution_name": r.institution_name,
            "contact_name": r.contact_name,
            "email": r.email,
            "phone": r.phone,
            "institution_type": r.institution_type,
            "student_count_band": r.student_count_band,
            "message": r.message,
            "status": r.status,
            "created_at": r.created_at.isoformat() if r.created_at else None,
        }
        for r in rows
    ]


@router.patch("/demo-leads/{lead_id}")
async def update_demo_lead_status(
    lead_id: int,
    body: DemoLeadStatusPatchIn,
    session: AsyncSession = Depends(get_session),
    _: object = Depends(require_roles(Role.SUPER_ADMIN)),
) -> dict:
    lead = await session.get(DemoLead, lead_id)
    if lead is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Demo lead not found")
    lead.status = body.status
    await record_audit_log(
        session,
        action="DEMO_LEAD_TRIAGED",
        entity_type="demo_lead",
        entity_id=lead.id,
        severity="INFO",
        details=f"{lead.institution_name} -> {lead.status}",
    )
    await session.commit()
    await session.refresh(lead)
    return {"id": lead.id, "status": lead.status}


@router.post("/signup", status_code=status.HTTP_201_CREATED)
async def public_college_signup(
    body: PublicCollegeSignupIn,
    session: AsyncSession = Depends(get_session),
):
    """Self-service institution signup: creates college, configures institution mode, and bootstraps IQAC Admin."""
    if body.institution_type not in INSTITUTION_PRESETS:
        raise HTTPException(
            status.HTTP_422_UNPROCESSABLE_CONTENT,
            f"Invalid institution_type. Expected one of: {', '.join(INSTITUTION_PRESETS)}",
        )
    dup = (await session.execute(select(User).where(User.email == body.admin_email))).scalar_one_or_none()
    if dup is not None:
        raise HTTPException(status.HTTP_409_CONFLICT, "An account with this email already exists")

    college = College(name=body.name.strip(), code=body.code.strip().upper())
    session.add(college)
    await session.flush()

    cfg = await get_or_create_institution_config(session, college.id)
    apply_institution_config_updates(
        cfg,
        institution_type=body.institution_type,
        apply_preset_defaults=True,
    )

    user = User(
        email=str(body.admin_email).strip().lower(),
        password_hash=hash_password(body.admin_password),
        role=Role.IQAC,
        college_id=college.id,
    )
    session.add(user)
    sub, plan = await get_or_create_tenant_subscription(
        session, college.id, plan_key=body.plan, status_val="TRIAL", commit=False
    )
    await record_audit_log(
        session,
        action="SELF_SERVICE_SIGNUP",
        entity_type="college",
        entity_id=college.id,
        actor_email=user.email,
        college_id=college.id,
        severity="INFO",
        details=f"{college.name} ({plan.name}, {cfg.institution_type})",
    )
    await session.commit()
    await session.refresh(college)
    await session.refresh(user)
    await session.refresh(sub)

    return {
        "college_id": college.id,
        "college_name": college.name,
        "college_code": college.code,
        "admin_email": user.email,
        "plan": plan.code,
        "plan_name": plan.name,
        "subscription_status": sub.status,
        "trial_days_left": compute_trial_days_left(sub),
        "institution_type": cfg.institution_type,
        "status": "active",
    }


@router.post("/{college_id}/admin", response_model=UserOut, status_code=status.HTTP_201_CREATED)
async def create_college_admin(
    college_id: int,
    body: CollegeAdminIn,
    session: AsyncSession = Depends(get_session),
    _: object = Depends(require_roles(Role.SUPER_ADMIN)),
) -> User:
    college = await session.get(College, college_id)
    if college is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "College not found")
    dup = (await session.execute(select(User).where(User.email == body.email))).scalar_one_or_none()
    if dup is not None:
        if dup.college_id == college_id:
            dup.password_hash = hash_password(body.password)
            await session.commit()
            await session.refresh(dup)
            return dup
        raise HTTPException(status.HTTP_409_CONFLICT, "Email already exists")
    user = User(
        email=body.email,
        password_hash=hash_password(body.password),
        role=Role.IQAC,
        college_id=college_id,
    )
    session.add(user)
    await session.commit()
    await session.refresh(user)
    return user


@router.delete("/{college_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_college(
    college_id: int,
    session: AsyncSession = Depends(get_session),
    _: object = Depends(require_roles(Role.SUPER_ADMIN)),
) -> None:
    college = await session.get(College, college_id)
    if college is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "College not found")

    # Clean delete of all tenant records using tenant_id (from TenantMixin) and User.college_id
    await session.execute(delete(Mark).where(Mark.tenant_id == college_id))
    await session.execute(delete(Question).where(Question.tenant_id == college_id))
    await session.execute(delete(Assessment).where(Assessment.tenant_id == college_id))
    await session.execute(delete(Enrollment).where(Enrollment.tenant_id == college_id))
    await session.execute(delete(Student).where(Student.tenant_id == college_id))
    await session.execute(delete(CourseAssignment).where(CourseAssignment.tenant_id == college_id))
    await session.execute(delete(CQIAction).where(CQIAction.tenant_id == college_id))
    await session.execute(delete(COPOMap).where(COPOMap.tenant_id == college_id))
    await session.execute(delete(COPSOMap).where(COPSOMap.tenant_id == college_id))
    await session.execute(delete(CO).where(CO.tenant_id == college_id))
    await session.execute(delete(POPEOMap).where(POPEOMap.tenant_id == college_id))
    await session.execute(delete(PEO).where(PEO.tenant_id == college_id))
    await session.execute(delete(PO).where(PO.tenant_id == college_id))
    await session.execute(delete(PSO).where(PSO.tenant_id == college_id))
    await session.execute(delete(AttainmentConfig).where(AttainmentConfig.tenant_id == college_id))
    await session.execute(delete(Course).where(Course.tenant_id == college_id))
    await session.execute(delete(Regulation).where(Regulation.tenant_id == college_id))
    await session.execute(delete(Program).where(Program.tenant_id == college_id))
    await session.execute(delete(Department).where(Department.tenant_id == college_id))
    await session.execute(delete(TenantInstitutionConfig).where(TenantInstitutionConfig.tenant_id == college_id))

    # User uses college_id
    await session.execute(delete(User).where(User.college_id == college_id))

    await session.delete(college)
    await session.commit()


@router.get("/{college_id}/config")
async def get_college_config(
    college_id: int,
    session: AsyncSession = Depends(get_session),
    _: object = Depends(require_roles(Role.SUPER_ADMIN)),
) -> dict:
    """Super Admin fetches a college tenant's institution mode and licensed modules."""
    if await session.get(College, college_id) is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "College not found")
    cfg = await get_or_create_institution_config(session, college_id)
    return serialize_institution_config(cfg)


@router.put("/{college_id}/config")
async def update_college_config(
    college_id: int,
    body: InstitutionConfigUpdateIn,
    session: AsyncSession = Depends(get_session),
    _: object = Depends(require_roles(Role.SUPER_ADMIN)),
) -> dict:
    """Super Admin updates a college tenant's institution mode, presets, and licensed modules."""
    if await session.get(College, college_id) is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "College not found")
    cfg = await get_or_create_institution_config(session, college_id)
    try:
        apply_institution_config_updates(
            cfg,
            institution_type=body.institution_type,
            apply_preset_defaults=body.apply_preset_defaults,
            terminology=body.terminology,
            enabled_modules=body.enabled_modules,
            student_custom_fields=body.student_custom_fields,
            portal_settings=body.portal_settings,
        )
    except ValueError as exc:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, str(exc)) from exc

    await session.commit()
    await session.refresh(cfg)
    return serialize_institution_config(cfg)


@router.patch("/{college_id}", response_model=CollegeOut)
async def update_college(
    college_id: int,
    body: CollegeUpdateIn,
    session: AsyncSession = Depends(get_session),
    user: User = Depends(require_roles(Role.SUPER_ADMIN, Role.IQAC)),
) -> College:
    if user.role != Role.SUPER_ADMIN and user.college_id != college_id:
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Cross-tenant access forbidden")
    
    college = await session.get(College, college_id)
    if college is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "College not found")

    if body.name is not None:
        college.name = body.name
    if body.code is not None:
        college.code = body.code.upper()
    if body.logo_url is not None:
        college.logo_url = body.logo_url
    if body.primary_color is not None:
        college.primary_color = body.primary_color
    if body.vision is not None:
        college.vision = body.vision
    if body.mission is not None:
        college.mission = body.mission

    await session.commit()
    await session.refresh(college)
    return college
