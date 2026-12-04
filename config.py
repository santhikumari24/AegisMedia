from __future__ import annotations

import os
from pathlib import Path
from dotenv import load_dotenv

BACKEND_DIR = Path(__file__).resolve().parents[2]
PROJECT_ROOT = BACKEND_DIR.parent

# Load root .env first, then backend/.env if present
load_dotenv(PROJECT_ROOT / ".env", override=False)
load_dotenv(BACKEND_DIR / ".env", override=False)


class Settings:
    """Application settings loaded from environment variables."""

    APP_NAME: str = os.getenv("APP_NAME", "AegisMedia Forensics Platform")
    APP_ENV: str = os.getenv("APP_ENV", "development")
    API_HOST: str = os.getenv("API_HOST", "0.0.0.0")
    API_PORT: int = int(os.getenv("API_PORT", "8000"))

    MONGODB_URI: str = os.getenv("MONGODB_URI", "mongodb://localhost:27017")
    MONGODB_DB_NAME: str = os.getenv("MONGODB_DB_NAME", "digital_media_forensics")

    JWT_SECRET_KEY: str = os.getenv(
        "JWT_SECRET_KEY",
        "dev-insecure-change-me-in-env-before-production-deployment",
    )
    JWT_ALGORITHM: str = os.getenv("JWT_ALGORITHM", "HS256")
    JWT_ACCESS_TOKEN_EXPIRE_MINUTES: int = int(
        os.getenv("JWT_ACCESS_TOKEN_EXPIRE_MINUTES", "720")
    )

    CORS_ORIGINS: list[str] = [
        origin.strip()
        for origin in os.getenv(
            "CORS_ORIGINS", "http://localhost:5173,http://127.0.0.1:5173"
        ).split(",")
        if origin.strip()
    ]

    MAX_IMAGE_SIZE_BYTES: int = int(os.getenv("MAX_IMAGE_SIZE_MB", "25")) * 1024 * 1024
    MAX_VIDEO_SIZE_BYTES: int = int(os.getenv("MAX_VIDEO_SIZE_MB", "150")) * 1024 * 1024

    STORAGE_ROOT: Path = (
        Path(os.getenv("STORAGE_ROOT", str(BACKEND_DIR / "storage")))
        if Path(os.getenv("STORAGE_ROOT", "")).is_absolute()
        else (BACKEND_DIR / os.getenv("STORAGE_ROOT", "storage")).resolve()
    )

    ENABLE_RESNET_EMBEDDINGS: bool = (
        os.getenv("ENABLE_RESNET_EMBEDDINGS", "true").lower() == "true"
    )
    VIDEO_SAMPLE_FPS: float = float(os.getenv("VIDEO_SAMPLE_FPS", "1.0"))
    VIDEO_MAX_FRAMES: int = int(os.getenv("VIDEO_MAX_FRAMES", "30"))


settings = Settings()
