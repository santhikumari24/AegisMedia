from __future__ import annotations

import uuid
from datetime import datetime, timezone
from typing import Any

from fastapi import APIRouter, Depends, File, HTTPException, Query, UploadFile, status
from fastapi.responses import FileResponse
from starlette.concurrency import run_in_threadpool

from app.core.database import get_database
from app.core.security import get_current_user
from app.core.storage import (
    delete_vault_file,
    read_validated_upload,
    resolve_vault_path,
    save_vault_bytes,
)
from app.models.media import (
    FingerprintSummary,
    MediaDetailResponse,
    MediaDimensions,
    MediaListResponse,
    MediaPublic,
    WatermarkSummary,
)
from app.services.audit import log_activity
from app.services.embeddings import MODEL_NAME, compute_image_embedding
from app.services.hashing import compute_dhash, compute_phash, compute_sha256, decode_image_bgr
from app.services.metadata import extract_image_metadata
from app.services.video_analyzer import analyze_video_file

router = APIRouter(prefix="/media", tags=["Media Registry"])


def _generate_media_id() -> str:
    # Exact 16-character ASCII identifier (DMF-XXXXXXXXXXXX) that fits cleanly inside 144-bit DWT-DCT watermark payload
    return f"DMF-{uuid.uuid4().hex[:12].upper()}"


def _to_media_public(
    media_doc: dict[str, Any],
    fp_doc: dict[str, Any] | None = None,
    wm_doc: dict[str, Any] | None = None,
) -> MediaPublic:
    fp_summary = None
    if fp_doc:
        fp_summary = FingerprintSummary(
            fingerprint_id=fp_doc["fingerprint_id"],
            sha256=fp_doc["sha256"],
            phash=fp_doc.get("phash", ""),
            dhash=fp_doc.get("dhash", ""),
            embedding_model=fp_doc.get("embedding_model"),
            embedding_available=bool(fp_doc.get("embedding_vector")),
            frame_count_hashed=len(fp_doc.get("frame_fingerprints", [])),
        )
    wm_summary = None
    if wm_doc:
        wm_summary = WatermarkSummary(
            watermark_id=wm_doc["watermark_id"],
            algorithm=wm_doc["algorithm"],
            payload_text=wm_doc["payload_text"],
            psnr_db=wm_doc["psnr_db"],
            ssim_score=wm_doc["ssim_score"],
            extraction_verified=wm_doc["extraction_verified"],
            created_at=wm_doc["created_at"],
        )
    return MediaPublic(
        media_id=media_doc["media_id"],
        owner_id=media_doc["owner_id"],
        original_filename=media_doc["original_filename"],
        media_type=media_doc["media_type"],
        mime_type=media_doc["mime_type"],
        file_size_bytes=media_doc["file_size_bytes"],
        dimensions=MediaDimensions(**media_doc["dimensions"]),
        duration_seconds=media_doc.get("duration_seconds"),
        status=media_doc["status"],
        created_at=media_doc["created_at"],
        fingerprint=fp_summary,
        watermark=wm_summary,
    )


