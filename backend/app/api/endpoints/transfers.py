# backend/app/api/endpoints/transfers.py
from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.api import deps
from app.schemas.transfer import TransferMatch, TransferSummary
from app.services.expense import ExpenseService
from app.services.transfer import TransferService

router = APIRouter()


@router.get("/", response_model=TransferSummary)
def read_summary(db: Session = Depends(deps.get_db)):
    return TransferService.summary(db)


@router.get("/{expense_id}", response_model=TransferMatch)
def read_match(expense_id: int, db: Session = Depends(deps.get_db)):
    return TransferService.for_expense(db, ExpenseService.get_by_id(db, expense_id))
