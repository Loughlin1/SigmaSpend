"""Transactions split into parts, and paybacks linked to the purchases they pay back.

Everything that totals money by category, holiday or month reads `lines()` rather than the
expenses table, so a split counts in each of its categories and a payback counts against
the purchase it is for.
"""
from datetime import date
from typing import Iterable, List, Optional

from sqlalchemy import case, func, select, union_all
from sqlalchemy.orm import Session, aliased, joinedload, selectinload

from app.exceptions import BadRequestError
from app.models.category import Category
from app.models.expense import CATEGORY_FROM_USER, Expense
from app.models.expense_split import ExpenseSplit
from app.models.holiday import Holiday
from app.schemas.expense import SplitIn


def _pence(amount) -> int:
    return round(float(amount or 0) * 100)


def _money(pence: int) -> str:
    return f"£{pence / 100:,.2f}"


def lines():
    """A subquery with one row per amount that counts somewhere: each unsplit transaction,
    and each part of a split one.

    Columns: expense_id, split_id (null if unsplit), account_id, is_income, amount,
    category_id, holiday_id, date (when it counts: a payback counts on the date of the
    purchase it is for) and bank_date (when the money moved).
    """
    purchase = aliased(Expense)
    own_parts = aliased(ExpenseSplit)
    purchase_parts = aliased(ExpenseSplit)
    follows = purchase.id.isnot(None) & ~select(purchase_parts.id).where(
        purchase_parts.expense_id == purchase.id).exists()

    whole = select(
        Expense.id.label("expense_id"),
        ExpenseSplit.id.label("split_id"),
        Expense.account_id.label("account_id"),
        Expense.is_income.label("is_income"),
        Expense.amount.label("amount"),
        Expense.category_id.label("category_id"),
        Expense.holiday_id.label("holiday_id"),
        Expense.date.label("date"),
        Expense.date.label("bank_date"),
    ).outerjoin(ExpenseSplit, ExpenseSplit.expense_id == Expense.id).where(ExpenseSplit.id.is_(None))

    parts = select(
        Expense.id,
        own_parts.id,
        Expense.account_id,
        Expense.is_income,
        own_parts.amount,
        case((follows, purchase.category_id), else_=own_parts.category_id),
        case((follows, purchase.holiday_id), else_=own_parts.holiday_id),
        func.coalesce(purchase.date, Expense.date, type_=Expense.date.type),
        Expense.date,
    ).select_from(own_parts).join(Expense, own_parts.expense_id == Expense.id)\
     .outerjoin(purchase, own_parts.repays_id == purchase.id)

    return union_all(whole, parts).subquery("lines")


def load_options():
    """Everything a transaction's parts and paybacks need for display, without a query each."""
    return (
        selectinload(Expense.splits).options(
            joinedload(ExpenseSplit.category_rel).joinedload(Category.parent),
            joinedload(ExpenseSplit.holiday_rel),
            selectinload(ExpenseSplit.repays).options(
                joinedload(Expense.category_rel).joinedload(Category.parent),
                joinedload(Expense.holiday_rel),
                selectinload(Expense.splits),
            ),
        ),
        selectinload(Expense.paid_back_by).joinedload(ExpenseSplit.expense),
    )


