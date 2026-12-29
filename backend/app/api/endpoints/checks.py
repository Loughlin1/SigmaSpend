# backend/app/api/endpoints/checks.py
from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.api import deps
from app.schemas.check import CheckResult, CheckSummary, FlagIds, FlagsChanged
from app.services.check import CheckService

router = APIRouter()


@router.get("/", response_model=CheckSummary)
def read_summary(db: Session = Depends(deps.get_db)):
    return CheckService.summary(db)


@router.post("/run", response_model=CheckResult)
def run_checks(db: Session = Depends(deps.get_db)):
    return CheckService.run(db)


@router.post("/dismiss", response_model=FlagsChanged)
def dismiss_flags(payload: FlagIds, db: Session = Depends(deps.get_db)):
    return {"updated": CheckService.set_dismissed(db, payload.flag_ids, True)}


@router.post("/reopen", response_model=FlagsChanged)
def reopen_flags(payload: FlagIds, db: Session = Depends(deps.get_db)):
    return {"updated": CheckService.set_dismissed(db, payload.flag_ids, False)}
