import logging
import re
from datetime import date
from decimal import Decimal
from typing import List, Optional, Set, Tuple

from sqlalchemy import func
from sqlalchemy.orm import Session

from app.exceptions import BadRequestError, NotFoundError
from app.models.bank_account import BankAccount
from app.models.category import Category
from app.models.investment_account import InvestmentAccount
from app.models.payslip import Payslip
from app.models.tax_entry import TaxEntry
from app.services.income import IncomeService
from app.services.split import lines
from app.services.uk_tax import RATES, YearIncome, estimate

# Tax figures are confidential: log ids only, never amounts or names.
logger = logging.getLogger("sigmaspend")

FIRST_YEAR = 2000
PAY_FIELDS = ("gross_pay", "taxable_pay", "income_tax", "national_insurance", "pension_employee", "net_pay")
INTEREST_WORD = re.compile(r"\binterest\b", re.IGNORECASE)


def _pounds(value) -> Decimal:
    return Decimal(str(value or 0)).quantize(Decimal("0.01"))


def start_year_of(day: date) -> int:
    return day.year if (day.month, day.day) >= (4, 6) else day.year - 1


def year_label(start_year: int) -> str:
    return f"{start_year}/{(start_year + 1) % 100:02d}"


def year_dates(start_year: int) -> Tuple[date, date]:
    return date(start_year, 4, 6), date(start_year + 1, 4, 5)


