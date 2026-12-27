import hashlib
import logging
from collections import defaultdict
from datetime import date, timedelta
from decimal import Decimal
from typing import Dict, List, Optional, Set, Tuple

from sqlalchemy import func
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session, joinedload, selectinload

from app.exceptions import BadRequestError, ConflictError, NotFoundError
from app.models.category import Category
from app.models.expense import Expense
from app.models.investment_account import InvestmentAccount
from app.models.payslip import Payslip, PayslipDeduction
from app.services.income import IncomeService
from app.services.payslip_reader import PasswordNeeded, read_payslip

# Payslips are confidential: log ids only, never figures, employers or file names.
logger = logging.getLogger("sigmaspend")

MATCH_DAYS = 5       # how far from the pay date the money may arrive
CHOOSE_DAYS = 31     # how far to look when the user picks the transaction
SUM_FIELDS = ("gross_pay", "income_tax", "national_insurance", "pension_employee", "pension_employer", "net_pay")

ALREADY_ADDED = "You’ve already added this payslip."


def tax_year(day: date) -> str:
    """The UK tax year (6 April to 5 April) a date falls in, e.g. '2026/27'."""
    start = day.year if (day.month, day.day) >= (4, 6) else day.year - 1
    return f"{start}/{(start + 1) % 100:02d}"


def _pounds(value) -> Decimal:
    return Decimal(str(value or 0)).quantize(Decimal("0.01"))


def other_deductions(p: Payslip) -> Decimal:
    return sum((_pounds(d.amount) for d in p.deductions), Decimal(0))


def unexplained(p: Payslip) -> Decimal:
    """Net pay less what gross minus deductions comes to: 0 when the payslip adds up."""
    pension = Decimal(0) if p.pension_before_gross else _pounds(p.pension_employee)
    expected = (_pounds(p.gross_pay) - _pounds(p.income_tax) - _pounds(p.national_insurance)
                - pension - other_deductions(p))
    return _pounds(p.net_pay) - expected


