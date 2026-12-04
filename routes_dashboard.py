from __future__ import annotations

from datetime import datetime, timedelta, timezone
from typing import Any

from fastapi import APIRouter, Depends

from app.core.database import get_database
from app.core.security import get_current_user
from app.models.report import DashboardStatsResponse

router = APIRouter(prefix="/dashboard", tags=["Dashboard"])


@router.get("/stats", response_model=DashboardStatsResponse)
async def get_dashboard_stats(
    current_user: dict[str, Any] = Depends(get_current_user),
) -> DashboardStatsResponse:
    db = get_database()
    owner_id = current_user["user_id"]

    total_registered = await db.registered_media.count_documents({"owner_id": owner_id})
    total_verified = await db.registered_media.count_documents(
        {"owner_id": owner_id, "status": "watermarked"}
    )
    total_images = await db.registered_media.count_documents(
        {"owner_id": owner_id, "media_type": "image"}
    )
    total_videos = await db.registered_media.count_documents(
        {"owner_id": owner_id, "media_type": "video"}
    )

    total_suspicious_matches = await db.analysis_results.count_documents(
        {
            "owner_id": owner_id,
            "analysis_type": {"$in": ["copy_identification", "video_analysis"]},
            "classification": {
                "$regex": "Visually Similar|Modified or Suspicious|Exact Match|Suspicious Frame",
                "$options": "i",
            },
        }
    )
    total_tampering_alerts = await db.analysis_results.count_documents(
        {
            "owner_id": owner_id,
            "analysis_type": "tampering",
            "classification": {"$regex": "High Anomaly|Moderate Anomaly", "$options": "i"},
        }
    )

    tamper_count = await db.analysis_results.count_documents(
        {"owner_id": owner_id, "analysis_type": "tampering"}
    )
    copy_count = await db.analysis_results.count_documents(
        {"owner_id": owner_id, "analysis_type": "copy_identification"}
    )
    wm_count = await db.analysis_results.count_documents(
        {"owner_id": owner_id, "analysis_type": "watermark_verify"}
    )
    vid_count = await db.analysis_results.count_documents(
        {"owner_id": owner_id, "analysis_type": "video_analysis"}
    )

    # 7-day daily activity breakdown
    today = datetime.now(timezone.utc).date()
    daily_activity: list[dict[str, Any]] = []
    start_dt = datetime.combine(today - timedelta(days=6), datetime.min.time(), tzinfo=timezone.utc)
    recent_logs_7d = await db.activity_logs.find(
        {"owner_id": owner_id, "created_at": {"$gte": start_dt}},
        {"_id": 0, "created_at": 1, "action": 1},
    ).to_list(length=500)

    for offset in range(6, -1, -1):
        day = today - timedelta(days=offset)
        day_str = day.strftime("%b %d")
        uploads = sum(
            1
            for log in recent_logs_7d
            if log["created_at"].date() == day and log["action"] == "REGISTER_MEDIA"
        )
        scans = sum(
            1
            for log in recent_logs_7d
            if log["created_at"].date() == day
            and log["action"]
            in {"TAMPER_SCAN", "COPY_CHECK", "VIDEO_SCAN", "EXTRACT_WATERMARK"}
        )
        daily_activity.append({"date": day_str, "registrations": uploads, "analyses": scans})

    recent_activity = (
        await db.activity_logs.find({"owner_id": owner_id}, {"_id": 0})
        .sort("created_at", -1)
        .limit(12)
        .to_list(length=12)
    )

    return DashboardStatsResponse(
        total_registered_media=total_registered,
        total_verified_media=total_verified,
        total_suspicious_matches=total_suspicious_matches,
        total_tampering_alerts=total_tampering_alerts,
        media_breakdown={"images": total_images, "videos": total_videos},
        analysis_breakdown={
            "tampering": tamper_count,
            "copy_identification": copy_count,
            "watermark_verify": wm_count,
            "video_analysis": vid_count,
        },
        daily_activity=daily_activity,
        recent_activity=recent_activity,
    )
