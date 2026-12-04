from __future__ import annotations

import uuid
from datetime import datetime, timezone
from typing import Any

from fastapi import APIRouter, Depends, HTTPException, Query
from fastapi.responses import FileResponse
from starlette.concurrency import run_in_threadpool

from app.core.database import get_database
from app.core.security import get_current_user
from app.core.storage import resolve_vault_path
from app.models.report import ReportGenerateResponse
from app.services.audit import log_activity
from app.services.pdf_report import generate_forensic_pdf

router = APIRouter(prefix="/reports", tags=["Forensic Reports"])


@router.post("/generate", response_model=ReportGenerateResponse)
async def create_forensic_report(
    analysis_id: str | None = Query(default=None),
    media_id: str | None = Query(default=None),
    current_user: dict[str, Any] = Depends(get_current_user),
) -> ReportGenerateResponse:
    if not analysis_id and not media_id:
        raise HTTPException(
            status_code=400, detail="Provide either analysis_id or media_id to generate a report."
        )

    db = get_database()
    owner_id = current_user["user_id"]

    analysis_doc = None
    if analysis_id:
        analysis_doc = await db.analysis_results.find_one(
            {"analysis_id": analysis_id, "owner_id": owner_id}, {"_id": 0}
        )
        if not analysis_doc:
            raise HTTPException(status_code=404, detail="Analysis record not found.")
        if not media_id:
            media_id = analysis_doc.get("target_media_id") or analysis_doc.get("reference_media_id")

    media_doc = None
    fp_doc = None
    wm_doc = None
    if media_id:
        media_doc = await db.registered_media.find_one(
            {"media_id": media_id, "owner_id": owner_id}, {"_id": 0}
        )
        if not media_doc and not analysis_doc:
            raise HTTPException(status_code=404, detail="Registered media not found.")
        if media_doc:
            fp_doc = await db.media_fingerprints.find_one(
                {"media_id": media_id, "owner_id": owner_id},
                {"_id": 0, "embedding_vector": 0, "frame_fingerprints": 0},
            )
            wm_doc = await db.watermark_records.find_one(
                {"media_id": media_id, "owner_id": owner_id},
                {"_id": 0},
                sort=[("created_at", -1)],
            )
            if not analysis_doc:
                analysis_doc = await db.analysis_results.find_one(
                    {
                        "owner_id": owner_id,
                        "$or": [{"target_media_id": media_id}, {"reference_media_id": media_id}],
                    },
                    {"_id": 0},
                    sort=[("created_at", -1)],
                )

    report_id = f"RPT-{uuid.uuid4().hex[:10].upper()}"
    rel_pdf = await run_in_threadpool(
        generate_forensic_pdf,
        report_id=report_id,
        analyst=current_user,
        media_doc=media_doc,
        fingerprint_doc=fp_doc,
        watermark_doc=wm_doc,
        analysis_doc=analysis_doc,
    )

    now = datetime.now(timezone.utc)
    if analysis_doc:
        await db.analysis_results.update_one(
            {"analysis_id": analysis_doc["analysis_id"], "owner_id": owner_id},
            {"$set": {"report_pdf_path": rel_pdf, "latest_report_id": report_id}},
        )

    await db.reports.insert_one(
        {
            "report_id": report_id,
            "owner_id": owner_id,
            "analysis_id": analysis_doc["analysis_id"] if analysis_doc else None,
            "media_id": media_doc["media_id"] if media_doc else media_id,
            "pdf_path": rel_pdf,
            "created_at": now,
        }
    )

    await log_activity(
        owner_id=owner_id,
        action="EXPORT_PDF",
        media_id=media_doc["media_id"] if media_doc else media_id,
        summary=f"Generated forensic PDF report '{report_id}'",
    )

    return ReportGenerateResponse(
        report_id=report_id,
        analysis_id=analysis_doc["analysis_id"] if analysis_doc else None,
        media_id=media_doc["media_id"] if media_doc else media_id,
        download_url=f"/api/reports/{report_id}/download",
        generated_at=now,
    )


@router.get("/{report_id}/download")
async def download_forensic_report(
    report_id: str,
    current_user: dict[str, Any] = Depends(get_current_user),
) -> FileResponse:
    db = get_database()
    rpt = await db.reports.find_one(
        {"report_id": report_id, "owner_id": current_user["user_id"]}, {"_id": 0}
    )
    if not rpt:
        raise HTTPException(status_code=404, detail="Forensic report not found.")

    abs_path = resolve_vault_path(rpt["pdf_path"])
    if not abs_path.exists():
        raise HTTPException(status_code=404, detail="Generated PDF file missing.")

    return FileResponse(
        path=str(abs_path),
        media_type="application/pdf",
        filename=f"{report_id}_Forensic_Report.pdf",
    )
