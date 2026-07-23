import asyncio
from sqlalchemy import select
from app.db import SessionFactory
from app.models import (
    College, Department, Program, Regulation, Course, Student
)

async def list_all():
    async with SessionFactory() as session:
        # Get target college
        col = (await session.execute(select(College).where(College.code == "CRS09"))).scalar_one_or_none()
        if not col:
            print("[-] College CRS09 not found!")
            return
        
        cid = col.id
        print("="*60)
        print(f"COLLEGE: {col.name} ({col.code})")
        print("="*60)
        
        # 1. Departments
        depts = (await session.execute(select(Department).where(Department.tenant_id == cid))).scalars().all()
        print(f"\nDEPARTMENTS ({len(depts)}):")
        for d in depts:
            print(f"  - [{d.code}] {d.name} (ID: {d.id})")
            
        # 2. Programs
        progs = (await session.execute(select(Program).where(Program.tenant_id == cid))).scalars().all()
        print(f"\nPROGRAMS ({len(progs)}):")
        for p in progs:
            d_name = next((d.name for d in depts if d.id == p.department_id), "Unknown")
            print(f"  - {p.name} (ID: {p.id}) under Department: {d_name}")
            
        # 3. Regulations
        regs = (await session.execute(select(Regulation).where(Regulation.tenant_id == cid))).scalars().all()
        print(f"\nREGULATIONS ({len(regs)}):")
        for r in regs:
            p_name = next((p.name for p in progs if p.id == r.program_id), "Unknown")
            print(f"  - {r.code} (Year: {r.year}, ID: {r.id}) for Program: {p_name}")
            
        # 4. Courses
        courses = (await session.execute(select(Course).where(Course.tenant_id == cid))).scalars().all()
        print(f"\nCOURSES ({len(courses)}):")
        for c in courses:
            r_code = next((r.code for r in regs if r.id == c.regulation_id), "Unknown")
            print(f"  - [{c.code}] {c.title} (Credits: {c.credits}, Sem: {c.semester}, Regulation: {r_code}, ID: {c.id})")
            
        # 5. Students
        students = (await session.execute(select(Student).where(Student.tenant_id == cid))).scalars().all()
        print(f"\nSTUDENTS ({len(students)}):")
        for s in students:
            r_code = next((r.code for r in regs if r.id == s.regulation_id), "Unknown")
            print(f"  - Roll: {s.roll_no} | Name: {s.name} | Regulation: {r_code} (ID: {s.id})")
            
        print("="*60)

if __name__ == "__main__":
    asyncio.run(list_all())
