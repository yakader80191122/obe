import asyncio
from sqlalchemy import select, delete
from app.db import SessionFactory
from app.models import (
    Program, Regulation, Student, Enrollment, Mark
)

async def cleanup():
    async with SessionFactory() as session:
        # Find program
        prog = (await session.execute(
            select(Program).where(Program.name == "Data structure")
        )).scalar_one_or_none()
        
        if not prog:
            print("[-] Program 'Data structure' not found in database.")
            return
            
        print(f"[+] Found Program: ID {prog.id} ('{prog.name}')")
        
        # Find regulations
        regs = (await session.execute(
            select(Regulation).where(Regulation.program_id == prog.id)
        )).scalars().all()
        
        for r in regs:
            print(f"  - Regulation: ID {r.id} ('{r.code}')")
            
            # Find students under this regulation
            studs = (await session.execute(
                select(Student).where(Student.regulation_id == r.id)
            )).scalars().all()
            
            for s in studs:
                print(f"    * Student: ID {s.id} ('{s.name}', Roll: {s.roll_no})")
                
                # Delete marks and enrollments for this student
                await session.execute(delete(Mark).where(Mark.student_id == s.id))
                await session.execute(delete(Enrollment).where(Enrollment.student_id == s.id))
                await session.execute(delete(Student).where(Student.id == s.id))
                print(f"      -> Deleted student, marks, & enrollments.")
                
            # Delete regulation
            await session.execute(delete(Regulation).where(Regulation.id == r.id))
            print(f"    -> Deleted Regulation ID {r.id}")
            
        # Delete program
        await session.execute(delete(Program).where(Program.id == prog.id))
        print(f"[+] Deleted Program ID {prog.id}")
        
        await session.commit()
        print("[+] Cleanup committed successfully!")

if __name__ == "__main__":
    asyncio.run(cleanup())
