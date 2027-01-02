from typing import List, Optional
from fastapi import APIRouter, Depends, HTTPException, UploadFile, File, Query, status
from sqlalchemy.orm import Session
from starlette.concurrency import run_in_threadpool

from app.api.deps import get_db
from app.services.check import CheckService
from app.services.ingestion import UploadService
from app.services.progress import CHECK, READ, SUGGEST, import_stages, track_import
from app.services.suggestion import SuggestionService

import logging
logger = logging.getLogger("sigmaspend")

router = APIRouter()


@router.post("/statement", status_code=status.HTTP_201_CREATED)
async def upload_bank_statement(
    files: List[UploadFile] = File(..., description="Statement files to upload (.csv or .pdf)"),
    account_id: int = Query(..., description="Bank account ID to associate with this import"),
    progress_id: Optional[str] = Query(
        None, pattern=r"^[\w-]{8,64}$",
        description="Any id made up by the caller, to follow this import at /upload/progress/{progress_id}"),
    db: Session = Depends(get_db),
):
    if not files:
        logger.warning("Upload triggered with no files attached.")
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="No files uploaded. Attach one or more CSV or PDF files.",
        )

    file_names = [f.filename for f in files if f.filename]
    logger.info(f"Starting bank statement upload for account '{account_id}'. Files: {file_names}")

    UploadService.validate_extensions(files)
    UploadService.get_active_account(db, account_id)
    with track_import(progress_id) as progress:
        with progress.stage(READ) as report:
            summary = await UploadService.process_files(files, db, account_id, report)
        import_batch = summary["import_batch"]

        summary["suggested"] = 0
        if import_batch and summary["uncategorized"]:
            with progress.stage(SUGGEST) as report:
                summary["suggested"] = await run_in_threadpool(
                    SuggestionService.after_import, db, import_batch, report)
        else:
            progress.skip(SUGGEST)

        summary["flagged"] = 0
        if import_batch:
            with progress.stage(CHECK) as report:
                summary["flagged"] = await run_in_threadpool(
                    CheckService.after_import, db, import_batch, report)
        else:
            progress.skip(CHECK)

    logger.info(
        f"Upload finished for account '{account_id}'. "
        f"Processed {len(files)} file(s). Summary -> Added: {summary['added']}, Skipped: {summary['skipped']}"
    )

    return {
        "status": "success",
        "account_id": account_id,
        "summary": summary,
        "files_processed": len(files),
    }


@router.get("/progress/{progress_id}")
async def get_import_progress(progress_id: str):
    """How far each stage of a running import has got. No stages: it hasn't started, or has ended."""
    return {"stages": import_stages(progress_id)}
