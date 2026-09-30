import asyncio
from sqlalchemy import text
from app.db import engine
from app.models import Base

async def main():
    async with engine.begin() as conn:
        print("Adding columns to colleges if not exist...")
        await conn.execute(text("ALTER TABLE colleges ADD COLUMN IF NOT EXISTS logo_url VARCHAR;"))
        await conn.execute(text("ALTER TABLE colleges ADD COLUMN IF NOT EXISTS primary_color VARCHAR;"))
        print("Creating any missing tables from models (including curriculum_revision_logs)...")
        await conn.run_sync(Base.metadata.create_all)
    print("Database schema migration completed successfully!")

if __name__ == "__main__":
    asyncio.run(main())
