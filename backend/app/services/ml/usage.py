# app/services/ml/usage.py
"""How suggestions have done in real use: what you decided about the ones you were shown.
Only reads the database, and the result holds only counts and shares."""
from dataclasses import dataclass, field
from typing import List, Optional, Tuple

from sqlalchemy.orm import Session

from app.models.category_suggestion import ACCEPTED, PENDING, CategorySuggestion
from app.models.expense import Expense
from app.services.ml.evaluation import BANDS, Band
from app.services.suggestion import CONFIDENT_FROM


@dataclass
class Usage:
    decided: int = 0
    right: int = 0  # the transaction has the suggested category now
    changed_later: int = 0  # accepted, but it has a different category (or none) now
    waiting: int = 0  # not decided yet, so not counted either way
    confident: int = 0  # decided ones sure enough to accept several at once
    confident_right: int = 0
    bands: List[Band] = field(default_factory=list)

    @property
    def share_right(self) -> Optional[float]:
        return self.right / self.decided if self.decided else None

    @property
    def confident_share_right(self) -> Optional[float]:
        return self.confident_right / self.confident if self.confident else None


def load_usage(db: Session) -> Usage:
    """A suggestion is right if its transaction has that category today, however it got it, so
    one accepted by mistake and corrected since counts as wrong. Split and linked transactions
    are left out, as their categories belong to their parts."""
    rows = (
        db.query(CategorySuggestion.confidence, CategorySuggestion.status,
                 CategorySuggestion.category_id, Expense.category_id)
        .join(Expense, Expense.id == CategorySuggestion.expense_id)
        .filter(~Expense.splits.any())
        .all()
    )
    usage = Usage()
    decided: List[Tuple[float, bool]] = []
    for confidence, status, suggested, current in rows:
        # One still marked as waiting was answered if the transaction has been categorised since.
        if status == PENDING and current is None:
            usage.waiting += 1
            continue
        right = suggested == current
        decided.append((confidence, right))
        usage.changed_later += status == ACCEPTED and not right

    usage.decided, usage.right = len(decided), sum(right for _, right in decided)
    confident = [right for confidence, right in decided if confidence >= CONFIDENT_FROM]
    usage.confident, usage.confident_right = len(confident), sum(confident)
    for low, high in BANDS:
        band = [d for d in decided if low <= d[0] < high]
        if band:
            usage.bands.append(Band(low, min(high, 1.0), len(band), sum(c for c, _ in band) / len(band),
                                    sum(right for _, right in band) / len(band)))
    return usage
