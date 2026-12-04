from __future__ import annotations

import logging
from motor.motor_asyncio import AsyncIOMotorClient, AsyncIOMotorDatabase

from app.core.config import settings

logger = logging.getLogger(__name__)

_client: AsyncIOMotorClient | None = None
_db: AsyncIOMotorDatabase | None = None


async def connect_to_mongo() -> None:
    """Initialize MongoDB connection and ensure required indexes."""
    global _client, _db
    _client = AsyncIOMotorClient(
        settings.MONGODB_URI,
        serverSelectionTimeoutMS=5000,
    )
    _db = _client[settings.MONGODB_DB_NAME]
    await _client.admin.command("ping")
    await ensure_indexes(_db)
    logger.info("Connected to MongoDB database '%s'", settings.MONGODB_DB_NAME)


async def close_mongo_connection() -> None:
    """Close MongoDB client on application shutdown."""
    global _client, _db
    if _client is not None:
        _client.close()
        _client = None
        _db = None


def get_database() -> AsyncIOMotorDatabase:
    """Return active database instance."""
    if _db is None:
        raise RuntimeError("Database connection is not initialized")
    return _db


async def ensure_indexes(db: AsyncIOMotorDatabase) -> None:
    """Create collections indexes for fast queries and uniqueness."""
    await db.users.create_index("user_id", unique=True)
    await db.users.create_index("email", unique=True)

    await db.registered_media.create_index("media_id", unique=True)
    await db.registered_media.create_index([("owner_id", 1), ("created_at", -1)])

    await db.media_fingerprints.create_index("fingerprint_id", unique=True)
    await db.media_fingerprints.create_index("media_id", unique=True)
    await db.media_fingerprints.create_index([("owner_id", 1), ("sha256", 1)])

    await db.watermark_records.create_index("watermark_id", unique=True)
    await db.watermark_records.create_index([("owner_id", 1), ("media_id", 1)])

    await db.analysis_results.create_index("analysis_id", unique=True)
    await db.analysis_results.create_index([("owner_id", 1), ("created_at", -1)])

    await db.activity_logs.create_index("log_id", unique=True)
    await db.activity_logs.create_index([("owner_id", 1), ("created_at", -1)])
