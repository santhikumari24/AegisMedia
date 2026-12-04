from __future__ import annotations

from datetime import datetime
from pydantic import BaseModel, Field


class WatermarkEmbedRequest(BaseModel):
    strength: float = Field(default=18.0, ge=8.0, le=45.0)


class WatermarkEmbedResponse(BaseModel):
    watermark_id: str
    media_id: str
    algorithm: str
    payload_text: str
    alpha_strength: float
    psnr_db: float
    ssim_score: float
    extraction_verified: bool
    bit_accuracy: float
    download_url: str
    created_at: datetime


class WatermarkExtractResponse(BaseModel):
    analysis_id: str
    watermark_detected: bool
    valid_crc: bool
    extracted_payload: str | None = None
    matched_media_id: str | None = None
    matched_filename: str | None = None
    confidence_score: float
    verification_status: str
    notes: str
    created_at: datetime
