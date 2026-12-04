from __future__ import annotations

import logging
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.api import (
    routes_auth,
    routes_dashboard,
    routes_forensics,
    routes_media,
    routes_reports,
    routes_video,
    routes_watermark,
)
from app.core.config import settings
from app.core.database import close_mongo_connection, connect_to_mongo
from app.core.storage import ensure_storage_dirs

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s [%(levelname)s] %(name)s: %(message)s",
)


@asynccontextmanager
async def lifespan(_app: FastAPI):
    ensure_storage_dirs()
    await connect_to_mongo()
    yield
    await close_mongo_connection()


app = FastAPI(
    title=settings.APP_NAME,
    version="1.0.0",
    description="Digital Media Forensics Platform for Intelligent Watermarking, Provenance Tracking, Tamper Detection and Unauthorized Copy Identification.",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.CORS_ORIGINS,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

API_PREFIX = "/api"
app.include_router(routes_auth.router, prefix=API_PREFIX)
app.include_router(routes_dashboard.router, prefix=API_PREFIX)
app.include_router(routes_media.router, prefix=API_PREFIX)
app.include_router(routes_watermark.router, prefix=API_PREFIX)
app.include_router(routes_forensics.router, prefix=API_PREFIX)
app.include_router(routes_video.router, prefix=API_PREFIX)
app.include_router(routes_reports.router, prefix=API_PREFIX)


@app.get("/api/health")
async def health_check() -> dict[str, str]:
    return {"status": "ok", "service": settings.APP_NAME}
