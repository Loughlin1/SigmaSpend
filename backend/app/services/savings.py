"""Money moved into and out of savings and investments.

The Overview, Budget and Investments all count it here, so they agree. Which way money moved
depends on whose statement it's on: money out of a current account goes into savings, but
money out of a bank account marked as a savings account (`is_savings`) comes out of them.
"""
from dataclasses import dataclass
from datetime import date, timedelta
from typing import Dict, Iterable, List, Optional, Set, Tuple

from sqlalchemy.orm import Session, joinedload

from app.models.category import Category
from app.models.expense import Expense
from app.services.split import lines

SAVINGS_BUCKET = "20_savings"
TRANSFER_DAYS = 5


@dataclass
class Movement:
    """Money in or out of a saving or investing category: a transaction, or one part of a
    split one (so `id` is only unique together with the part's id)."""
    id: Tuple[int, int]
    expense: Expense
    date: date          # when the money moved
    counts_on: date     # when it counts in the monthly figures (see split.lines)
    amount: float
    money_in: bool      # into the bank account whose statement it's on
    category_id: int
    category_name: Optional[str]
    holiday_id: Optional[int] = None
    other: Optional["Movement"] = None  # the other end of a transfer, when that was imported too

    @property
    def account_id(self):
        return self.expense.account_id

    @property
    def account_rel(self):
        return self.expense.account_rel

    @property
    def description(self):
        return self.expense.description

    @property
    def notes(self):
        return self.expense.notes

    @property
    def on_savings_account(self) -> bool:
        return bool(self.account_rel and self.account_rel.is_savings)

    @property
    def is_withdrawal(self) -> bool:
        return self.money_in != self.on_savings_account

    @property
    def put_in(self) -> float:
        """The amount put in to savings: negative when it was taken out."""
        return -float(self.amount) if self.is_withdrawal else float(self.amount)


def pair_transfers(movements: List[Movement], days: int = TRANSFER_DAYS) -> List[Movement]:
    """Count each transfer between two of your own bank accounts once.

    Money arriving in one account is matched with the same amount leaving another within
    `days` days, each at most once, nearest in date first. Both ends must be in the same
    category, unless exactly one is a savings account, when the match is clear without.
    What's left out is:
      - the savings account's end, when only one is a savings account;
      - the arrival, when neither is (taken to be money put in);
      - nothing, when both are: they are a withdrawal and a deposit that cancel out.
    """
    outs: Dict[float, List[Movement]] = {}
    for m in movements:
        if not m.money_in:
            outs.setdefault(round(float(m.amount), 2), []).append(m)
    ins = sorted((m for m in movements if m.money_in), key=lambda m: (m.date, m.id))

    used: Set[Tuple[int, int]] = set()
    dropped: Set[Tuple[int, int]] = set()
    for same_category in (True, False):
        for arrival in ins:
            if arrival.other:
                continue
            options = [
                o for o in outs.get(round(float(arrival.amount), 2), [])
                if o.id not in used and o.account_id != arrival.account_id
                and abs((o.date - arrival.date).days) <= days
                and (o.category_id == arrival.category_id if same_category
                     else o.on_savings_account != arrival.on_savings_account)
            ]
            if not options:
                continue
            out = min(options, key=lambda o: (abs((o.date - arrival.date).days), o.id))
            used.add(out.id)
            out.other, arrival.other = arrival, out
            if not (out.on_savings_account and arrival.on_savings_account):
                dropped.add(out.id if out.on_savings_account else arrival.id)
    return [m for m in movements if m.id not in dropped]


def movements(db: Session, category_ids: Iterable[int], start: Optional[date] = None,
              end: Optional[date] = None) -> List[Movement]:
    """Money in and out of these categories between two dates (either may be None), newest
    first, with each transfer between your own accounts counted once."""
    ids = set(category_ids)
    if not ids:
        return []
    # By the date the money moved, since balances are compared with it.
    # Look a few days past the range so a transfer that crosses its edge still pairs.
    pad = timedelta(days=TRANSFER_DAYS)
    line = lines().c
    q = (
        db.query(Expense, line.split_id, line.amount, line.category_id, line.holiday_id, line.date, Category.name)
        .join(line.expense_id.table, line.expense_id == Expense.id)
        .outerjoin(Category, Category.id == line.category_id)
        .options(joinedload(Expense.account_rel))
        .filter(line.category_id.in_(ids))
    )
    if start:
        q = q.filter(line.bank_date >= start - pad)
    if end:
        q = q.filter(line.bank_date <= end + pad)
    wider = [
        Movement(id=(e.id, split_id or 0), expense=e, date=e.date, counts_on=counts_on, amount=amount,
                 money_in=bool(e.is_income), category_id=category_id, category_name=name, holiday_id=holiday_id)
        for e, split_id, amount, category_id, holiday_id, counts_on, name
        in q.order_by(Expense.date.desc(), Expense.id.desc(), line.split_id)
    ]
    return [m for m in pair_transfers(wider)
            if (not start or m.date >= start) and (not end or m.date <= end)]
