from __future__ import annotations

import uuid
from datetime import datetime, timezone
from typing import Any

import cv2
from fastapi import APIRouter, Depends, File, HTTPException, UploadFile, status
from fastapi.responses import FileResponse
from starlette.concurrency import run_in_threadpool

from app.core.database import get_database
from app.core.security import get_current_user
from app.core.storage import read_validated_upload, resolve_vault_path, save_vault_bytes
from app.models.watermark import (
    WatermarkEmbedRequest,
    WatermarkEmbedResponse,
    WatermarkExtractResponse,
)
from app.services.audit import log_activity
from app.services.hashing import decode_image_bgr
from app.services.watermarking import embed_watermark, extract_watermark

router = APIRouter(prefix="/watermark", tags=["Digital Watermarking"])


@router.post("/embed/{media_id}", response_model=WatermarkEmbedResponse)
async def embed_media_watermark(
    media_id: str,
    payload: WatermarkEmbedRequest = WatermarkEmbedRequest(),
    current_user: dict[str, Any] = Depends(get_current_user),
) -> WatermarkEmbedResponse:
    db = get_database()
    owner_id = current_user["user_id"]
    media_doc = await db.registered_media.find_one(
        {"media_id": media_id, "owner_id": owner_id}, {"_id": 0}
    )
    if not media_doc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Registered media not found.")
    if media_doc["media_type"] != "image":
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="DWT-DCT watermarking supports registered image files only.",
        )

    abs_path = resolve_vault_path(media_doc["stored_path"])
    if not abs_path.exists():
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Original file not found.")

    def _run_embed() -> tuple[dict[str, Any], bytes]:
        raw = abs_path.read_bytes()
        bgr = decode_image_bgr(raw)
        res = embed_watermark(bgr, media_id, strength=payload.strength)
        ok, png_buf = cv2.imencode(".png", res["watermarked_bgr"])
        if not ok:
            raise ValueError("Failed to encode watermarked PNG image.")
        return res, png_buf.tobytes()

    try:
        res, wm_bytes = await run_in_threadpool(_run_embed)
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc

    wm_rel_path = save_vault_bytes("watermarked", ".png", wm_bytes)
    watermark_id = uuid.uuid4().hex
    now = datetime.now(timezone.utc)

    wm_doc = {
        "watermark_id": watermark_id,
        "media_id": media_id,
        "owner_id": owner_id,
        "algorithm": "DWT-DCT-Haar-8x8",
        "payload_text": res["payload_text"],
        "payload_bits": res["payload_bits"],
        "alpha_strength": payload.strength,
        "watermarked_path": wm_rel_path,
        "psnr_db": res["psnr_db"],
        "ssim_score": res["ssim_score"],
        "extraction_verified": res["extraction_verified"],
        "created_at": now,
    }
    await db.watermark_records.insert_one(wm_doc)
    await db.registered_media.update_one(
        {"media_id": media_id, "owner_id": owner_id},
        {"$set": {"status": "watermarked"}},
    )
    await log_activity(
        owner_id=owner_id,
        action="EMBED_WATERMARK",
        media_id=media_id,
        summary=(
            f"Embedded DWT-DCT watermark into '{media_doc['original_filename']}' "
            f"(PSNR {res['psnr_db']} dB, SSIM {res['ssim_score']})"
        ),
    )

    return WatermarkEmbedResponse(
        watermark_id=watermark_id,
        media_id=media_id,
        algorithm="DWT-DCT-Haar-8x8",
        payload_text=res["payload_text"],
        alpha_strength=payload.strength,
        psnr_db=res["psnr_db"],
        ssim_score=res["ssim_score"],
        extraction_verified=res["extraction_verified"],
        bit_accuracy=res["bit_accuracy"],
        download_url=f"/api/watermark/{media_id}/download",
        created_at=now,
    )


