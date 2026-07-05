import pytest_asyncio
from httpx import ASGITransport, AsyncClient
from sqlalchemy.ext.asyncio import async_sessionmaker, create_async_engine

from app.db import get_session
from app.enums import Role
from app.main import create_app
from app.models import Base, CO, College, Course, Department, PO, Program, Regulation, User
from app.security import hash_password

TEST_URL = "sqlite+aiosqlite:///file::memory:?cache=shared&uri=true"


@pytest_asyncio.fixture
async def db_engine():
    engine = create_async_engine(TEST_URL)
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)
    yield engine
    await engine.dispose()


@pytest_asyncio.fixture
async def session_factory(db_engine):
    return async_sessionmaker(db_engine, expire_on_commit=False)


@pytest_asyncio.fixture
async def app_with_db(session_factory):
    app = create_app()

    async def _override():
        async with session_factory() as s:
            yield s

    app.dependency_overrides[get_session] = _override
    return app


@pytest_asyncio.fixture
async def client(app_with_db):
    transport = ASGITransport(app=app_with_db)
    async with AsyncClient(transport=transport, base_url="http://test") as c:
        yield c


@pytest_asyncio.fixture
async def seed(session_factory):
    """Create two colleges and one user per role; returns handy ids."""
    async with session_factory() as s:
        c1 = College(name="Alpha College", code="ALPHA")
        c2 = College(name="Beta College", code="BETA")
        s.add_all([c1, c2])
        await s.flush()
        admin = User(email="admin@obe.io", password_hash=hash_password("pw"),
                     role=Role.SUPER_ADMIN, college_id=None)
        iqac1 = User(email="iqac@alpha.edu", password_hash=hash_password("pw"),
                     role=Role.IQAC, college_id=c1.id)
        iqac2 = User(email="iqac@beta.edu", password_hash=hash_password("pw"),
                     role=Role.IQAC, college_id=c2.id)
        s.add_all([admin, iqac1, iqac2])
        await s.commit()
        return {"c1": c1.id, "c2": c2.id,
                "admin": "admin@obe.io", "iqac1": "iqac@alpha.edu",
                "iqac2": "iqac@beta.edu", "pw": "pw"}


async def login(client, email, password="pw"):
    resp = await client.post("/auth/login", json={"email": email, "password": password})
    assert resp.status_code == 200, resp.text
    return resp


@pytest_asyncio.fixture
async def reg1(session_factory, seed):
    """A Department→Program→Regulation chain under college 1 (Alpha). Returns ids."""
    async with session_factory() as s:
        dept = Department(name="CS", code="CS", tenant_id=seed["c1"])
        s.add(dept)
        await s.flush()
        prog = Program(name="B.Sc CS", department_id=dept.id, tenant_id=seed["c1"])
        s.add(prog)
        await s.flush()
        reg = Regulation(program_id=prog.id, code="RCS2024", year=2024, tenant_id=seed["c1"])
        s.add(reg)
        await s.commit()
        return {"tenant": seed["c1"], "department": dept.id,
                "program": prog.id, "regulation": reg.id}


@pytest_asyncio.fixture
async def course1(session_factory, reg1):
    """A Course + one CO + one PO under reg1 (college 1). Returns ids."""
    from app.enums import Bloom, CoursePart
    async with session_factory() as s:
        course = Course(regulation_id=reg1["regulation"], code="CS101", title="Prog I",
                        credits=4, part=CoursePart.PART_III, semester=1,
                        tenant_id=reg1["tenant"])
        s.add(course)
        await s.flush()
        co = CO(course_id=course.id, code="CO1", statement="x", bloom=Bloom.K3,
                tenant_id=reg1["tenant"])
        po = PO(regulation_id=reg1["regulation"], code="PO1", statement="x",
                tenant_id=reg1["tenant"])
        s.add_all([co, po])
        await s.commit()
        return {"course": course.id, "co": co.id, "po": po.id}
