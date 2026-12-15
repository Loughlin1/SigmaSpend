import logging
from typing import List

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.api import deps
from app.schemas.pay_period import PayPeriodUpdate, PayPeriodResponse
from app.services.pay_period import PayPeriodService

logger = logging.getLogger("sigmaspend")
router = APIRouter()


@router.get("/", response_model=List[PayPeriodResponse])
def list_pay_periods(db: Session = Depends(deps.get_db)):
    """Every pay change, oldest first. Each applies until the next one starts."""
    return PayPeriodService.list_all(db)


@router.put("/{month}", response_model=PayPeriodResponse)
def set_pay_from(month: str, payload: PayPeriodUpdate, db: Session = Depends(deps.get_db)):
    """Set the pay that applies from `month` (YYYY-MM) onward."""
    return PayPeriodService.set_from(db, month, payload.model_dump(exclude_unset=True))


@router.delete("/{month}", status_code=204)
def delete_pay_period(month: str, db: Session = Depends(deps.get_db)):
    PayPeriodService.delete(db, month)
