from __future__ import annotations

from datetime import datetime
from typing import Any, Literal
from pydantic import BaseModel


class MediaDimensions(BaseModel):
    width: int
    height: int


class FingerprintSummary(BaseModel):
    fingerprint_id: str
    sha256: str
    phash: str
    dhash: str
    embedding_model: str | None = None
    embedding_available: bool = False
    frame_count_hashed: int = 0


class WatermarkSummary(BaseModel):
    watermark_id: str
    algorithm: str
    payload_text: str
    psnr_db: float
    ssim_score: float
    extraction_verified: bool
    created_at: datetime


class MediaPublic(BaseModel):
    media_id: str
    owner_id: str
    original_filename: str
    media_type: Literal["image", "video"]
    mime_type: str
    file_size_bytes: int
    dimensions: MediaDimensions
    duration_seconds: float | None = None
    status: str
    created_at: datetime
    fingerprint: FingerprintSummary | None = None
    watermark: WatermarkSummary | None = None


class MediaDetailResponse(MediaPublic):
    metadata: dict[str, Any] = {}
    recent_analyses: list[dict[str, Any]] = []


class MediaListResponse(BaseModel):
    items: list[MediaPublic]
    total: int
    page: int
    page_size: int