class SplitService:
    @staticmethod
    def split_ids(db: Session, expense_ids: Optional[Iterable[int]] = None) -> set:
        """Which transactions (of those given, or all) have parts."""
        query = db.query(ExpenseSplit.expense_id).distinct()
        if expense_ids is not None:
            query = query.filter(ExpenseSplit.expense_id.in_(list(expense_ids)))
        return {row.expense_id for row in query}

    @staticmethod
    def paid_back_pence(db: Session, purchase_id: int, except_expense_id: Optional[int] = None) -> int:
        query = db.query(ExpenseSplit.amount).filter(ExpenseSplit.repays_id == purchase_id)
        if except_expense_id is not None:
            query = query.filter(ExpenseSplit.expense_id != except_expense_id)
        return sum(_pence(row.amount) for row in query)

    @staticmethod
    def set_parts(db: Session, expense: Expense, parts: List[SplitIn]) -> None:
        """Replace a transaction's parts. No parts, or one that isn't a payback, leaves an
        ordinary transaction. Doesn't commit."""
        SplitService._check_parts(db, expense, parts)
        if len(parts) == 1 and parts[0].repays_id is None:
            expense.category_id = parts[0].category_id
            expense.holiday_id = parts[0].holiday_id
            parts = []

        if parts and expense.id and not expense.splits:
            SplitService.keep_payback_categories(db, [expense.id])
        expense.splits = [
            ExpenseSplit(position=i, amount=round(p.amount, 2), category_id=p.category_id,
                         holiday_id=p.holiday_id, repays_id=p.repays_id)
            for i, p in enumerate(parts)
        ]
        if parts:
            # The transaction's own category is its biggest part's, for anywhere that shows one.
            biggest = sorted(parts, key=lambda p: -p.amount)
            expense.category_id = next((p.category_id for p in biggest if p.category_id), None)
            holidays = {p.holiday_id for p in parts}
            expense.holiday_id = holidays.pop() if len(holidays) == 1 else None
            if expense.id:
                SplitService._refile_paybacks(db, expense, biggest)

    @staticmethod
    def _check_parts(db: Session, expense: Expense, parts: List[SplitIn]) -> None:
        if not parts:
            return
        if any(_pence(p.amount) <= 0 for p in parts):
            raise BadRequestError("Each part needs an amount above zero.")
        total, whole = sum(_pence(p.amount) for p in parts), _pence(expense.amount)
        if total != whole:
            raise BadRequestError(
                f"The parts add up to {_money(total)}, but the transaction is {_money(whole)}.")

        for model, ids, label in (
            (Category, {p.category_id for p in parts if p.category_id is not None}, "category"),
            (Holiday, {p.holiday_id for p in parts if p.holiday_id is not None}, "holiday"),
        ):
            if ids and db.query(model.id).filter(model.id.in_(ids)).count() != len(ids):
                raise BadRequestError(f"One of the parts has a {label} that doesn't exist.")

        by_purchase = {}
        for p in parts:
            if p.repays_id is not None:
                by_purchase[p.repays_id] = by_purchase.get(p.repays_id, 0) + _pence(p.amount)
        if not by_purchase:
            return
        if not expense.is_income:
            raise BadRequestError("Only money coming in can pay back a purchase.")
        purchases = {e.id: e for e in db.query(Expense).filter(Expense.id.in_(by_purchase))}
        for purchase_id, pence in by_purchase.items():
            purchase = purchases.get(purchase_id)
            if purchase is None:
                raise BadRequestError("The purchase this pays back no longer exists.")
            if purchase.is_income:
                raise BadRequestError(f"“{purchase.description}” is income, so it can't be paid back.")
            left = _pence(purchase.amount) - SplitService.paid_back_pence(db, purchase_id, expense.id)
            if pence > left:
                raise BadRequestError(
                    f"Only {_money(max(left, 0))} of “{purchase.description}” is left to pay back.")

    @staticmethod
    def _refile_paybacks(db: Session, purchase: Expense, biggest: List[SplitIn]) -> None:
        """After a purchase is split, a payback filed under a category that isn't one of its
        parts moves to the biggest part, so it still comes off this purchase."""
        filed = {p.category_id for p in biggest}
        for payback in db.query(ExpenseSplit).filter(ExpenseSplit.repays_id == purchase.id):
            if payback.category_id not in filed:
                payback.category_id = biggest[0].category_id
                payback.holiday_id = biggest[0].holiday_id

    @staticmethod
    def keep_payback_categories(db: Session, purchase_ids: List[int]) -> None:
        """Copy unsplit purchases' categories and holidays on to the parts that pay them back,
        for when those parts are about to stop following them."""
        if not purchase_ids:
            return
        already_split = SplitService.split_ids(db, purchase_ids)
        for part in db.query(ExpenseSplit).filter(ExpenseSplit.repays_id.in_(purchase_ids)).all():
            if part.repays_id not in already_split:
                part.category_id = part.repays.category_id
                part.holiday_id = part.repays.holiday_id
        db.flush()

    @staticmethod
    def check_paybacks(db: Session, expense: Expense) -> None:
        """After an edit to a purchase's amount or type, what has been paid back must still fit."""
        paid_back = SplitService.paid_back_pence(db, expense.id)
        if paid_back and expense.is_income:
            raise BadRequestError("This purchase has paybacks linked to it, so it can't be income. Unlink them first.")
        if paid_back > _pence(expense.amount):
            raise BadRequestError(
                f"{_money(paid_back)} has already been paid back, so the amount can't be less than that.")

    @staticmethod
    def refit_parts(db: Session, expense: Expense) -> None:
        """After an edit that left the parts alone, they must still fit the transaction. A
        single part just takes the new amount."""
        if expense.splits:
            if len(expense.splits) == 1:
                expense.splits[0].amount = expense.amount
            SplitService._check_parts(db, expense, [SplitIn.model_validate(s) for s in expense.splits])

    @staticmethod
    def linked_ids(db: Session, expense_ids: List[int]) -> set:
        """Which of these are at either end of a payback link."""
        rows = db.query(ExpenseSplit.expense_id, ExpenseSplit.repays_id).filter(
            ExpenseSplit.repays_id.isnot(None),
            ExpenseSplit.expense_id.in_(expense_ids) | ExpenseSplit.repays_id.in_(expense_ids),
        )
        return {i for row in rows for i in row} & set(expense_ids)

    @staticmethod
    def before_delete(db: Session, expense_ids: List[int]) -> None:
        """Delete these transactions' parts and unlink anything that paid them back. SQLite
        isn't enforcing foreign keys here, so nothing does this for us. Doesn't commit."""
        SplitService.keep_payback_categories(db, expense_ids)
        db.query(ExpenseSplit).filter(ExpenseSplit.expense_id.in_(expense_ids)).delete(synchronize_session=False)
        paybacks = db.query(ExpenseSplit).filter(ExpenseSplit.repays_id.in_(expense_ids)).all()
        touched = {p.expense_id for p in paybacks}
        for part in paybacks:
            part.repays_id = None
        db.flush()
        db.expire_all()
        # A payback that was a single linked part is an ordinary transaction again.
        for expense in db.query(Expense).filter(Expense.id.in_(touched)).all():
            if len(expense.splits) == 1 and expense.splits[0].repays_id is None:
                expense.category_id = expense.splits[0].category_id
                expense.category_source = CATEGORY_FROM_USER if expense.category_id else None
                expense.holiday_id = expense.splits[0].holiday_id
                expense.splits = []
        db.flush()