@router.get("/{media_id}/download")
async def download_watermarked_media(
    media_id: str,
    current_user: dict[str, Any] = Depends(get_current_user),
) -> FileResponse:
    db = get_database()
    owner_id = current_user["user_id"]
    wm_doc = await db.watermark_records.find_one(
        {"media_id": media_id, "owner_id": owner_id},
        {"_id": 0},
        sort=[("created_at", -1)],
    )
    if not wm_doc:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="No watermarked version found for this Media ID.",
        )

    abs_path = resolve_vault_path(wm_doc["watermarked_path"])
    if not abs_path.exists():
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Watermarked file missing.")

    media_doc = await db.registered_media.find_one({"media_id": media_id}, {"original_filename": 1})
    stem = (media_doc or {}).get("original_filename", media_id).rsplit(".", 1)[0]
    return FileResponse(
        path=str(abs_path),
        media_type="image/png",
        filename=f"{stem}_watermarked_{media_id}.png",
    )


@router.post("/extract", response_model=WatermarkExtractResponse)
async def extract_and_verify_watermark(
    file: UploadFile = File(...),
    current_user: dict[str, Any] = Depends(get_current_user),
) -> WatermarkExtractResponse:
    content, safe_name, _, _, _ = await read_validated_upload(file, allow_video=False)
    owner_id = current_user["user_id"]

    def _run_extract() -> dict[str, Any]:
        bgr = decode_image_bgr(content)
        return extract_watermark(bgr)

    ext_res = await run_in_threadpool(_run_extract)
    detected = bool(ext_res.get("detected"))
    valid_crc = bool(ext_res.get("valid_crc"))
    payload_text = ext_res.get("payload_text")
    confidence = float(ext_res.get("bit_confidence", 0.0))

    db = get_database()
    matched_media = None
    if detected and payload_text:
        matched_media = await db.registered_media.find_one(
            {"media_id": payload_text, "owner_id": owner_id},
            {"_id": 0, "media_id": 1, "original_filename": 1},
        )

    if detected and valid_crc and matched_media:
        v_status = "Verified Ownership Watermark"
        notes = (
            f"Valid CRC-8 DWT-DCT watermark extracted and matched to registered asset "
            f"'{matched_media['original_filename']}' ({matched_media['media_id']})."
        )
        log_status = "success"
    elif detected and valid_crc:
        v_status = "Valid Watermark Found (External / Unregistered ID)"
        notes = (
            f"Extracted CRC-validated payload '{payload_text}', which is not registered under your account."
        )
        log_status = "warning"
    else:
        v_status = "No Valid DWT-DCT Watermark Detected"
        notes = (
            "No CRC-validated AegisMedia DWT-DCT watermark payload could be recovered. "
            "The image may be unwatermarked, cropped, or heavily re-encoded."
        )
        log_status = "warning"

    analysis_id = uuid.uuid4().hex
    now = datetime.now(timezone.utc)
    resp = WatermarkExtractResponse(
        analysis_id=analysis_id,
        watermark_detected=detected,
        valid_crc=valid_crc,
        extracted_payload=payload_text,
        matched_media_id=matched_media["media_id"] if matched_media else None,
        matched_filename=matched_media["original_filename"] if matched_media else None,
        confidence_score=confidence,
        verification_status=v_status,
        notes=notes,
        created_at=now,
    )

    await db.analysis_results.insert_one(
        {
            "analysis_id": analysis_id,
            "owner_id": owner_id,
            "analysis_type": "watermark_verify",
            "target_media_id": matched_media["media_id"] if matched_media else None,
            "reference_media_id": None,
            "classification": v_status,
            "confidence_or_score": confidence,
            "details": {**resp.model_dump(mode="json"), "query_filename": safe_name},
            "report_pdf_path": None,
            "created_at": now,
        }
    )
    await log_activity(
        owner_id=owner_id,
        action="EXTRACT_WATERMARK",
        media_id=matched_media["media_id"] if matched_media else None,
        summary=f"Watermark extraction on '{safe_name}': {v_status}",
        status=log_status,
    )
    return resp
