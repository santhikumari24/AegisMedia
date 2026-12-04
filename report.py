from __future__ import annotations

from datetime import datetime
from typing import Any
from pydantic import BaseModel


class VideoFrameMatch(BaseModel):
    frame_index: int
    timestamp_sec: float
    timestamp_formatted: str
    sha256: str
    phash: str
    dhash: str
    matched_media_id: str | None = None
    matched_filename: str | None = None
    similarity_score: float
    flag_reason: str | None = None
    thumbnail_url: str


class VideoAnalysisResponse(BaseModel):
    analysis_id: str
    media_id: str | None = None
    filename: str
    metadata: dict[str, Any]
    ffmpeg_used: str
    total_frames_extracted: int
    suspicious_frames_count: int
    classification: str
    frames: list[VideoFrameMatch]
    suspicious_frames: list[VideoFrameMatch]
    created_at: datetime


class DashboardStatsResponse(BaseModel):
    total_registered_media: int
    total_verified_media: int
    total_suspicious_matches: int
    total_tampering_alerts: int
    media_breakdown: dict[str, int]
    analysis_breakdown: dict[str, int]
    daily_activity: list[dict[str, Any]]
    recent_activity: list[dict[str, Any]]


class ReportGenerateResponse(BaseModel):
    report_id: str
    analysis_id: str | None = None
    media_id: str | None = None
    download_url: str
    generated_at: datetime
