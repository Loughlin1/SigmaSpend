# app/services/suggestion.py
import logging
from threading import Lock
from typing import Iterable, List

from sqlalchemy.orm import Session

from app.exceptions import BadRequestError
from app.models.category_suggestion import ACCEPTED, PENDING, REJECTED, CategorySuggestion
from app.models.expense import CATEGORY_FROM_SUGGESTION, Expense
from app.schemas.suggestion import SuggestionPick
from app.services.progress import Report, no_report, part_of

logger = logging.getLogger("sigmaspend")

# Below this a suggestion is wrong too often to be worth showing.
SHOWN_FROM = 0.5
# From here suggestions are right often enough to accept several at once.
CONFIDENT_FROM = 0.8

_refreshing = Lock()


class SuggestionService:
    """Suggested categories for uncategorised transactions. Nothing is filed until it's accepted."""

    @staticmethod
    def open_filter() -> list:
        """The transactions with a suggestion waiting, as conditions on Expense."""
        return [
            Expense.category_id.is_(None),
            ~Expense.splits.any(),
            Expense.suggestions.any(CategorySuggestion.status == PENDING),
        ]

    @staticmethod
    def _open(db: Session):
        return (
            db.query(CategorySuggestion)
            .join(Expense, Expense.id == CategorySuggestion.expense_id)
            .filter(CategorySuggestion.status == PENDING, Expense.category_id.is_(None), ~Expense.splits.any())
        )

    @staticmethod
    def summary(db: Session) -> dict:
        waiting = SuggestionService._open(db)
        return {
            "pending": waiting.count(),
            "confident": waiting.filter(CategorySuggestion.confidence >= CONFIDENT_FROM).count(),
            "uncategorised": db.query(Expense).filter(Expense.category_id.is_(None), ~Expense.splits.any()).count(),
            "confident_from": CONFIDENT_FROM,
        }

    @staticmethod
    def refresh(db: Session, report: Report = no_report) -> dict:
        """Learn from everything categorised so far, then replace the waiting suggestions."""
        # scikit-learn is slow to import, so it's only loaded when suggestions are asked for.
        from app.services.ml.classifier import CategoryClassifier, NotEnoughDataError
        from app.services.ml.dataset import load_examples, load_uncategorised
        report(0.1)

        with _refreshing:
            # Learn first and write after, so that failing to learn changes nothing.
            uncategorised = load_uncategorised(db)
            predictions = []
            if uncategorised:
                try:
                    classifier = CategoryClassifier().fit(
                        load_examples(db, part_of(report, 0.1, 0.3)), part_of(report, 0.3, 0.95))
                except NotEnoughDataError as e:
                    raise BadRequestError(f"Can't suggest categories yet. {e}")
                if not classifier.is_calibrated:
                    raise BadRequestError(
                        "Can't suggest categories yet. It needs more categorised transactions to know how sure to be.")
                predictions = classifier.predict([example for _, example in uncategorised])

            SuggestionService._settle(db)
            decided = {(s.expense_id, s.category_id) for s in db.query(CategorySuggestion)}
            for (expense_id, _), p in zip(uncategorised, predictions):
                if p.confidence >= SHOWN_FROM and (expense_id, p.category_id) not in decided:
                    db.add(CategorySuggestion(expense_id=expense_id, category_id=p.category_id,
                                              confidence=p.confidence, status=PENDING))
            db.commit()
        result = SuggestionService.summary(db)
        logger.info(f"[suggestions] {result['pending']} suggested for {result['uncategorised']} uncategorised")
        return result

    @staticmethod
    def _settle(db: Session) -> None:
        """Clear the waiting suggestions. If the transaction has been categorised another way
        since, that answers the suggestion, so it's kept as decided. Doesn't commit."""
        for s in db.query(CategorySuggestion).filter(CategorySuggestion.status == PENDING).all():
            if s.expense is None or s.expense.category_id is None or s.expense.splits:
                db.delete(s)
            else:
                s.status = ACCEPTED if s.expense.category_id == s.category_id else REJECTED
        db.flush()

    @staticmethod
    def after_import(db: Session, import_batch: str, report: Report = no_report) -> int:
        """Refresh after a statement import, and count the suggestions for its transactions.
        The import has already worked, so a problem here is logged and never raised."""
        try:
            SuggestionService.refresh(db, report)
            return SuggestionService._open(db).filter(Expense.import_batch == import_batch).count()
        except BadRequestError:
            logger.info("[suggestions] Not enough categorised transactions to suggest from yet")
        except Exception as e:  # the message could quote a transaction, so it isn't logged
            db.rollback()
            logger.warning(f"[suggestions] Couldn't suggest categories after an import: {type(e).__name__}")
        return 0

    @staticmethod
    def accept(db: Session, items: List[SuggestionPick]) -> int:
        """File these under their suggestion. Any that changed since they were shown are left alone."""
        shown = {i.expense_id: i.category_id for i in items}
        updated = 0
        for s in SuggestionService._open(db).filter(CategorySuggestion.expense_id.in_(shown)).all():
            if s.category_id == shown[s.expense_id]:
                s.status = ACCEPTED
                expense = db.get(Expense, s.expense_id)
                expense.category_id = s.category_id
                expense.category_source = CATEGORY_FROM_SUGGESTION
                updated += 1
        db.commit()
        return updated

    @staticmethod
    def reject(db: Session, expense_ids: List[int]) -> int:
        waiting = SuggestionService._open(db).filter(CategorySuggestion.expense_id.in_(expense_ids)).all()
        for s in waiting:
            s.status = REJECTED
        db.commit()
        return len(waiting)

    @staticmethod
    def restore(db: Session, items: List[SuggestionPick]) -> int:
        """Undo accepting or rejecting: the suggestion waits again. A transaction whose category
        has been changed since is left alone."""
        shown = {i.expense_id: i.category_id for i in items}
        waiting = {
            expense_id for (expense_id,) in db.query(CategorySuggestion.expense_id).filter(
                CategorySuggestion.expense_id.in_(shown), CategorySuggestion.status == PENDING)
        }
        updated = 0
        for s in db.query(CategorySuggestion).filter(
            CategorySuggestion.expense_id.in_(shown), CategorySuggestion.status != PENDING
        ).all():
            if s.category_id != shown[s.expense_id] or s.expense_id in waiting:
                continue
            expense = db.get(Expense, s.expense_id)
            if expense.category_source == CATEGORY_FROM_SUGGESTION and expense.category_id == s.category_id:
                expense.category_id = None
                expense.category_source = None
            if expense.category_id is None:
                s.status = PENDING
                updated += 1
        db.commit()
        return updated

    @staticmethod
    def before_transactions_deleted(db: Session, expense_ids: Iterable[int]) -> None:
        """SQLite can give a deleted id to a new transaction, so its suggestions must go too."""
        db.query(CategorySuggestion).filter(CategorySuggestion.expense_id.in_(list(expense_ids))).delete(
            synchronize_session=False)

    @staticmethod
    def before_categories_deleted(db: Session, category_ids: Iterable[int]) -> None:
        db.query(CategorySuggestion).filter(CategorySuggestion.category_id.in_(list(category_ids))).delete(
            synchronize_session=False)
