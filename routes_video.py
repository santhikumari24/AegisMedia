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
from app.models.report import VideoAnalysisResponse, VideoFrameMatch
from app.services.audit import log_activity
from app.services.video_analyzer import analyze_video_file

router = APIRouter(prefix="/video", tags=["Video Forensics"])


@router.post("/analyze", response_model=VideoAnalysisResponse)
async def analyze_video(
    file: UploadFile | None = File(default=None),
    media_id: str | None = Form(default=None),
    current_user: dict[str, Any] = Depends(get_current_user),
) -> VideoAnalysisResponse:
    owner_id = current_user["user_id"]
    db = get_database()

    if file is None and not media_id:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Provide either a video upload (MP4/MOV) or a registered Media ID.",
        )

    target_media_id: str | None = None
    if media_id:
        media_doc = await db.registered_media.find_one(
            {"media_id": media_id.strip(), "owner_id": owner_id}, {"_id": 0}
        )
        if not media_doc:
            raise HTTPException(status_code=404, detail="Registered video not found.")
        if media_doc["media_type"] != "video":
            raise HTTPException(status_code=400, detail="Specified Media ID is not a video.")
        video_path = resolve_vault_path(media_doc["stored_path"])
        filename = media_doc["original_filename"]
        target_media_id = media_doc["media_id"]
    else:
        assert file is not None
        content, safe_name, media_type, ext, _ = await read_validated_upload(file, allow_video=True)
        if media_type != "video":
            raise HTTPException(status_code=400, detail="Video analysis accepts MP4 or MOV files.")
        rel_path = save_vault_bytes("originals", ext, content)
        video_path = resolve_vault_path(rel_path)
        filename = safe_name

    # Gather registered image & video-frame fingerprints (excluding the same media_id if re-scanning)
    media_docs = await db.registered_media.find(
        {"owner_id": owner_id},
        {"_id": 0, "media_id": 1, "original_filename": 1, "media_type": 1},
    ).to_list(length=500)
    media_name_map = {m["media_id"]: m["original_filename"] for m in media_docs}

    fp_docs = await db.media_fingerprints.find(
        {"owner_id": owner_id},
        {
            "_id": 0,
            "media_id": 1,
            "sha256": 1,
            "phash": 1,
            "dhash": 1,
            "embedding_vector": 1,
            "frame_fingerprints": 1,
        },
    ).to_list(length=500)

    candidates: list[dict[str, Any]] = []
    for fp in fp_docs:
        m_id = fp["media_id"]
        if target_media_id and m_id == target_media_id:
            continue
        m_name = media_name_map.get(m_id, m_id)
        if fp.get("phash") or fp.get("sha256"):
            candidates.append(
                {
                    "media_id": m_id,
                    "original_filename": m_name,
                    "sha256": fp.get("sha256"),
                    "phash": fp.get("phash"),
                    "dhash": fp.get("dhash"),
                    "embedding_vector": fp.get("embedding_vector"),
                }
            )
        for fr in fp.get("frame_fingerprints", []):
            candidates.append(
                {
                    "media_id": m_id,
                    "original_filename": f"{m_name} [frame {fr.get('frame_index')}]",
                    "sha256": fr.get("sha256"),
                    "phash": fr.get("phash"),
                    "dhash": fr.get("dhash"),
                    "embedding_vector": fr.get("embedding_vector"),
                }
            )

    analysis_id = uuid.uuid4().hex
    res = await run_in_threadpool(
        analyze_video_file,
        video_path=video_path,
        analysis_id=analysis_id,
        registered_candidates=candidates,
    )

    frame_paths_map = {
        str(fr["frame_index"]): fr["rel_path"] for fr in res["frames"]
    }

    def _to_frame_model(fr: dict[str, Any]) -> VideoFrameMatch:
        return VideoFrameMatch(
            frame_index=fr["frame_index"],
            timestamp_sec=fr["timestamp_sec"],
            timestamp_formatted=fr["timestamp_formatted"],
            sha256=fr["sha256"],
            phash=fr["phash"],
            dhash=fr["dhash"],
            matched_media_id=fr["matched_media_id"],
            matched_filename=fr["matched_filename"],
            similarity_score=fr["similarity_score"],
            flag_reason=fr["flag_reason"],
            thumbnail_url=f"/api/video/frame/{analysis_id}/{fr['frame_index']}",
        )

    frames_out = [_to_frame_model(fr) for fr in res["frames"]]
    suspicious_out = [_to_frame_model(fr) for fr in res["suspicious_frames"]]
    now = datetime.now(timezone.utc)

    await db.analysis_results.insert_one(
        {
            "analysis_id": analysis_id,
            "owner_id": owner_id,
            "analysis_type": "video_analysis",
            "target_media_id": target_media_id,
            "reference_media_id": suspicious_out[0].matched_media_id if suspicious_out else None,
            "classification": res["classification"],
            "confidence_or_score": (
                max((s.similarity_score for s in suspicious_out), default=0.0)
            ),
            "details": {
                "filename": filename,
                "metadata": res["metadata"],
                "ffmpeg_used": res["ffmpeg_used"],
                "total_frames_extracted": res["total_frames_extracted"],
                "suspicious_frames_count": res["suspicious_frames_count"],
                "suspicious_frames": [s.model_dump() for s in suspicious_out],
                "frame_paths": frame_paths_map,
            },
            "report_pdf_path": None,
            "created_at": now,
        }
    )

    await log_activity(
        owner_id=owner_id,
        action="VIDEO_SCAN",
        media_id=target_media_id,
        summary=f"Video scan on '{filename}': {res['total_frames_extracted']} frames analyzed, {res['suspicious_frames_count']} flagged",
        status="warning" if suspicious_out else "success",
    )

    return VideoAnalysisResponse(
        analysis_id=analysis_id,
        media_id=target_media_id,
        filename=filename,
        metadata=res["metadata"],
        ffmpeg_used=res["ffmpeg_used"],
        total_frames_extracted=res["total_frames_extracted"],
        suspicious_frames_count=res["suspicious_frames_count"],
        classification=res["classification"],
        frames=frames_out,
        suspicious_frames=suspicious_out,
        created_at=now,
    )


@router.get("/frame/{analysis_id}/{frame_index}")
async def get_video_frame_thumbnail(
    analysis_id: str,
    frame_index: int,
    current_user: dict[str, Any] = Depends(get_current_user),
) -> FileResponse:
    db = get_database()
    doc = await db.analysis_results.find_one(
        {"analysis_id": analysis_id, "owner_id": current_user["user_id"]}, {"_id": 0}
    )
    if not doc:
        raise HTTPException(status_code=404, detail="Video analysis record not found.")

    frame_paths = doc.get("details", {}).get("frame_paths", {})
    rel_path = frame_paths.get(str(frame_index))
    if not rel_path:
        raise HTTPException(status_code=404, detail="Frame thumbnail not found.")

    abs_path = resolve_vault_path(rel_path)
    if not abs_path.exists():
        raise HTTPException(status_code=404, detail="Frame thumbnail missing from vault.")

    return FileResponse(path=str(abs_path), media_type="image/jpeg")
