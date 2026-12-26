import logging
from typing import List, Optional

from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.api import deps
from app.exceptions import BadRequestError
from app.schemas.investment import (
    AccountBalanceResponse, AccountGroupCreate, AccountGroupResponse, AccountGroupUpdate, BalancesUpdate,
    InvestmentAccountCreate, InvestmentAccountResponse, InvestmentAccountUpdate, InvestmentSummary,
    InvestmentTransactionList, MatchPreview, clean_terms,
)
from app.services.investment import InvestmentService

logger = logging.getLogger("sigmaspend")
router = APIRouter()


@router.get("/summary", response_model=InvestmentSummary)
def get_summary(months: int = Query(6, ge=1, le=24), db: Session = Depends(deps.get_db)):
    """Accounts with their latest balances, totals over time (money put in vs growth),
    and the average monthly amount moved into investing and saving categories over
    the last `months` months."""
    return InvestmentService.summary(db, months)


@router.get("/transactions", response_model=InvestmentTransactionList)
def list_transactions(
    start_date: Optional[str] = Query(None, description="YYYY-MM-DD"),
    end_date: Optional[str] = Query(None, description="YYYY-MM-DD"),
    db: Session = Depends(deps.get_db),
):
    """Transactions in the investing and saving categories, newest first: money out
    (deposits) and money in (withdrawals), with both totalled."""
    return InvestmentService.transactions(db, start_date, end_date)


@router.get("/match-preview", response_model=MatchPreview)
def match_preview(
    terms: List[str] = Query(default=[], description="Words to look for in transaction descriptions"),
    account_id: Optional[int] = Query(None, description="The account being edited, left out of the others"),
    db: Session = Depends(deps.get_db),
):
    """How many transactions in the investing and saving categories these words would
    link to an account, with a few examples."""
    try:
        cleaned = clean_terms(terms) or []
    except ValueError as err:
        raise BadRequestError(str(err)) from err
    return InvestmentService.match_preview(db, cleaned, account_id)


@router.get("/accounts", response_model=List[InvestmentAccountResponse])
def list_accounts(db: Session = Depends(deps.get_db)):
    return InvestmentService.list_accounts(db)


@router.post("/accounts", response_model=InvestmentAccountResponse, status_code=201)
def create_account(payload: InvestmentAccountCreate, db: Session = Depends(deps.get_db)):
    return InvestmentService.create_account(db, payload.model_dump())


@router.put("/accounts/{account_id}", response_model=InvestmentAccountResponse)
def update_account(account_id: int, payload: InvestmentAccountUpdate, db: Session = Depends(deps.get_db)):
    """Rename, change type or provider, or close / reopen an account. Fields left out are kept."""
    return InvestmentService.update_account(db, account_id, payload.model_dump(exclude_unset=True))


@router.delete("/accounts/{account_id}", status_code=204)
def delete_account(account_id: int, db: Session = Depends(deps.get_db)):
    """Delete an account and all its balances."""
    InvestmentService.delete_account(db, account_id)


@router.get("/groups", response_model=List[AccountGroupResponse])
def list_groups(db: Session = Depends(deps.get_db)):
    """Account groups, by name, each with the ids of its accounts."""
    return InvestmentService.list_groups(db)


@router.post("/groups", response_model=AccountGroupResponse, status_code=201)
def create_group(payload: AccountGroupCreate, db: Session = Depends(deps.get_db)):
    return InvestmentService.create_group(db, payload.model_dump())


@router.put("/groups/{group_id}", response_model=AccountGroupResponse)
def update_group(group_id: int, payload: AccountGroupUpdate, db: Session = Depends(deps.get_db)):
    """Rename a group or replace its accounts. Fields left out are kept."""
    return InvestmentService.update_group(db, group_id, payload.model_dump(exclude_unset=True))


@router.delete("/groups/{group_id}", status_code=204)
def delete_group(group_id: int, db: Session = Depends(deps.get_db)):
    """Delete a group; its accounts are kept."""
    InvestmentService.delete_group(db, group_id)


@router.put("/balances/{day}", response_model=List[AccountBalanceResponse])
def set_balances(day: str, payload: BalancesUpdate, db: Session = Depends(deps.get_db)):
    """Save balances on `day` (YYYY-MM-DD) for the accounts given; a null balance
    removes that account's balance on the day. Returns every balance on the day."""
    return InvestmentService.set_balances(db, day, [e.model_dump() for e in payload.balances])


@router.delete("/balances/{day}", status_code=204)
def delete_balances(day: str, db: Session = Depends(deps.get_db)):
    """Remove every account's balance on `day`."""
    InvestmentService.delete_balances(db, day)
