import asyncio
from sqlalchemy import select
from app.db import SessionFactory
from app.models import User, College
from app.routers.dashboard import get_dashboard_summary

async def test_dashboard():
    async with SessionFactory() as session:
        # Get crescentadmin@obe.com
        user = (await session.execute(select(User).where(User.email == "crescentadmin@obe.com"))).scalar_one_or_none()
        if user is None:
            print("crescentadmin@obe.com not found!")
            return
        
        print(f"Testing dashboard for user: {user.email}, college_id: {user.college_id}")
        # Run get_dashboard_summary directly
        data = await get_dashboard_summary(tenant_id=user.college_id, session=session, _=None)
        print("Dashboard summary response:", data)

if __name__ == "__main__":
    asyncio.run(test_dashboard())
