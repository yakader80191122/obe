import pytest
from sqlalchemy.exc import IntegrityError

from app.enums import CoursePart, Role
from app.models import CourseAssignment, Course, User


@pytest.mark.asyncio
async def test_user_is_active_defaults_true(session_factory, seed):
    async with session_factory() as s:
        u = User(email="x@alpha.edu", password_hash="h", role=Role.FACULTY,
                 college_id=seed["c1"])
        s.add(u)
        await s.commit()
        await s.refresh(u)
    assert u.is_active is True


@pytest.mark.asyncio
async def test_course_assignment_unique(session_factory, reg1):
    tid = reg1["tenant"]
    async with session_factory() as s:
        c = Course(regulation_id=reg1["regulation"], code="CS1", title="x", credits=4,
                   part=CoursePart.PART_III, semester=1, tenant_id=tid)
        u = User(email="f@alpha.edu", password_hash="h", role=Role.FACULTY, college_id=tid)
        s.add_all([c, u])
        await s.flush()
        s.add(CourseAssignment(user_id=u.id, course_id=c.id, tenant_id=tid))
        await s.commit()
        cid, uid = c.id, u.id
    with pytest.raises(IntegrityError):
        async with session_factory() as s:
            s.add(CourseAssignment(user_id=uid, course_id=cid, tenant_id=tid))
            await s.commit()