class PayslipService:
    # ── Reading ───────────────────────────────────────────────────────────
    @staticmethod
    def read(db: Session, data: bytes, password: Optional[str] = None) -> dict:
        """The figures found in a PDF, to be checked. Saves nothing."""
        file_hash = hashlib.sha256(data).hexdigest()
        if db.query(Payslip.id).filter(Payslip.file_hash == file_hash).first():
            raise ConflictError(ALREADY_ADDED)
        try:
            reading = read_payslip(data, password)
        except PasswordNeeded:
            return {"needs_password": True}
        employer = reading.fields["employer"]["value"]
        return {
            "has_text": reading.has_text,
            "file_hash": file_hash,
            "fields": {k: PayslipService._plain(f) for k, f in reading.fields.items()},
            "deductions": [PayslipService._plain(d) for d in reading.deductions],
            "pension_before_gross": reading.pension_before_gross,
            "pension_account_id": PayslipService._last_pension_account(db, employer),
        }

    @staticmethod
    def _plain(item: dict) -> dict:
        """What the reader found, with its exact amounts as plain numbers."""
        def number(v):
            return float(v) if isinstance(v, Decimal) else v
        return {k: [{**o, "value": number(o["value"])} for o in v] if k == "options" else number(v)
                for k, v in item.items()}

    @staticmethod
    def _last_pension_account(db: Session, employer: Optional[str]) -> Optional[int]:
        """The pension account chosen on this employer's latest payslip."""
        if not employer:
            return None
        row = (
            db.query(Payslip.pension_account_id)
            .join(InvestmentAccount, InvestmentAccount.id == Payslip.pension_account_id)
            .filter(func.lower(Payslip.employer) == employer.lower())
            .order_by(Payslip.pay_date.desc(), Payslip.id.desc())
            .first()
        )
        return row[0] if row else None

    # ── Saving ────────────────────────────────────────────────────────────
    @staticmethod
    def _get(db: Session, payslip_id: int) -> Payslip:
        row = db.query(Payslip).filter(Payslip.id == payslip_id).first()
        if not row:
            raise NotFoundError("That payslip no longer exists.")
        return row

    @staticmethod
    def _apply(db: Session, row: Payslip, data: dict) -> None:
        same = db.query(Payslip.id).filter(
            func.lower(Payslip.employer) == data["employer"].lower(),
            Payslip.pay_date == data["pay_date"], Payslip.net_pay == data["net_pay"],
        )
        if row.id is not None:
            same = same.filter(Payslip.id != row.id)
        if same.first():
            raise ConflictError("You already have a payslip from this employer with the same pay date and net pay.")
        account_id = data.get("pension_account_id")
        if account_id is not None and not db.query(InvestmentAccount.id).filter_by(id=account_id).first():
            raise BadRequestError("That pension account no longer exists. Choose another.")
        deductions = data.pop("deductions", [])
        for key, value in data.items():
            setattr(row, key, value)
        row.deductions = [PayslipDeduction(**d) for d in deductions]

    @staticmethod
    def _commit(db: Session) -> None:
        try:
            db.commit()
        except IntegrityError:
            # Its message holds the figures, so it mustn't reach the log.
            db.rollback()
            raise ConflictError(ALREADY_ADDED) from None

    @staticmethod
    def create(db: Session, data: dict) -> dict:
        file_hash = data.get("file_hash")
        if file_hash and db.query(Payslip.id).filter(Payslip.file_hash == file_hash).first():
            raise ConflictError(ALREADY_ADDED)
        row = Payslip()
        PayslipService._apply(db, row, data)
        db.add(row)
        PayslipService._commit(db)
        logger.info("Added payslip %s", row.id)
        return PayslipService._one(db, row.id)

    @staticmethod
    def update(db: Session, payslip_id: int, data: dict) -> dict:
        PayslipService._apply(db, PayslipService._get(db, payslip_id), data)
        PayslipService._commit(db)
        logger.info("Updated payslip %s", payslip_id)
        return PayslipService._one(db, payslip_id)

    @staticmethod
    def delete(db: Session, payslip_id: int) -> None:
        db.delete(PayslipService._get(db, payslip_id))
        db.commit()
        logger.info("Deleted payslip %s", payslip_id)

    # ── Matching to the bank ──────────────────────────────────────────────
    @staticmethod
    def _pay_categories(db: Session) -> Set[int]:
        ids = set(IncomeService.get_or_create(db).pay_category_ids or [])
        if ids:
            ids |= {c.id for c in db.query(Category.id).filter(Category.parent_id.in_(ids))}
        return ids

    @staticmethod
    def _money_in(db: Session, start: date, end: date) -> List[Expense]:
        return (
            db.query(Expense)
            .options(joinedload(Expense.account_rel), selectinload(Expense.splits))
            .filter(Expense.is_income.is_(True), Expense.date >= start, Expense.date <= end)
            .order_by(Expense.date, Expense.id)
            .all()
        )

    @staticmethod
    def matches(db: Session, payslips: List[Payslip]) -> Dict[int, Tuple[Optional[Expense], bool]]:
        """The bank transaction for each payslip and whether the user picked it.

        Worked out afresh each time, so a statement imported later still matches. Picked ones
        come first, then the exact amount near the pay date, then the closest amount in the
        categories that count as pay. A transaction pays one payslip only."""
        if not payslips:
            return {}
        out: Dict[int, Tuple[Optional[Expense], bool]] = {p.id: (None, False) for p in payslips}
        picked_ids = {p.transaction_id for p in payslips if p.transaction_id}
        picked = {e.id: e for e in db.query(Expense).options(joinedload(Expense.account_rel))
                  .filter(Expense.id.in_(picked_ids))} if picked_ids else {}
        used: Set[int] = set()
        for p in payslips:
            if p.transaction_id in picked:
                out[p.id] = (picked[p.transaction_id], True)
                used.add(p.transaction_id)

        pad = timedelta(days=MATCH_DAYS)
        days = [p.pay_date for p in payslips]
        money_in = PayslipService._money_in(db, min(days) - pad, max(days) + pad)
        pay_ids = PayslipService._pay_categories(db)

        exact, close = [], []
        for p in payslips:
            if out[p.id][0]:
                continue
            for e in money_in:
                apart = abs((e.date - p.pay_date).days)
                if apart > MATCH_DAYS:
                    continue
                off = abs(_pounds(e.amount) - _pounds(p.net_pay))
                if off == 0:
                    exact.append((apart, p.id, e.id, e))
                elif pay_ids & {e.category_id, *(s.category_id for s in e.splits)}:
                    close.append((off, apart, p.id, e.id, e))
        for *_, payslip_id, expense_id, e in [*sorted(exact, key=lambda x: x[:3]),
                                              *sorted(close, key=lambda x: x[:4])]:
            if out[payslip_id][0] is None and expense_id not in used:
                out[payslip_id] = (e, False)
                used.add(expense_id)
        return out

    @staticmethod
    def _transaction_out(e: Expense) -> dict:
        return {"id": e.id, "date": e.date, "description": e.description, "amount": float(e.amount),
                "account_name": e.account_rel.account_name if e.account_rel else None}

    @staticmethod
    def candidates(db: Session, payslip_id: int) -> List[dict]:
        """Money in within a month of the pay date, nearest amount first, for the user to pick from."""
        p = PayslipService._get(db, payslip_id)
        taken = {i for (i,) in db.query(Payslip.transaction_id)
                 .filter(Payslip.transaction_id.isnot(None), Payslip.id != payslip_id)}
        pad = timedelta(days=CHOOSE_DAYS)
        rows = [e for e in PayslipService._money_in(db, p.pay_date - pad, p.pay_date + pad) if e.id not in taken]
        rows.sort(key=lambda e: (abs(_pounds(e.amount) - _pounds(p.net_pay)), abs((e.date - p.pay_date).days), e.id))
        return [PayslipService._transaction_out(e) for e in rows[:30]]

    @staticmethod
    def choose_transaction(db: Session, payslip_id: int, transaction_id: Optional[int]) -> dict:
        row = PayslipService._get(db, payslip_id)
        if transaction_id is not None:
            e = db.query(Expense).filter(Expense.id == transaction_id).first()
            if not e:
                raise NotFoundError("That transaction no longer exists.")
            if not e.is_income:
                raise BadRequestError("Choose a transaction that brought money in.")
            if db.query(Payslip.id).filter(Payslip.transaction_id == transaction_id, Payslip.id != payslip_id).first():
                raise ConflictError("That transaction is already matched to another payslip.")
        row.transaction_id = transaction_id
        db.commit()
        logger.info("Set the transaction for payslip %s", payslip_id)
        return PayslipService._one(db, payslip_id)

    # ── Clearing links to deleted rows (SQLite may reuse their ids) ───────
    @staticmethod
    def before_transactions_deleted(db: Session, expense_ids: List[int]) -> None:
        db.query(Payslip).filter(Payslip.transaction_id.in_(expense_ids)).update(
            {Payslip.transaction_id: None}, synchronize_session=False)

    @staticmethod
    def before_account_deleted(db: Session, account_id: int) -> None:
        db.query(Payslip).filter(Payslip.pension_account_id == account_id).update(
            {Payslip.pension_account_id: None}, synchronize_session=False)

    # ── Listing ───────────────────────────────────────────────────────────
    @staticmethod
    def _out(p: Payslip, match: Tuple[Optional[Expense], bool]) -> dict:
        e, chosen = match
        off = _pounds(e.amount) - _pounds(p.net_pay) if e else None
        return {
            **{k: getattr(p, k) for k in ("id", "employer", "pay_date", "period", *SUM_FIELDS, "taxable_pay",
                                          "tax_code", "ni_code", "pension_before_gross",
                                          "pension_account_id", "deductions", "updated_at")},
            "tax_year": tax_year(p.pay_date),
            "other_deductions": other_deductions(p),
            "unexplained": unexplained(p),
            "bank": {
                "status": "none" if e is None else "matched" if off == 0 else "differs",
                "difference": off,
                "transaction": PayslipService._transaction_out(e) if e else None,
                "chosen": chosen,
            },
        }

    @staticmethod
    def _totals(payslips: List[Payslip], year: Optional[str] = None) -> dict:
        return {
            "tax_year": year, "count": len(payslips),
            **{f: sum((_pounds(getattr(p, f)) for p in payslips), Decimal(0)) for f in SUM_FIELDS},
            "other_deductions": sum((other_deductions(p) for p in payslips), Decimal(0)),
        }

    @staticmethod
    def list_all(db: Session) -> dict:
        """Every payslip, newest first, with totals by UK tax year and overall."""
        rows = (
            db.query(Payslip).options(selectinload(Payslip.deductions))
            .order_by(Payslip.pay_date.desc(), Payslip.id.desc()).all()
        )
        found = PayslipService.matches(db, rows)
        years: Dict[str, List[Payslip]] = defaultdict(list)
        for p in rows:
            years[tax_year(p.pay_date)].append(p)
        return {
            "payslips": [PayslipService._out(p, found[p.id]) for p in rows],
            "tax_years": [PayslipService._totals(ps, year) for year, ps in years.items()],
            "total": PayslipService._totals(rows),
        }

    @staticmethod
    def _one(db: Session, payslip_id: int) -> dict:
        """One payslip as it appears in the list (its match depends on the others)."""
        return next(p for p in PayslipService.list_all(db)["payslips"] if p["id"] == payslip_id)

    # ── Pension contributions, for the Investments page ───────────────────
    @staticmethod
    def pension_contributions(db: Session, start: Optional[date] = None,
                              end: Optional[date] = None) -> List[Tuple[Payslip, InvestmentAccount, float]]:
        """Payslips with pension paid into an investment account, newest first, with the
        account and the total paid in (yours and your employer's)."""
        q = db.query(Payslip, InvestmentAccount).join(InvestmentAccount, InvestmentAccount.id == Payslip.pension_account_id)
        if start:
            q = q.filter(Payslip.pay_date >= start)
        if end:
            q = q.filter(Payslip.pay_date <= end)
        out = []
        for p, account in q.order_by(Payslip.pay_date.desc(), Payslip.id.desc()):
            paid = _pounds(p.pension_employee) + _pounds(p.pension_employer)
            if paid:
                out.append((p, account, float(paid)))
        return out
