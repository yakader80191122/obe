import asyncio
from sqlalchemy import select
from app.db import SessionFactory
from app.models import College, Department, Program

async def seed_org():
    async with SessionFactory() as session:
        # Get target college
        col = (await session.execute(select(College).where(College.code == "CRS09"))).scalar_one_or_none()
        if not col:
            print("[-] College CRS09 not found!")
            return
        
        cid = col.id
        print(f"[+] Seeding academic hierarchy for College: {col.name} (Tenant ID: {cid})")

        # Define departments and their programs
        hierarchy = {
            "CS": {
                "name": "Computer Science & Engineering",
                "programs": [
                    "B.E. Computer Science & Engineering",
                    "B.Sc. Computer Science",
                    "M.E. Computer Science & Engineering"
                ]
            },
            "IT": {
                "name": "Information Technology",
                "programs": [
                    "B.Tech. Information Technology",
                    "B.Sc. Information Technology",
                    "M.Tech. Information Technology"
                ]
            },
            "ME": {
                "name": "Mechanical Engineering",
                "programs": [
                    "B.E. Mechanical Engineering",
                    "M.E. Thermal Engineering"
                ]
            },
            "ECE": {
                "name": "Electronics & Communication Engineering",
                "programs": [
                    "B.E. Electronics & Communication Engineering",
                    "B.E. Biomedical Engineering"
                ]
            },
            "SH": {
                "name": "School of Science & Humanities",
                "programs": [
                    "B.Sc. Mathematics",
                    "B.Sc. Physics"
                ]
            }
        }

        for code, info in hierarchy.items():
            # Check or create Department
            dept = (await session.execute(
                select(Department).where(Department.tenant_id == cid, Department.code == code)
            )).scalar_one_or_none()
            
            if not dept:
                dept = Department(name=info["name"], code=code, tenant_id=cid)
                session.add(dept)
                await session.flush()
                print(f"  [+] Created Department: {dept.name} ({dept.code})")
            else:
                dept.name = info["name"] # ensure name is updated
                print(f"  [~] Department exists: {dept.name} ({dept.code})")

            # Check or create Programs under this department
            for prog_name in info["programs"]:
                prog = (await session.execute(
                    select(Program).where(Program.tenant_id == cid, Program.name == prog_name)
                )).scalar_one_or_none()
                
                if not prog:
                    prog = Program(name=prog_name, department_id=dept.id, tenant_id=cid)
                    session.add(prog)
                    await session.flush()
                    print(f"    * Created Program: {prog.name}")
                else:
                    print(f"    - Program exists: {prog.name}")
                    
        await session.commit()
        print("[+] Seeding completed successfully!")

if __name__ == "__main__":
    asyncio.run(seed_org())
