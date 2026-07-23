import asyncio
from sqlalchemy import select
from app.db import SessionFactory
from app.models import College, Program

async def rename_programs():
    async with SessionFactory() as session:
        # Get target college
        col = (await session.execute(select(College).where(College.code == "CRS09"))).scalar_one_or_none()
        if not col:
            print("[-] College CRS09 not found!")
            return
        
        cid = col.id
        print(f"[+] Renaming programs to Deemed University standard (B.Tech/M.Tech) for college ID {cid}")

        # Fetch all programs for this college
        progs = (await session.execute(
            select(Program).where(Program.tenant_id == cid)
        )).scalars().all()

        renames = {
            "B.E. Computer Science & Engineering": "B.Tech. Computer Science & Engineering",
            "M.E. Computer Science & Engineering": "M.Tech. Computer Science & Engineering",
            "B.E. Mechanical Engineering": "B.Tech. Mechanical Engineering",
            "M.E. Thermal Engineering": "M.Tech. Thermal Engineering",
            "B.E. Electronics & Communication Engineering": "B.Tech. Electronics & Communication Engineering",
            "B.E. Biomedical Engineering": "B.Tech. Biomedical Engineering"
        }

        updated_count = 0
        for p in progs:
            if p.name in renames:
                old_name = p.name
                new_name = renames[old_name]
                p.name = new_name
                print(f"  [~] Renamed: '{old_name}' -> '{new_name}'")
                updated_count += 1
                
        await session.commit()
        print(f"[+] Successfully renamed {updated_count} programs!")

if __name__ == "__main__":
    asyncio.run(rename_programs())
