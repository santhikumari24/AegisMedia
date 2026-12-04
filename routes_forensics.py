from __future__ import annotations

import uuid
from datetime import datetime, timezone
from typing import Any

from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile, status
from fastapi.responses import FileResponse
from starlette.concurrency import run_in_threadpool

from app.core.database import get_database
from app.core.security import get_current_user
from app.core.storage import read_validated_upload, resolve_vault_path, save_vault_bytes
from app.models.forensics import CopyIdentifyResponse, CopyMatchItem, TamperAnalysisResponse
from app.services.audit import log_activity
from app.services.copy_detector import evaluate_copy_against_records
from app.services.hashing import decode_image_bgr
from app.services.tampering import analyze_tampering

router = APIRouter(prefix="/forensics", tags=["Tampering & Copy Detection"])


@router.post("/tamper", response_model=TamperAnalysisResponse)
async def run_tampering_analysis(
    file: UploadFile = File(...),
    reference_media_id: str | None = Form(default=None),
    current_user: dict[str, Any] = Depends(get_current_user),
) -> TamperAnalysisResponse:
    content, safe_name, _, ext, _ = await read_validated_upload(file, allow_video=False)
    owner_id = current_user["user_id"]
    db = get_database()

    ref_bgr = None
    ref_id_clean = reference_media_id.strip() if reference_media_id else None
    if ref_id_clean:
        ref_doc = await db.registered_media.find_one(
            {"media_id": ref_id_clean, "owner_id": owner_id}, {"_id": 0}
        )
        if not ref_doc:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Reference Media ID not found in your registry.",
            )
        if ref_doc["media_type"] != "image":
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Reference media for image tampering comparison must be an image.",
            )
        ref_path = resolve_vault_path(ref_doc["stored_path"])
        if not ref_path.exists():
            raise HTTPException(status_code=404, detail="Reference file missing from vault.")
        ref_bgr = decode_image_bgr(ref_path.read_bytes())

    # Save suspect specimen preview for side-by-side inspection and PDF export
    suspect_rel = save_vault_bytes("artifacts", ext, content)

    def _run() -> dict[str, Any]:
        suspect_bgr = decode_image_bgr(content)
        return analyze_tampering(suspect_bgr, ref_bgr)

    try:
        res = await run_in_threadpool(_run)
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc

    analysis_id = uuid.uuid4().hex
    now = datetime.now(timezone.utc)
    raw_artifacts = {"suspect_image": suspect_rel, **res["artifacts"]}

    artifact_urls = {
        key: f"/api/forensics/artifact/{analysis_id}/{key}" for key in raw_artifacts
    }

    doc = {
        "analysis_id": analysis_id,
        "owner_id": owner_id,
        "analysis_type": "tampering",
        "target_media_id": None,
        "reference_media_id": ref_id_clean,
        "classification": res["classification"],
        "confidence_or_score": res["anomaly_score"],
        "details": {
            "query_filename": safe_name,
            "suspect_dimensions": res["suspect_dimensions"],
            "heuristic_signals": res["heuristic_signals"],
            "reference_comparison": res["reference_comparison"],
            "deep_feature_analysis": res["deep_feature_analysis"],
            "artifacts": raw_artifacts,
            "methodology_note": res["methodology_note"],
        },
        "report_pdf_path": None,
        "created_at": now,
    }
    await db.analysis_results.insert_one(doc)
    await log_activity(
        owner_id=owner_id,
        action="TAMPER_SCAN",
        media_id=ref_id_clean,
        summary=f"Tampering scan on '{safe_name}': {res['classification']} (Score {res['anomaly_score']})",
        status="alert" if "High" in res["classification"] else "warning" if "Moderate" in res["classification"] else "success",
    )

    return TamperAnalysisResponse(
        analysis_id=analysis_id,
        classification=res["classification"],
        anomaly_score=res["anomaly_score"],
        suspect_dimensions=res["suspect_dimensions"],
        reference_media_id=ref_id_clean,
        heuristic_signals=res["heuristic_signals"],
        reference_comparison=res["reference_comparison"],
        deep_feature_analysis=res["deep_feature_analysis"],
        artifacts=artifact_urls,
        methodology_note=res["methodology_note"],
        created_at=now,
    )


