# app/services/check.py
import logging
from datetime import timedelta
from threading import Lock
from typing import Iterable, List, Optional

from sqlalchemy import or_
from sqlalchemy.orm import Session

from app.models.category import Category
from app.models.expense import Expense
from app.models.transaction_flag import AMOUNT, CATEGORY, DUPLICATE, TransactionFlag
from app.services.progress import Report, no_report, part_of
from app.services.savings import SAVINGS_BUCKET

logger = logging.getLogger("sigmaspend")

# Older transactions still teach what's usual, but aren't worth raising now.
CHECKED_DAYS = 365

_checking = Lock()


class CheckService:
    """Transactions worth checking: possible duplicates, unusual amounts and likely misfiling."""

    @staticmethod
    def flagged_filter() -> list:
        """The transactions with an open flag, as conditions on Expense."""
        return [Expense.open_flags.any(), ~Expense.splits.any()]

    @staticmethod
    def summary(db: Session) -> dict:
        return {"flagged": db.query(Expense).filter(*CheckService.flagged_filter()).count()}

    @staticmethod
    def run(db: Session, import_batch: Optional[str] = None, report: Report = no_report) -> dict:
        """Check the last year of transactions, or just one import, replacing their open flags."""
        # scikit-learn is slow to import, so it's only loaded when a check is asked for.
        from app.services.anomalies import find_duplicates, find_unusual_amounts
        from app.services.ml.classifier import NotEnoughDataError
        from app.services.ml.dataset import load_examples
        from app.services.ml.misfiled import PARTS, find_misfiled
        report(0.1)

        with _checking:
            # Split transactions are left out: their amount and category cover several things.
            expenses = db.query(Expense).filter(~Expense.splits.any()).order_by(Expense.date, Expense.id).all()
            if import_batch:
                targets = {e.id for e in expenses if e.import_batch == import_batch}
            else:
                since = expenses[-1].date - timedelta(days=CHECKED_DAYS) if expenses else None
                targets = {e.id for e in expenses if e.date > since}

            categories = db.query(Category).all()
            by_id = {c.id: c for c in categories}
            savings = {
                c.id for c in categories
                if SAVINGS_BUCKET in (c.bucket, by_id[c.parent_id].bucket if c.parent_id in by_id else None)
            }

            flags = [dict(expense_id=d.expense_id, kind=DUPLICATE, other_id=d.other_id)
                     for d in find_duplicates(expenses, targets)]
            report(0.2)
            flags += [dict(expense_id=a.expense_id, kind=AMOUNT, typical_amount=a.typical_amount,
                           typical_for=a.typical_for)
                      for a in find_unusual_amounts(expenses, targets, savings)]
            report(0.3)
            categories_checked = True
            try:
                misfiled = find_misfiled(load_examples(db, part_of(report, 0.3, 0.45)), targets,
                                         {c.id: c.parent_id for c in categories},
                                         parts=1 if import_batch else PARTS,
                                         report=part_of(report, 0.45, 0.95))
                flags += [dict(expense_id=m.expense_id, kind=CATEGORY, suggested_category_id=m.category_id,
                               confidence=m.confidence) for m in misfiled]
            except NotEnoughDataError:
                categories_checked = False

            old = db.query(TransactionFlag).filter(TransactionFlag.dismissed.is_(False))
            if import_batch:
                old = old.filter(TransactionFlag.expense_id.in_(
                    db.query(Expense.id).filter(Expense.import_batch == import_batch).scalar_subquery()))
            old.delete(synchronize_session=False)
            dismissed = {(f.expense_id, f.kind) for f in db.query(TransactionFlag)}
            checked = {e.id: e for e in expenses}
            for flag in flags:
                if (flag["expense_id"], flag["kind"]) not in dismissed:
                    e = checked[flag["expense_id"]]
                    db.add(TransactionFlag(amount=e.amount, category_id=e.category_id, **flag))
            db.commit()
            db.expire_all()

        result = {**CheckService.summary(db), "categories_checked": categories_checked}
        logger.info(f"[checks] {result['flagged']} transactions worth checking")
        return result

    @staticmethod
    def after_import(db: Session, import_batch: str, report: Report = no_report) -> int:
        """Check one statement import, and count its flagged transactions. The import has already
        worked, so a problem here is logged and never raised."""
        try:
            CheckService.run(db, import_batch, report)
            return db.query(Expense).filter(
                Expense.import_batch == import_batch, *CheckService.flagged_filter()).count()
        except Exception as e:  # the message could quote a transaction, so it isn't logged
            db.rollback()
            logger.warning(f"[checks] Couldn't check an import: {type(e).__name__}")
            return 0

    @staticmethod
    def set_dismissed(db: Session, flag_ids: List[int], dismissed: bool) -> int:
        updated = db.query(TransactionFlag).filter(
            TransactionFlag.id.in_(flag_ids), TransactionFlag.dismissed.isnot(dismissed)
        ).update({TransactionFlag.dismissed: dismissed}, synchronize_session=False)
        db.commit()
        return updated

    @staticmethod
    def before_transactions_deleted(db: Session, expense_ids: Iterable[int]) -> None:
        """SQLite can give a deleted id to a new transaction, so flags naming it must go too."""
        ids = list(expense_ids)
        db.query(TransactionFlag).filter(
            or_(TransactionFlag.expense_id.in_(ids), TransactionFlag.other_id.in_(ids))
        ).delete(synchronize_session=False)

    @staticmethod
    def before_categories_deleted(db: Session, category_ids: Iterable[int]) -> None:
        """Flags about a deleted category go. Others only mention it, so they just forget it."""
        ids = list(category_ids)
        db.query(TransactionFlag).filter(
            TransactionFlag.kind == CATEGORY,
            or_(TransactionFlag.category_id.in_(ids), TransactionFlag.suggested_category_id.in_(ids)),
        ).delete(synchronize_session=False)
        db.query(TransactionFlag).filter(TransactionFlag.category_id.in_(ids)).update(
            {TransactionFlag.category_id: None}, synchronize_session=False)
