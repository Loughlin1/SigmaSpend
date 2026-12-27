from typing import Optional

from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.api import deps
from app.schemas.tax import InterestChoice, TaxEntryOut, TaxEntrySave, TaxYearOut
from app.services.tax import TaxService

router = APIRouter()


@router.get("/", response_model=TaxYearOut)
def get_tax_year(
    start_year: Optional[int] = Query(default=None, description="2026 for 2026/27; if left out, the last finished year with anything in it, or the current one"),
    db: Session = Depends(deps.get_db),
):
    """One UK tax year: pay, interest, other income and capital gains, with an estimate of the
    tax owed (England, Wales and Northern Ireland)."""
    return TaxService.year(db, start_year)


@router.post("/{start_year}/entries", response_model=TaxEntryOut, status_code=201)
def add_entry(start_year: int, payload: TaxEntrySave, db: Session = Depends(deps.get_db)):
    """Add income, interest or a capital gain to a tax year."""
    return TaxService.add_entry(db, start_year, payload.model_dump())


@router.put("/entries/{entry_id}", response_model=TaxEntryOut)
def update_entry(entry_id: int, payload: TaxEntrySave, db: Session = Depends(deps.get_db)):
    return TaxService.update_entry(db, entry_id, payload.model_dump())


@router.delete("/entries/{entry_id}", status_code=204)
def delete_entry(entry_id: int, db: Session = Depends(deps.get_db)):
    TaxService.delete_entry(db, entry_id)


@router.put("/bank-accounts/{account_id}", status_code=204)
def set_interest_tax_free(account_id: int, payload: InterestChoice, db: Session = Depends(deps.get_db)):
    """Say whether a bank account's interest is tax-free (a cash ISA, say), in every year."""
    TaxService.set_interest_tax_free(db, account_id, payload.tax_free)
