"""Looks through every transfer for ones that don't add up, and says why.

Each transfer without its other side gets one reason: the other side is filed somewhere else, it
came too late or for a different amount to match by itself, or it isn't here at all. Also finds
likely transfers where neither side is filed as one, and matches that could have gone another way.
Only suggests: nothing changes until the user files or links a pair.
"""
from collections import defaultdict
from types import SimpleNamespace
from typing import List, Optional

from sqlalchemy.orm import Session

from app.exceptions import BadRequestError
from app.models.bank_account import BankAccount
from app.models.category import Category
from app.models.expense import CATEGORY_FROM_USER, Expense
from app.schemas.expense import SplitIn
from app.services.expense import ExpenseService
from app.services.savings import SAVINGS_BUCKET, TRANSFER_DAYS
from app.services.split import SplitService
from app.services.transfer import TRANSFERS_CATEGORY, TransferService, _pence, find_pairs

LATE_DAYS = 14
# How far apart two amounts can be and still look like one transfer less a fee
NEAR_SHARE = 0.03
NEAR_PENCE = 100
# Small equal amounts are usually a coincidence, unless one is already filed as a transfer
UNFILED_MIN_PENCE = 500

ELSEWHERE, SAVINGS, AMOUNT, LATE = "elsewhere", "savings", "amount", "late"


def _gap(a, b) -> int:
    return abs((a.date - b.date).days)


def _newest(pair: dict) -> tuple:
    return pair["money_out"].date, pair["money_out"].id


def _month(d) -> int:
    return d.year * 12 + d.month - 1


def _reason(transfer, other) -> Optional[str]:
    """Why a transfer and another transaction didn't match, if they look like the two sides of one."""
    if transfer.is_income == other.is_income or transfer.account_id == other.account_id:
        return None
    days, difference = _gap(transfer, other), abs(transfer.pence - other.pence)
    if days > LATE_DAYS:
        return None
    if difference == 0 and days <= TRANSFER_DAYS:
        return None if other.transfer else SAVINGS if other.savings else ELSEWHERE
    # These are only a guess, so leave out anything already filed as something else.
    if not other.transfer and other.category_id is not None:
        return None
    if difference == 0:
        return LATE
    near = max(NEAR_PENCE, NEAR_SHARE * max(transfer.pence, other.pence))
    return AMOUNT if days <= TRANSFER_DAYS and difference <= near else None


def explain(unmatched: List, others: List) -> List[tuple]:
    """[(reason, transfer, other)], using each transaction once and the surest first."""
    order = {ELSEWHERE: 0, SAVINGS: 1, LATE: 2, AMOUNT: 3}
    by_month = defaultdict(list)
    for o in [*unmatched, *others]:
        by_month[_month(o.date)].append(o)
    options = []
    for t in unmatched:
        for month in range(_month(t.date) - 1, _month(t.date) + 2):
            for o in by_month[month]:
                reason = _reason(t, o)
                if reason:
                    options.append((order[reason], abs(t.pence - o.pence), _gap(t, o), t.id, o.id, reason, t, o))
    used, found = set(), []
    for *_, reason, t, o in sorted(options, key=lambda x: x[:5]):
        if t.id not in used and o.id not in used:
            used |= {t.id, o.id}
            found.append((reason, t, o))
    return found


def could_differ(pairs: dict, transfers: List) -> List[tuple]:
    """[(one side, its match, [what else it could be])] where another choice would mean another
    account, or one that's now missing its other side."""
    by_id, by_amount = {t.id: t for t in transfers}, defaultdict(list)
    for t in transfers:
        by_amount[t.pence].append(t)
    found = []
    for out in (t for t in transfers if t.id in pairs and not t.is_income):
        arrival = by_id[pairs[out.id]]
        others = [
            o for side, match in ((out, arrival), (arrival, out)) for o in by_amount[out.pence]
            if o.is_income == match.is_income and o.id != match.id and o.account_id != side.account_id
            and _gap(side, o) <= TRANSFER_DAYS and (o.id not in pairs or o.account_id != match.account_id)
        ]
        if others:
            found.append((out, arrival, others))
    return found


