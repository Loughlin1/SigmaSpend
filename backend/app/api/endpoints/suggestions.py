# backend/app/api/endpoints/suggestions.py
from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.api import deps
from app.schemas.suggestion import SuggestionAccept, SuggestionIds, SuggestionsChanged, SuggestionSummary
from app.services.suggestion import SuggestionService

router = APIRouter()


@router.get("/", response_model=SuggestionSummary)
def read_summary(db: Session = Depends(deps.get_db)):
    return SuggestionService.summary(db)


@router.post("/refresh", response_model=SuggestionSummary)
def refresh_suggestions(db: Session = Depends(deps.get_db)):
    return SuggestionService.refresh(db)


@router.post("/accept", response_model=SuggestionsChanged)
def accept_suggestions(payload: SuggestionAccept, db: Session = Depends(deps.get_db)):
    return {"updated": SuggestionService.accept(db, payload.items)}


@router.post("/reject", response_model=SuggestionsChanged)
def reject_suggestions(payload: SuggestionIds, db: Session = Depends(deps.get_db)):
    return {"updated": SuggestionService.reject(db, payload.expense_ids)}


@router.post("/restore", response_model=SuggestionsChanged)
def restore_suggestions(payload: SuggestionAccept, db: Session = Depends(deps.get_db)):
    return {"updated": SuggestionService.restore(db, payload.items)}
