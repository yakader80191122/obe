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
from app.schemas.org import CollegeIn, CollegeOut, CollegeUpdateIn
from app.schemas.users import CollegeAdminIn, UserOut
from app.security import hash_password
from app.tenancy import require_roles

router = APIRouter(prefix="/colleges", tags=["colleges"])


@router.post("", response_model=CollegeOut, status_code=status.HTTP_201_CREATED)
async def create_college(
    body: CollegeIn,
    session: AsyncSession = Depends(get_session),
    _: object = Depends(require_roles(Role.SUPER_ADMIN)),
) -> College:
    college = College(name=body.name, code=body.code.upper())
    session.add(college)
    await session.commit()
    await session.refresh(college)
    return college


@router.get("", response_model=list[CollegeOut])
async def list_colleges(
    session: AsyncSession = Depends(get_session),
    _: object = Depends(require_roles(Role.SUPER_ADMIN)),
) -> list[dict]:
    result = await session.execute(select(College).order_by(College.id))
    colleges = result.scalars().all()
    out = []
    for c in colleges:
        admin_user = (
            await session.execute(
                select(User).where(User.college_id == c.id, User.role == Role.IQAC)
            )
        ).scalars().first()
        out.append({
            "id": c.id,
            "name": c.name,
            "code": c.code,
            "logo_url": c.logo_url,
            "primary_color": c.primary_color,
            "admin_email": admin_user.email if admin_user else None,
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

    # User uses college_id
    await session.execute(delete(User).where(User.college_id == college_id))

    await session.delete(college)
    await session.commit()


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

    await session.commit()
    await session.refresh(college)
    return college
