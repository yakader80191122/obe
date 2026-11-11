import asyncio
from sqlalchemy import select
from app.db import SessionFactory
from app.models import College, Department, Program, Regulation

async def main():
    async with SessionFactory() as session:
        colleges = (await session.execute(select(College))).scalars().all()
        for c in colleges:
            print("COLLEGE:", c.id, c.code, c.name)
            print("  Vision:", c.vision)
            print("  Mission:", c.mission)
        
        depts = (await session.execute(select(Department))).scalars().all()
        print("DEPTS COUNT:", len(depts))
        progs = (await session.execute(select(Program))).scalars().all()
        print("PROGRAMS COUNT:", len(progs))
        regs = (await session.execute(select(Regulation))).scalars().all()
        print("REGS COUNT:", len(regs))

if __name__ == "__main__":
    asyncio.run(main())
