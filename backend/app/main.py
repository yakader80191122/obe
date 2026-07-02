from fastapi import FastAPI

from app.logging import configure_logging
from app.routers import health


def create_app() -> FastAPI:
    configure_logging()
    app = FastAPI(title="OBE Platform API")
    app.include_router(health.router)
    return app


app = create_app()