@router.post("/upload", response_model=MediaPublic, status_code=status.HTTP_201_CREATED)
async def upload_and_register_media(
    file: UploadFile = File(...),
    current_user: dict[str, Any] = Depends(get_current_user),
) -> MediaPublic:
    content, safe_name, media_type, ext, mime = await read_validated_upload(file, allow_video=True)
    owner_id = current_user["user_id"]
    media_id = _generate_media_id()
    now = datetime.now(timezone.utc)
    sha256 = compute_sha256(content)

    stored_rel = save_vault_bytes("originals", ext, content)
    abs_path = resolve_vault_path(stored_rel)

    try:
        if media_type == "image":
            def _process_image() -> tuple[dict[str, Any], int, int, str, str, list[float] | None]:
                meta, w, h = extract_image_metadata(content, safe_name)
                bgr = decode_image_bgr(content)
                phash = compute_phash(bgr)
                dhash = compute_dhash(bgr)
                emb = compute_image_embedding(bgr)
                return meta, w, h, phash, dhash, emb

            meta, width, height, phash, dhash, emb = await run_in_threadpool(_process_image)
            duration_sec = None
            frame_fps = []
        else:
            video_res = await run_in_threadpool(
                analyze_video_file,
                video_path=abs_path,
                analysis_id=f"reg_{media_id}",
                registered_candidates=[],
            )
            meta = video_res["metadata"]
            width = int(meta.get("width", 0))
            height = int(meta.get("height", 0))
            duration_sec = float(meta.get("duration_seconds", 0.0))
            first_frame = video_res["frames"][0] if video_res["frames"] else None
            phash = first_frame["phash"] if first_frame else ""
            dhash = first_frame["dhash"] if first_frame else ""
            emb = first_frame["embedding_vector"] if first_frame else None
            frame_fps = [
                {
                    "frame_index": fr["frame_index"],
                    "timestamp_sec": fr["timestamp_sec"],
                    "sha256": fr["sha256"],
                    "phash": fr["phash"],
                    "dhash": fr["dhash"],
                    "embedding_vector": fr["embedding_vector"],
                }
                for fr in video_res["frames"]
            ]
    except Exception as exc:
        delete_vault_file(stored_rel)
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Failed to process uploaded media: {exc}",
        ) from exc

    media_doc = {
        "media_id": media_id,
        "owner_id": owner_id,
        "original_filename": safe_name,
        "stored_path": stored_rel,
        "media_type": media_type,
        "mime_type": mime,
        "file_size_bytes": len(content),
        "dimensions": {"width": width, "height": height},
        "duration_seconds": duration_sec,
        "metadata": meta,
        "status": "registered",
        "created_at": now,
    }

    fp_doc = {
        "fingerprint_id": uuid.uuid4().hex,
        "media_id": media_id,
        "owner_id": owner_id,
        "sha256": sha256,
        "phash": phash,
        "dhash": dhash,
        "embedding_model": MODEL_NAME if emb else None,
        "embedding_vector": emb,
        "frame_fingerprints": frame_fps,
        "created_at": now,
    }

    db = get_database()
    await db.registered_media.insert_one(media_doc)
    await db.media_fingerprints.insert_one(fp_doc)
    await log_activity(
        owner_id=owner_id,
        action="REGISTER_MEDIA",
        media_id=media_id,
        summary=f"Registered {media_type} '{safe_name}' ({media_id}) with SHA-256 & perceptual fingerprints",
    )
    return _to_media_public(media_doc, fp_doc, None)


@router.get("", response_model=MediaListResponse)
async def list_media(
    search: str = Query(default="", max_length=120),
    media_type: str = Query(default="all"),
    media_status: str = Query(default="all", alias="status"),
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=12, ge=1, le=50),
    current_user: dict[str, Any] = Depends(get_current_user),
) -> MediaListResponse:
    db = get_database()
    query: dict[str, Any] = {"owner_id": current_user["user_id"]}
    if media_type in {"image", "video"}:
        query["media_type"] = media_type
    if media_status in {"registered", "watermarked", "flagged"}:
        query["status"] = media_status
    if search.strip():
        escaped = search.strip()
        query["$or"] = [
            {"media_id": {"$regex": escaped, "$options": "i"}},
            {"original_filename": {"$regex": escaped, "$options": "i"}},
        ]

    total = await db.registered_media.count_documents(query)
    skip = (page - 1) * page_size
    docs = (
        await db.registered_media.find(query, {"_id": 0})
        .sort("created_at", -1)
        .skip(skip)
        .limit(page_size)
        .to_list(length=page_size)
    )

    media_ids = [d["media_id"] for d in docs]
    fp_list = await db.media_fingerprints.find(
        {"media_id": {"$in": media_ids}}, {"_id": 0, "embedding_vector": 0, "frame_fingerprints": 0}
    ).to_list(length=len(media_ids) + 1)
    # Also fetch whether embedding_vector exists using projection
    fp_emb_flags = await db.media_fingerprints.find(
        {"media_id": {"$in": media_ids}},
        {"_id": 0, "media_id": 1, "embedding_model": 1},
    ).to_list(length=len(media_ids) + 1)
    emb_map = {f["media_id"]: bool(f.get("embedding_model")) for f in fp_emb_flags}
    fp_map = {}
    for f in fp_list:
        if emb_map.get(f["media_id"]):
            f["embedding_vector"] = [1.0]  # lightweight presence indicator
        fp_map[f["media_id"]] = f

    wm_list = (
        await db.watermark_records.find({"media_id": {"$in": media_ids}}, {"_id": 0})
        .sort("created_at", -1)
        .to_list(length=len(media_ids) * 2 + 1)
    )
    wm_map: dict[str, dict[str, Any]] = {}
    for w in wm_list:
        wm_map.setdefault(w["media_id"], w)

    items = [
        _to_media_public(d, fp_map.get(d["media_id"]), wm_map.get(d["media_id"]))
        for d in docs
    ]
    return MediaListResponse(items=items, total=total, page=page, page_size=page_size)


