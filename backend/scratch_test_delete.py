import asyncio
from sqlalchemy import select, delete, text
from app.db import SessionFactory
from app.models import (
    College,
    Course,
    Department,
    Program,
    Regulation,
    User,
    Student,
    Enrollment,
    CourseAssignment,
    CQIAction,
    PEO,
    PO,
    PSO,
    AttainmentConfig,
    Mark,
    Question,
    CO,
    COPOMap,
    COPSOMap,
    POPEOMap
)

async def test():
    async with SessionFactory() as session:
        result = await session.execute(select(College))
        colleges = result.scalars().all()
        print("Existing colleges in Neon Cloud DB:", [(c.id, c.name, c.code) for c in colleges])

        if len(colleges) > 1:
            test_col = colleges[-1]
            cid = test_col.id
            print(f"Testing delete on college {cid} ({test_col.name})...")
            try:
                # Models inheriting from TenantMixin use tenant_id = cid!
                await session.execute(delete(Mark).where(Mark.tenant_id == cid))
                await session.execute(delete(Question).where(Question.tenant_id == cid))
                await session.execute(delete(Enrollment).where(Enrollment.tenant_id == cid))
                await session.execute(delete(Student).where(Student.tenant_id == cid))
                await session.execute(delete(CourseAssignment).where(CourseAssignment.tenant_id == cid))
                await session.execute(delete(CQIAction).where(CQIAction.tenant_id == cid))
                await session.execute(delete(COPOMap).where(COPOMap.tenant_id == cid))
                await session.execute(delete(COPSOMap).where(COPSOMap.tenant_id == cid))
                await session.execute(delete(CO).where(CO.tenant_id == cid))
                await session.execute(delete(POPEOMap).where(POPEOMap.tenant_id == cid))
                await session.execute(delete(PEO).where(PEO.tenant_id == cid))
                await session.execute(delete(PO).where(PO.tenant_id == cid))
                await session.execute(delete(PSO).where(PSO.tenant_id == cid))
                await session.execute(delete(AttainmentConfig).where(AttainmentConfig.tenant_id == cid))
                await session.execute(delete(Course).where(Course.tenant_id == cid))
                await session.execute(delete(Regulation).where(Regulation.tenant_id == cid))
                await session.execute(delete(Program).where(Program.tenant_id == cid))
                await session.execute(delete(Department).where(Department.tenant_id == cid))

                # User uses college_id
                await session.execute(delete(User).where(User.college_id == cid))
                
                await session.delete(test_col)
                await session.commit()
                print(f"🎉 SUCCESSFULLY DELETED COLLEGE {cid} ({test_col.name}) FROM LIVE NEON CLOUD DB!")
            except Exception as e:
                print("ERROR DELETING:", type(e), e)

if __name__ == "__main__":
    asyncio.run(test())
