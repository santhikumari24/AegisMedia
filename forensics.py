from __future__ import annotations

from datetime import datetime
from typing import Any
from pydantic import BaseModel


class TamperAnalysisResponse(BaseModel):
    analysis_id: str
    classification: str
    anomaly_score: float
    suspect_dimensions: dict[str, int]
    reference_media_id: str | None = None
    heuristic_signals: dict[str, Any]
    reference_comparison: dict[str, Any] | None = None
    deep_feature_analysis: dict[str, Any] | None = None
    artifacts: dict[str, str]
    methodology_note: str
    created_at: datetime


class CopyMatchItem(BaseModel):
    media_id: str
    original_filename: str
    media_type: str
    classification: str
    combined_score: float
    sha256_match: bool
    phash_similarity: float
    dhash_similarity: float
    embedding_similarity: float | None = None
    watermark_matched: bool
    registered_at: datetime


class CopyIdentifyResponse(BaseModel):
    analysis_id: str
    query_filename: str
    query_hashes: dict[str, str]
    extracted_watermark_media_id: str | None = None
    top_classification: str
    top_score: float
    matches: list[CopyMatchItem]
    legal_disclaimer: str
    created_at: datetime