class TaxService:
    @staticmethod
    def _interest_categories(db: Session) -> Tuple[List[int], bool]:
        """The categories chosen as interest, or until then those named for it, and whether
        they're only suggested."""
        chosen = IncomeService.get_or_create(db).interest_category_ids
        if chosen is not None:
            return chosen, False
        return [c.id for c in db.query(Category).order_by(Category.id) if INTEREST_WORD.search(c.name)], True

    @staticmethod
    def _bank_interest(db: Session, category_ids: List[int]):
        """Money in under the interest categories and their subcategories."""
        ids: Set[int] = set(category_ids)
        ids |= {c.id for c in db.query(Category.id).filter(Category.parent_id.in_(ids))}
        line = lines()
        return line, (line.c.category_id.in_(ids), line.c.is_income.is_(True))

    @staticmethod
    def _years_with_data(db: Session, category_ids: List[int]) -> Set[int]:
        line, wanted = TaxService._bank_interest(db, category_ids)
        years = {start_year_of(d) for (d,) in db.query(Payslip.pay_date).distinct()}
        years |= {start_year_of(d) for (d,) in db.query(line.c.bank_date).filter(*wanted).distinct()}
        years |= {y for (y,) in db.query(TaxEntry.start_year).distinct()}
        return years

    @staticmethod
    def _pay(db: Session, start: date, end: date) -> List[dict]:
        rows = db.query(Payslip).filter(Payslip.pay_date >= start, Payslip.pay_date <= end)\
            .order_by(Payslip.pay_date, Payslip.id)
        out = []
        for p in rows:
            taxable = p.taxable_pay
            if taxable is None:
                taxable = p.gross_pay - (0 if p.pension_before_gross else p.pension_employee or 0)
            out.append({
                "payslip_id": p.id, "pay_date": p.pay_date, "employer": p.employer, "gross_pay": p.gross_pay,
                "taxable_pay": taxable, "taxable_worked_out": p.taxable_pay is None, "income_tax": p.income_tax,
                "national_insurance": p.national_insurance, "pension_employee": p.pension_employee,
                "net_pay": p.net_pay, "tax_code": p.tax_code, "ni_code": p.ni_code,
            })
        return out

    @staticmethod
    def _months_without(pay: List[dict], start_year: int, today: date) -> List[date]:
        """Tax months (6th to 5th) that are over with no payslip, unless there are none at all."""
        if not pay:
            return []
        starts = [date(start_year + (m > 12), (m - 1) % 12 + 1, 6) for m in range(4, 17)]
        return [a for a, b in zip(starts, starts[1:])
                if b <= today and not any(a <= p["pay_date"] < b for p in pay)]

    @staticmethod
    def _interest(db: Session, start: date, end: date, category_ids: List[int], entries: List[TaxEntry]) -> List[dict]:
        line, wanted = TaxService._bank_interest(db, category_ids)
        found = (
            db.query(BankAccount, func.sum(line.c.amount))
            .join(line, line.c.account_id == BankAccount.id)
            .filter(*wanted, line.c.bank_date >= start, line.c.bank_date <= end)
            .group_by(BankAccount.id).order_by(func.lower(BankAccount.account_name)).all()
        )
        return [
            *({"bank_account_id": a.id, "name": a.account_name, "amount": _pounds(total),
               "tax_free": bool(a.interest_tax_free)} for a, total in found),
            *({"entry_id": e.id, "name": e.name, "amount": e.amount, "tax_free": e.tax_free}
              for e in entries if e.kind == "interest"),
        ]

    @staticmethod
    def _entry_out(e: TaxEntry, account_names: dict) -> dict:
        return {k: getattr(e, k) for k in ("id", "kind", "account_id", "amount", "expenses", "tax_free",
                                           "before_rate_change")} | {"name": account_names.get(e.account_id, e.name)}

    @staticmethod
    def year(db: Session, start_year: Optional[int] = None, today: Optional[date] = None) -> dict:
        """Everything for one tax year: its tables and an estimate. Without a year, the last
        finished one (whose return is due next) if there's anything in it, or the current one."""
        today = today or date.today()
        current = start_year_of(today)
        category_ids, suggested = TaxService._interest_categories(db)
        with_data = TaxService._years_with_data(db, category_ids)
        if start_year is None:
            start_year = current - 1 if current - 1 in with_data else current
        TaxService._check_year(start_year, today)
        start, end = year_dates(start_year)
        rows = db.query(TaxEntry).filter(TaxEntry.start_year == start_year).order_by(TaxEntry.id).all()
        names = {a.id: a.name for a in db.query(InvestmentAccount.id, InvestmentAccount.name)}

        pay = TaxService._pay(db, start, end)
        totals = {f: sum((_pounds(p[f]) for p in pay), Decimal(0)) for f in PAY_FIELDS}
        interest = TaxService._interest(db, start, end, category_ids, rows)
        interest_taxable = sum((_pounds(r["amount"]) for r in interest if not r["tax_free"]), Decimal(0))
        gains = [e for e in rows if e.kind == "capital_gains"]

        def total(kind: str, column: str = "amount") -> Decimal:
            return sum((_pounds(getattr(e, column)) for e in rows if e.kind == kind and not e.tax_free), Decimal(0))

        return {
            "start_year": start_year, "tax_year": year_label(start_year),
            "years": sorted((y for y in {*RATES, *with_data, start_year, current} if y <= current), reverse=True),
            "is_over": today > end, "file_by": date(start_year + 2, 1, 31),
            "pay": pay, "pay_totals": totals,
            "months_without_payslip": TaxService._months_without(pay, start_year, today),
            "interest_category_ids": category_ids, "interest_categories_suggested": suggested,
            "interest": interest,
            "interest_total": sum((_pounds(r["amount"]) for r in interest), Decimal(0)),
            "interest_taxable": interest_taxable,
            "entries": [TaxService._entry_out(e, names) for e in rows if e.kind not in ("interest", "capital_gains")],
            "gains": [TaxService._entry_out(e, names) for e in gains],
            "gains_total": sum((_pounds(e.amount) for e in gains), Decimal(0)),
            "estimate": estimate(start_year, YearIncome(
                pay=totals["taxable_pay"], other=total("other"),
                self_employment=total("self_employment"),
                self_employment_expenses=total("self_employment", "expenses"),
                rental=total("rental"), rental_expenses=total("rental", "expenses"),
                interest=interest_taxable, dividends=total("dividends"),
                gains=[_pounds(e.amount) for e in gains if not e.tax_free and not e.before_rate_change],
                early_gains=[_pounds(e.amount) for e in gains if not e.tax_free and e.before_rate_change],
                tax_paid=totals["income_tax"],
            )),
        }

    # ── Entries ───────────────────────────────────────────────────────────
    @staticmethod
    def _check_year(start_year: int, today: date) -> None:
        if not FIRST_YEAR <= start_year <= start_year_of(today):
            raise BadRequestError("Choose a tax year that has started.")

    @staticmethod
    def _apply(db: Session, row: TaxEntry, data: dict) -> None:
        if data["account_id"] is not None:
            account = db.query(InvestmentAccount).filter_by(id=data["account_id"]).first()
            if not account:
                raise BadRequestError("That investment account no longer exists. Choose another.")
            data["name"] = account.name
        for key, value in data.items():
            setattr(row, key, value)

    @staticmethod
    def _get(db: Session, entry_id: int) -> TaxEntry:
        row = db.query(TaxEntry).filter(TaxEntry.id == entry_id).first()
        if not row:
            raise NotFoundError("That entry no longer exists.")
        return row

    @staticmethod
    def add_entry(db: Session, start_year: int, data: dict) -> dict:
        TaxService._check_year(start_year, date.today())
        row = TaxEntry(start_year=start_year)
        TaxService._apply(db, row, data)
        db.add(row)
        db.commit()
        logger.info("Added tax entry %s", row.id)
        return TaxService._entry_out(row, {})

    @staticmethod
    def update_entry(db: Session, entry_id: int, data: dict) -> dict:
        row = TaxService._get(db, entry_id)
        TaxService._apply(db, row, data)
        db.commit()
        logger.info("Updated tax entry %s", entry_id)
        return TaxService._entry_out(row, {})

    @staticmethod
    def delete_entry(db: Session, entry_id: int) -> None:
        db.delete(TaxService._get(db, entry_id))
        db.commit()
        logger.info("Deleted tax entry %s", entry_id)

    @staticmethod
    def set_interest_tax_free(db: Session, account_id: int, tax_free: bool) -> None:
        account = db.query(BankAccount).filter(BankAccount.id == account_id).first()
        if not account:
            raise NotFoundError("That bank account no longer exists.")
        account.interest_tax_free = tax_free
        db.commit()

    @staticmethod
    def before_account_deleted(db: Session, account: InvestmentAccount) -> None:
        """Keep gains made in a deleted account, under its name (SQLite may reuse its id)."""
        db.query(TaxEntry).filter(TaxEntry.account_id == account.id).update(
            {TaxEntry.account_id: None, TaxEntry.name: account.name}, synchronize_session=False)
