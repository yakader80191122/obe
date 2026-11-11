import asyncio
from app.db import engine, SessionFactory
from app.models import Base
from app.main import seed_super_admin

async def wipe_and_reinit():
    print("[*] Connecting to database...")
    async with engine.begin() as conn:
        print("[*] Dropping all tables...")
        await conn.run_sync(Base.metadata.drop_all)
        print("[*] Recreating all tables with updated schema (vision, mission, level, degree)...")
        await conn.run_sync(Base.metadata.create_all)
    
    print("[*] Seeding Super Admin and Base College with Vision & Mission...")
    await seed_super_admin()
    print("[✓] Database cleanly wiped and initialized successfully!")

if __name__ == "__main__":
    asyncio.run(wipe_and_reinit())
