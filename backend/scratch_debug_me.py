import asyncio
import httpx

async def main():
    async with httpx.AsyncClient(base_url="http://localhost:8000") as client:
        r1 = await client.post("/auth/login", json={"email": "iqac@obe.com", "password": "iq"})
        print("Login status:", r1.status_code)
        print("Login keys:", list(r1.json().keys()))
        print("Login body:", r1.json())
        
        r2 = await client.get("/auth/me", cookies=r1.cookies)
        print("Me status:", r2.status_code)
        print("Me keys:", list(r2.json().keys()))
        print("Me body:", r2.json())

if __name__ == "__main__":
    asyncio.run(main())
