import logging
import re
from datetime import date
from typing import List, Optional

from sqlalchemy.orm import Session

from app.exceptions import BadRequestError, NotFoundError
from app.models.pay_period import PayPeriod

logger = logging.getLogger("sigmaspend")

_MONTH = re.compile(r"^(\d{4})-(0[1-9]|1[0-2])$")
PAY_FIELDS = ("monthly_net_income", "monthly_gross_income", "monthly_hours")
NULLABLE_FIELDS = {"monthly_gross_income", "monthly_hours"}


def parse_month(month: str) -> date:
    """'2026-09' → date(2026, 9, 1)."""
    m = _MONTH.match(month or "")
    if not m:
        raise BadRequestError(f"'{month}' isn't a month. Use YYYY-MM, e.g. 2026-09.")
    return date(int(m.group(1)), int(m.group(2)), 1)


class PayPeriodService:
    @staticmethod
    def list_all(db: Session) -> List[PayPeriod]:
        return db.query(PayPeriod).order_by(PayPeriod.effective_from).all()

    @staticmethod
    def in_effect(db: Session, on: date) -> Optional[PayPeriod]:
        """The pay period covering `on`, or None if it's before the first one."""
        return (
            db.query(PayPeriod)
            .filter(PayPeriod.effective_from <= on)
            .order_by(PayPeriod.effective_from.desc())
            .first()
        )

    @staticmethod
    def set_from(db: Session, month: str, changes: dict) -> PayPeriod:
        """Set the pay that applies from `month` until the next change."""
        start = parse_month(month)
        row = db.query(PayPeriod).filter(PayPeriod.effective_from == start).first()
        if not row:
            before = PayPeriodService.in_effect(db, start)
            row = PayPeriod(effective_from=start, monthly_net_income=0)
            if before:
                for field in PAY_FIELDS:
                    setattr(row, field, getattr(before, field))
            db.add(row)
        for field, value in changes.items():
            if value is None and field not in NULLABLE_FIELDS:
                continue
            setattr(row, field, value)
        db.commit()
        db.refresh(row)
        logger.info("Set pay from %s", month)
        return row

    @staticmethod
    def delete(db: Session, month: str) -> None:
        start = parse_month(month)
        row = db.query(PayPeriod).filter(PayPeriod.effective_from == start).first()
        if not row:
            raise NotFoundError(f"No pay change starts in {month}.")
        db.delete(row)
        db.commit()
        logger.info("Removed pay change from %s", month)