class TransferCheckService:
    @staticmethod
    def _rows(db: Session) -> List[SimpleNamespace]:
        """Every transaction that isn't split or linked."""
        transfer_ids = TransferService.category_ids(db)
        categories = {c.id: c for c in db.query(Category)}
        accounts = {a.id: a.account_name for a in db.query(BankAccount)}
        query = TransferService._whole(db.query(
            Expense.id, Expense.date, Expense.description, Expense.amount, Expense.is_income,
            Expense.account_id, Expense.category_id))
        rows = []
        for r in query:
            category = categories.get(r.category_id)
            rows.append(SimpleNamespace(
                **r._asdict(), pence=_pence(r.amount), account_name=accounts.get(r.account_id),
                category_name=category.name if category else None,
                transfer=r.category_id in transfer_ids,
                savings=bool(category and category.bucket == SAVINGS_BUCKET),
            ))
        return rows

    @staticmethod
    def _transfers_category(db: Session) -> Optional[int]:
        """Where to file a pair when neither side says: the Transfers category itself."""
        ids = TransferService.category_ids(db)
        named = [c.id for c in db.query(Category).filter(Category.id.in_(ids))
                 if c.name.strip().lower() == TRANSFERS_CATEGORY]
        return min(named, default=None)

    @staticmethod
    def check(db: Session) -> dict:
        rows = TransferCheckService._rows(db)
        transfers = [r for r in rows if r.transfer]
        pairs = find_pairs(transfers)
        unmatched = [t for t in transfers if t.id not in pairs]
        explained = explain(unmatched, [r for r in rows if not r.transfer])
        used = {side.id for _, t, o in explained for side in (t, o)}

        # Neither side filed as a transfer. One must be uncategorised: two that have been filed
        # elsewhere, like a purchase and a refund, have already been looked at.
        loose = [r for r in rows if not r.transfer and not r.savings and r.id not in used
                 and r.pence >= UNFILED_MIN_PENCE]
        by_id, loose_pairs = {r.id: r for r in loose}, find_pairs(loose)
        unfiled = [(r, by_id[loose_pairs[r.id]]) for r in loose if r.id in loose_pairs and not r.is_income]
        unfiled = [(out, arrival) for out, arrival in unfiled if None in (out.category_id, arrival.category_id)]

        suggestions = [
            {"reason": reason, "money_out": o if t.is_income else t, "money_in": t if t.is_income else o,
             "file_ids": [o.id] if reason == ELSEWHERE else [], "category_id": t.category_id,
             "days": _gap(t, o), "difference": round(abs(t.pence - o.pence) / 100, 2)}
            for reason, t, o in explained
        ]
        default = TransferCheckService._transfers_category(db)
        return {
            "transfers": len(transfers),
            "matched": len(pairs) // 2,
            "category_id": default,
            "suggestions": sorted(suggestions, key=_newest, reverse=True),
            "unfiled": sorted((
                {"reason": "unfiled", "money_out": out, "money_in": arrival, "file_ids": [out.id, arrival.id],
                 "category_id": default, "days": _gap(out, arrival), "difference": 0}
                for out, arrival in unfiled
            ), key=_newest, reverse=True),
            "missing": TransferCheckService._missing([t for t in unmatched if t.id not in used], db),
            "uncertain": sorted((
                {"money_out": out, "money_in": arrival, "others": others}
                for out, arrival, others in could_differ(pairs, transfers)
            ), key=_newest, reverse=True),
        }

    @staticmethod
    def _missing(transfers: List, db: Session) -> List[dict]:
        """Transfers with nothing like their other side, by account and month, with the accounts
        that have nothing at all that month: a statement may not have been imported."""
        if not transfers:
            return []
        active = defaultdict(set)
        for account_id, day in db.query(Expense.account_id, Expense.date).distinct():
            active[account_id].add(_month(day))
        names = {a.id: a.account_name for a in db.query(BankAccount)}
        groups = defaultdict(list)
        for t in transfers:
            groups[(t.account_id, _month(t.date))].append(t)
        return [
            {"account_id": account_id, "account_name": names.get(account_id),
             "month": f"{month // 12}-{month % 12 + 1:02d}",
             "transfers": sorted(items, key=lambda t: (t.date, t.id), reverse=True),
             # Not before an account's first statement, nor long after its last: it may be closed.
             "quiet_accounts": sorted(
                 names[a] for a, months in active.items()
                 if a != account_id and a in names and month not in months
                 and min(months) < month <= max(months) + 2)}
            for (account_id, month), items in sorted(
                groups.items(), key=lambda g: ((names.get(g[0][0]) or "").lower(), g[0][0], -g[0][1]))
        ]

    @staticmethod
    def link(db: Session, out_id: int, in_id: int) -> None:
        """Link two sides that can't match by themselves, as a payback: they then cancel out on
        the date the money left. Any difference, such as a fee, still counts."""
        out, arrival = ExpenseService.get_by_id(db, out_id), ExpenseService.get_by_id(db, in_id)
        if out.is_income or not arrival.is_income:
            raise BadRequestError("A transfer needs money leaving one account and arriving in another.")
        if out.account_id == arrival.account_id:
            raise BadRequestError("Both of these are in the same account.")
        if any(e.splits or e.paid_back_by for e in (out, arrival)):
            raise BadRequestError("One of these is already split or linked.")
        own = TransferService.category_ids(db)
        category_id = next((e.category_id for e in (out, arrival) if e.category_id in own), None)
        if category_id is None:
            raise BadRequestError("File one of these under Transfers first.")

        if out.category_id != category_id:
            out.category_id, out.category_source = category_id, CATEGORY_FROM_USER
        linked = min(_pence(out.amount), _pence(arrival.amount))
        rest = _pence(arrival.amount) - linked
        parts = [SplitIn(amount=linked / 100, repays_id=out.id, category_id=category_id)]
        if rest:
            parts.append(SplitIn(amount=rest / 100, category_id=category_id))
        SplitService.set_parts(db, arrival, parts)
        arrival.category_source = CATEGORY_FROM_USER
        db.commit()
