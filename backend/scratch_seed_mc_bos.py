import asyncio
from sqlalchemy import select

from app.db import SessionFactory
from app.enums import Role
from app.models import College, User
from app.security import hash_password


async def seed_mc_bos():
    async with SessionFactory() as session:
        college = (await session.execute(select(College).where(College.code == "DEMO"))).scalar_one_or_none()
        if college is None:
            print("No demo college found.")
            return

        cid = college.id

        u_mc = (await session.execute(select(User).where(User.email == "mc@demo.edu"))).scalar_one_or_none()
        if u_mc is None:
            session.add(User(email="mc@demo.edu", password_hash=hash_password("pw"), role=Role.MODULE_COORDINATOR, college_id=cid))
            print("Created mc@demo.edu")

        u_bos = (await session.execute(select(User).where(User.email == "bos@demo.edu"))).scalar_one_or_none()
        if u_bos is None:
            session.add(User(email="bos@demo.edu", password_hash=hash_password("pw"), role=Role.BOS, college_id=cid))
            print("Created bos@demo.edu")

        await session.commit()
        print("Demo MC and BoS users ready.")


if __name__ == "__main__":
    asyncio.run(seed_mc_bos())
