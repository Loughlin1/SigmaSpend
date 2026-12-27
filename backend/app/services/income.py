import logging
from datetime import date
from sqlalchemy.orm import Session

from app.exceptions import BadRequestError
from app.models.category import Category as CategoryModel
from app.models.income_settings import IncomeSettings as IncomeModel

logger = logging.getLogger("sigmaspend")

# Fields that may be cleared (sent as null). The rest keep a value.
NULLABLE_FIELDS = {"birth_date", "pay_category_ids", "investment_category_ids", "savings_category_ids",
                   "interest_category_ids"}
CATEGORY_LIST_FIELDS = ("pay_category_ids", "investment_category_ids", "savings_category_ids",
                        "interest_category_ids")


class IncomeService:
    @staticmethod
    def get_or_create(db: Session) -> IncomeModel:
        row = db.query(IncomeModel).first()
        if not row:
            row = IncomeModel(annual_return_pct=7, retirement_age=67, savings_interest_pct=0)
            db.add(row)
            db.commit()
            db.refresh(row)
        return row

    @staticmethod
    def update(db: Session, changes: dict) -> IncomeModel:
        """Apply a partial update. `changes` holds only the fields the client sent."""
        birth_date = changes.get("birth_date")
        if birth_date is not None and birth_date > date.today():
            raise BadRequestError("Date of birth can't be in the future.")

        for field in CATEGORY_LIST_FIELDS:
            if field not in changes or changes[field] is None:
                continue
            ids = list(dict.fromkeys(changes[field]))  # drop repeats, keep order
            if ids:
                found = {c.id for c in db.query(CategoryModel.id).filter(CategoryModel.id.in_(ids))}
                missing = [i for i in ids if i not in found]
                if missing:
                    raise BadRequestError(f"Unknown category id(s): {', '.join(map(str, missing))}.")
            changes = {**changes, field: ids}

        row = IncomeService.get_or_create(db)
        for field, value in changes.items():
            if value is None and field not in NULLABLE_FIELDS:
                continue
            setattr(row, field, value)
        db.commit()
        db.refresh(row)
        logger.info("Updated income settings: %s", ", ".join(sorted(changes)) or "nothing")
        return row
