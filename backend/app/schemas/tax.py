from datetime import date as Date
from typing import List, Literal, Optional

from pydantic import BaseModel, Field, condecimal, model_validator

TaxKind = Literal["interest", "dividends", "self_employment", "rental", "other", "capital_gains"]
Amount = condecimal(max_digits=12, decimal_places=2)
Expenses = condecimal(max_digits=12, decimal_places=2, ge=0)


class TaxEntrySave(BaseModel):
    """`name` says where it came from. A capital gain takes its investment account's name instead."""
    kind: TaxKind
    name: Optional[str] = Field(default=None, max_length=120)
    account_id: Optional[int] = None
    amount: Amount
    expenses: Optional[Expenses] = None
    tax_free: bool = False
    before_rate_change: bool = False

    @model_validator(mode="after")
    def _fits_its_kind(self):
        self.name = " ".join((self.name or "").split()) or None
        if self.kind == "capital_gains":
            if self.account_id is None:
                raise ValueError("Choose the investment account.")
        else:
            self.account_id = None
            self.before_rate_change = False
            if self.name is None:
                raise ValueError("Say where this came from.")
            if self.amount < 0:
                raise ValueError("The amount can't be less than zero.")
        if self.kind not in ("self_employment", "rental"):
            self.expenses = None
        return self


class InterestChoice(BaseModel):
    tax_free: bool


class TaxEntryOut(BaseModel):
    id: int
    kind: TaxKind
    name: str
    account_id: Optional[int] = None
    amount: float
    expenses: Optional[float] = None
    tax_free: bool
    before_rate_change: bool


class PayRow(BaseModel):
    payslip_id: int
    pay_date: Date
    employer: str
    gross_pay: float
    taxable_pay: float
    taxable_worked_out: bool  # not on the payslip, so gross pay less pension
    income_tax: Optional[float] = None
    national_insurance: Optional[float] = None
    pension_employee: Optional[float] = None
    net_pay: float
    tax_code: Optional[str] = None
    ni_code: Optional[str] = None


class PayTotals(BaseModel):
    gross_pay: float
    taxable_pay: float
    income_tax: float
    national_insurance: float
    pension_employee: float
    net_pay: float


class InterestRow(BaseModel):
    """Interest on a bank account (from its transactions), or an entry typed in."""
    entry_id: Optional[int] = None
    bank_account_id: Optional[int] = None
    name: str
    amount: float
    tax_free: bool


class TaxLine(BaseModel):
    kind: Literal["earned", "interest", "dividends", "gains"]
    amount: float
    rate: float
    tax: float


class TaxEstimate(BaseModel):
    total_income: float
    personal_allowance: float
    taxable_income: float
    lines: List[TaxLine]
    income_tax: float
    gains_tax: float
    tax_paid: float
    owed: float  # negative for a refund


class TaxYearOut(BaseModel):
    start_year: int
    tax_year: str
    years: List[int]  # years to choose from: with known rates or something in them, newest first
    is_over: bool
    file_by: Date
    pay: List[PayRow]
    pay_totals: PayTotals
    months_without_payslip: List[Date]  # the first day of each tax month, once it's over
    interest_category_ids: List[int]
    interest_categories_suggested: bool
    interest: List[InterestRow]
    interest_total: float
    interest_taxable: float
    entries: List[TaxEntryOut]  # everything typed in apart from interest and gains
    gains: List[TaxEntryOut]
    gains_total: float
    estimate: Optional[TaxEstimate] = None  # None when the year's rates aren't known
