import asyncio
from sqlalchemy import select
from app.db import SessionFactory
from app.models import User
from app.security import verify_password
from app.config import get_settings

async def main():
    s = get_settings()
    print("Database:", s.database_url)
    async with SessionFactory() as session:
        users = (await session.execute(select(User))).scalars().all()
        for u in users:
            print(f"- id={u.id}, email={u.email}, role={u.role}, college_id={u.college_id}, is_active={u.is_active}, match_iq={verify_password('iq', u.password_hash)}")

if __name__ == "__main__":
    asyncio.run(main())
