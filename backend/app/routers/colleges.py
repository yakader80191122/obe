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
from app.tenancy import require_roles

router = APIRouter(prefix="/colleges", tags=["colleges"])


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
        await session.commit()
        await session.refresh(cfg)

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
        })
    return out


from pydantic import BaseModel, EmailStr


class PublicCollegeSignupIn(BaseModel):
    name: str
    code: str
    admin_email: EmailStr
    admin_password: str
    plan: str = "growth"


@router.post("/signup", status_code=status.HTTP_201_CREATED)
async def public_college_signup(
    body: PublicCollegeSignupIn,
    session: AsyncSession = Depends(get_session),
):
    """Self-service institution signup: creates college & bootstraps first IQAC Admin atomically."""
    dup = (await session.execute(select(User).where(User.email == body.admin_email))).scalar_one_or_none()
    if dup is not None:
        raise HTTPException(status.HTTP_409_CONFLICT, "An account with this email already exists")

    college = College(name=body.name, code=body.code.upper())
    session.add(college)
    await session.flush()

    user = User(
        email=body.admin_email,
        password_hash=hash_password(body.admin_password),
        role=Role.IQAC,
        college_id=college.id,
    )
    session.add(user)
    await session.commit()
    await session.refresh(college)
    await session.refresh(user)

    return {
        "college_id": college.id,
        "college_name": college.name,
        "college_code": college.code,
        "admin_email": user.email,
        "plan": body.plan,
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
