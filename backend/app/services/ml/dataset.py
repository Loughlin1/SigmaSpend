# app/services/ml/dataset.py
"""Turns categorised transactions into examples the category classifier can learn from."""
import datetime
import logging
import re
from dataclasses import dataclass
from typing import List, Optional, Tuple

from sqlalchemy.orm import Session

from app.models.category import Category
from app.models.category_rules import CategoryRule
from app.models.expense import CATEGORY_FROM_RULE, CATEGORY_FROM_USER, Expense
from app.services.ingestion.classifier import match_rule_based_category
from app.services.progress import Report, no_report

# match_rule_based_category logs every match, which would flood the log here.
_silent = logging.getLogger("sigmaspend.ml.silent")
_silent.disabled = True


# "may" and short forms like "sat", "sun" and "mar" are left alone: they can be part of a name.
_DATE_WORDS = set(
    "january february march april june july august september october november december "
    "jan feb apr jun jul aug sept oct nov dec "
    "monday tuesday wednesday thursday friday saturday sunday".split()
)


@dataclass(frozen=True)
class Example:
    description: str
    amount: float
    is_income: bool
    account_id: int
    date: datetime.date
    category_id: Optional[int] = None  # None: not categorised, so only good for predicting
    source: Optional[str] = None
    id: Optional[int] = None  # the transaction's
    covered_by_rule: bool = False  # one of today's rules would file it, so it needs no suggestion

    @property
    def merchant(self) -> str:
        return merchant_key(self.description)


def merchant_key(description: str) -> str:
    """The description without the parts that change from one visit to the next: words with
    digits in them (store numbers, dates, references), month and day names, and punctuation."""
    text = description.lower()
    words = [re.sub(r"[^\w]", "", w) for w in text.split() if not re.search(r"\d", w)]
    return " ".join(w for w in words if w and w not in _DATE_WORDS) or " ".join(text.split())


def load_examples(db: Session, report: Report = no_report) -> List[Example]:
    """Every categorised transaction, oldest first. Split and linked ones are left out: their
    description covers several categories, or belongs to someone paying a purchase back."""
    rules = db.query(CategoryRule).all()
    category_ids = {name.lower(): id_ for id_, name in db.query(Category.id, Category.name)}
    expenses = (
        db.query(Expense)
        .filter(Expense.category_id.isnot(None), ~Expense.splits.any())
        .order_by(Expense.date, Expense.id)
        .all()
    )
    examples = []
    for index, e in enumerate(expenses):
        report(index / len(expenses))
        rule_category_id = None
        if rules:
            name = match_rule_based_category(e, rules, _silent)
            rule_category_id = category_ids.get(name.lower())
        # Not recorded for older transactions: if a rule agrees with the category, assume it set it.
        source = e.category_source or (
            CATEGORY_FROM_RULE if rule_category_id == e.category_id else CATEGORY_FROM_USER
        )
        examples.append(Example(
            description=e.description, amount=e.amount, is_income=bool(e.is_income),
            account_id=e.account_id, date=e.date, category_id=e.category_id,
            source=source, id=e.id, covered_by_rule=rule_category_id is not None,
        ))
    return examples


def load_uncategorised(db: Session) -> List[Tuple[int, Example]]:
    """(transaction id, example) for everything with no category to suggest one for."""
    expenses = db.query(Expense).filter(Expense.category_id.is_(None), ~Expense.splits.any()).all()
    return [
        (e.id, Example(description=e.description, amount=e.amount, is_income=bool(e.is_income),
                       account_id=e.account_id, date=e.date))
        for e in expenses
    ]