@router.get("/artifact/{analysis_id}/{artifact_key}")
async def get_forensic_artifact(
    analysis_id: str,
    artifact_key: str,
    current_user: dict[str, Any] = Depends(get_current_user),
) -> FileResponse:
    db = get_database()
    doc = await db.analysis_results.find_one(
        {"analysis_id": analysis_id, "owner_id": current_user["user_id"]}, {"_id": 0}
    )
    if not doc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Analysis record not found.")

    artifacts = doc.get("details", {}).get("artifacts", {})
    rel_path = artifacts.get(artifact_key)
    if not rel_path:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Artifact not found.")

    abs_path = resolve_vault_path(rel_path)
    if not abs_path.exists():
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Artifact file missing.")

    return FileResponse(path=str(abs_path))


@router.post("/identify-copy", response_model=CopyIdentifyResponse)
async def identify_unauthorized_copy(
    file: UploadFile = File(...),
    current_user: dict[str, Any] = Depends(get_current_user),
) -> CopyIdentifyResponse:
    content, safe_name, _, _, _ = await read_validated_upload(file, allow_video=False)
    owner_id = current_user["user_id"]
    db = get_database()

    media_docs = await db.registered_media.find(
        {"owner_id": owner_id},
        {"_id": 0, "media_id": 1, "original_filename": 1, "media_type": 1, "created_at": 1},
    ).to_list(length=500)
    fp_docs = await db.media_fingerprints.find(
        {"owner_id": owner_id},
        {"_id": 0, "media_id": 1, "sha256": 1, "phash": 1, "dhash": 1, "embedding_vector": 1},
    ).to_list(length=500)
    fp_map = {f["media_id"]: f for f in fp_docs}

    candidates: list[dict[str, Any]] = []
    for m in media_docs:
        fp = fp_map.get(m["media_id"])
        if not fp:
            continue
        candidates.append(
            {
                "media_id": m["media_id"],
                "original_filename": m["original_filename"],
                "media_type": m["media_type"],
                "created_at": m["created_at"],
                "sha256": fp.get("sha256", ""),
                "phash": fp.get("phash", ""),
                "dhash": fp.get("dhash", ""),
                "embedding_vector": fp.get("embedding_vector"),
            }
        )

    def _run() -> dict[str, Any]:
        query_bgr = decode_image_bgr(content)
        return evaluate_copy_against_records(
            query_bytes=content, query_bgr=query_bgr, candidates=candidates
        )

    res = await run_in_threadpool(_run)
    analysis_id = uuid.uuid4().hex
    now = datetime.now(timezone.utc)

    top_match_id = res["matches"][0]["media_id"] if res["matches"] and res["top_classification"] != "No Known Match" else None

    await db.analysis_results.insert_one(
        {
            "analysis_id": analysis_id,
            "owner_id": owner_id,
            "analysis_type": "copy_identification",
            "target_media_id": top_match_id,
            "reference_media_id": top_match_id,
            "classification": res["top_classification"],
            "confidence_or_score": res["top_score"],
            "details": {
                "query_filename": safe_name,
                "query_hashes": res["query_hashes"],
                "extracted_watermark_media_id": res["extracted_watermark_media_id"],
                "matches": [
                    {**m, "registered_at": m["registered_at"].isoformat() if hasattr(m["registered_at"], "isoformat") else str(m["registered_at"])}
                    for m in res["matches"]
                ],
                "legal_disclaimer": res["legal_disclaimer"],
            },
            "report_pdf_path": None,
            "created_at": now,
        }
    )

    await log_activity(
        owner_id=owner_id,
        action="COPY_CHECK",
        media_id=top_match_id,
        summary=f"Copy identification on '{safe_name}': {res['top_classification']} ({res['top_score']}%)",
        status="warning" if res["top_classification"] in {"Visually Similar Copy", "Modified or Suspicious Copy"} else "success",
    )

    return CopyIdentifyResponse(
        analysis_id=analysis_id,
        query_filename=safe_name,
        query_hashes=res["query_hashes"],
        extracted_watermark_media_id=res["extracted_watermark_media_id"],
        top_classification=res["top_classification"],
        top_score=res["top_score"],
        matches=[CopyMatchItem(**m) for m in res["matches"]],
        legal_disclaimer=res["legal_disclaimer"],
        created_at=now,
    )
