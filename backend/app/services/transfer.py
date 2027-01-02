"""Transfers between your own accounts, such as paying off a credit card.

The two sides are matched as they're read, never stored: money leaving one account and the same
amount reaching another within a few days, both filed under Transfers. A matched pair is
neither income nor spending, whichever months its sides fall in. One without its other side
still counts: if an account isn't imported, the payment to it is the only record of that money.

Savings have their own matching (services/savings.py), so Savings-bucket categories are left out.
"""
from collections import defaultdict
from dataclasses import dataclass
from datetime import timedelta
from typing import Dict, Iterable, List, Set

from sqlalchemy import bindparam
from sqlalchemy.orm import Session, joinedload

from app.models.category import Category
from app.models.expense import Expense
from app.services.savings import SAVINGS_BUCKET, TRANSFER_DAYS

TRANSFERS_CATEGORY = "transfers"


def _pence(amount) -> int:
    return round(float(amount or 0) * 100)


def find_pairs(rows: Iterable, days: int = TRANSFER_DAYS) -> Dict[int, int]:
    """{id: the other side's id}, both ways round. Rows need id, date, amount, is_income and
    account_id. Each is used once, and the closest dates are matched first."""
    sides = defaultdict(lambda: ([], []))
    for r in rows:
        sides[_pence(r.amount)][bool(r.is_income)].append(r)
    options = sorted(
        (abs((out.date - arrival.date).days), out.date, out.id, arrival.id)
        for outs, arrivals in sides.values() for out in outs for arrival in arrivals
        if out.account_id != arrival.account_id and abs((out.date - arrival.date).days) <= days
    )
    pairs: Dict[int, int] = {}
    for _, _, out_id, arrival_id in options:
        if out_id not in pairs and arrival_id not in pairs:
            pairs[out_id], pairs[arrival_id] = arrival_id, out_id
    return pairs


@dataclass
class Transfers:
    pairs: Dict[int, int]
    unmatched: Set[int]


def id_in(column, ids: Iterable[int]):
    """`column IN (ids)` with the ids written into the query, as SQLite limits how many
    parameters one can have."""
    return column.in_(bindparam(None, sorted(ids), expanding=True, literal_execute=True, unique=True))


class TransferService:
    @staticmethod
    def category_ids(db: Session) -> Set[int]:
        """Transfers and its subcategories, apart from any in the Savings bucket."""
        categories = db.query(Category.id, Category.name, Category.parent_id, Category.bucket).all()
        top = {c.id for c in categories if c.name.strip().lower() == TRANSFERS_CATEGORY}
        return {c.id for c in categories if (c.id in top or c.parent_id in top) and c.bucket != SAVINGS_BUCKET}

    @staticmethod
    def _whole(query):
        """Leave out split and linked transactions: a payback link already nets those off."""
        return query.filter(~Expense.splits.any(), ~Expense.paid_back_by.any())

    @staticmethod
    def load(db: Session) -> Transfers:
        ids = TransferService.category_ids(db)
        if not ids:
            return Transfers({}, set())
        rows = TransferService._whole(
            db.query(Expense.id, Expense.date, Expense.amount, Expense.is_income, Expense.account_id)
            .filter(Expense.category_id.in_(ids))
        ).all()
        pairs = find_pairs(rows)
        return Transfers(pairs, {r.id for r in rows} - pairs.keys())

    @staticmethod
    def summary(db: Session) -> dict:
        """How many have no other side, and how many of those might match an uncategorised
        transaction."""
        unmatched = TransferService.load(db).unmatched
        columns = (Expense.id, Expense.date, Expense.amount, Expense.is_income, Expense.account_id)
        likely = 0
        if unmatched:
            waiting = db.query(*columns).filter(id_in(Expense.id, unmatched)).all()
            others = TransferService._whole(db.query(*columns).filter(Expense.category_id.is_(None))).all()
            pairs = find_pairs([*waiting, *others])
            likely = sum(1 for id_ in unmatched if id_ in pairs and pairs[id_] not in unmatched)
        return {"unmatched": len(unmatched), "likely": likely}

    @staticmethod
    def _opposites(db: Session, expense: Expense) -> List[Expense]:
        """The same amount going the other way in another account within a few days."""
        pad = timedelta(days=TRANSFER_DAYS)
        found = TransferService._whole(
            db.query(Expense).options(joinedload(Expense.category_rel), joinedload(Expense.account_rel)).filter(
                Expense.is_income != expense.is_income,
                Expense.account_id != expense.account_id,
                Expense.amount.between(float(expense.amount) - 0.005, float(expense.amount) + 0.005),
                Expense.date.between(expense.date - pad, expense.date + pad),
            )
        ).all()
        return sorted(found, key=lambda e: (e.category_id is not None, abs((e.date - expense.date).days), e.id))

    @staticmethod
    def for_expense(db: Session, expense: Expense) -> dict:
        """A transaction's other side, or what it might be. `file_id` and `category_id` on each
        option are the transaction to file, and where, to match them."""
        def side(e: Expense, **more) -> dict:
            return {"id": e.id, "date": e.date, "description": e.description, "amount": e.amount,
                    "account_name": e.account_rel.account_name if e.account_rel else None,
                    "category_name": e.category_rel.name if e.category_rel else None, **more}

        nothing = {"status": None, "other": None, "options": []}
        if expense.splits or expense.paid_back_by:
            return nothing
        transfers = TransferService.load(db)
        if expense.id in transfers.pairs:
            return {**nothing, "status": "matched", "other": side(db.get(Expense, transfers.pairs[expense.id]))}
        if expense.id in transfers.unmatched:
            own = TransferService.category_ids(db)
            options = [
                side(e, file_id=e.id, category_id=expense.category_id)
                for e in TransferService._opposites(db, expense)
                if e.category_id not in own and not (e.category_rel and e.category_rel.bucket == SAVINGS_BUCKET)
            ]
            return {**nothing, "status": "unmatched", "options": options}
        if expense.category_id is None:
            return {**nothing, "options": [
                side(e, file_id=expense.id, category_id=e.category_id)
                for e in TransferService._opposites(db, expense) if e.id in transfers.unmatched
            ]}
        return nothing