@router.get("/{media_id}", response_model=MediaDetailResponse)
async def get_media_detail(
    media_id: str,
    current_user: dict[str, Any] = Depends(get_current_user),
) -> MediaDetailResponse:
    db = get_database()
    owner_id = current_user["user_id"]
    media_doc = await db.registered_media.find_one(
        {"media_id": media_id, "owner_id": owner_id}, {"_id": 0}
    )
    if not media_doc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Media record not found.")

    fp_doc = await db.media_fingerprints.find_one({"media_id": media_id, "owner_id": owner_id}, {"_id": 0})
    wm_doc = await db.watermark_records.find_one(
        {"media_id": media_id, "owner_id": owner_id}, {"_id": 0}, sort=[("created_at", -1)]
    )
    analyses = (
        await db.analysis_results.find(
            {
                "owner_id": owner_id,
                "$or": [{"target_media_id": media_id}, {"reference_media_id": media_id}],
            },
            {"_id": 0},
        )
        .sort("created_at", -1)
        .limit(10)
        .to_list(length=10)
    )
    base = _to_media_public(media_doc, fp_doc, wm_doc)
    return MediaDetailResponse(
        **base.model_dump(),
        metadata=media_doc.get("metadata", {}),
        recent_analyses=analyses,
    )


@router.get("/{media_id}/file")
async def get_media_file(
    media_id: str,
    current_user: dict[str, Any] = Depends(get_current_user),
) -> FileResponse:
    db = get_database()
    media_doc = await db.registered_media.find_one(
        {"media_id": media_id, "owner_id": current_user["user_id"]}, {"_id": 0}
    )
    if not media_doc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Media record not found.")

    abs_path = resolve_vault_path(media_doc["stored_path"])
    if not abs_path.exists():
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Stored media file missing.")

    return FileResponse(
        path=str(abs_path),
        media_type=media_doc["mime_type"],
        filename=media_doc["original_filename"],
    )


@router.delete("/{media_id}")
async def delete_media(
    media_id: str,
    current_user: dict[str, Any] = Depends(get_current_user),
) -> dict[str, str]:
    db = get_database()
    owner_id = current_user["user_id"]
    media_doc = await db.registered_media.find_one({"media_id": media_id, "owner_id": owner_id})
    if not media_doc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Media record not found.")

    delete_vault_file(media_doc.get("stored_path"))
    wm_docs = await db.watermark_records.find({"media_id": media_id, "owner_id": owner_id}).to_list(20)
    for wm in wm_docs:
        delete_vault_file(wm.get("watermarked_path"))

    await db.registered_media.delete_one({"media_id": media_id, "owner_id": owner_id})
    await db.media_fingerprints.delete_many({"media_id": media_id, "owner_id": owner_id})
    await db.watermark_records.delete_many({"media_id": media_id, "owner_id": owner_id})

    await log_activity(
        owner_id=owner_id,
        action="DELETE_MEDIA",
        media_id=media_id,
        summary=f"Deleted registered media '{media_doc['original_filename']}' ({media_id})",
        status="warning",
    )
    return {"message": f"Media '{media_id}' removed."}
