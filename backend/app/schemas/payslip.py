from datetime import date as Date, datetime
from typing import List, Literal, Optional

from pydantic import BaseModel, ConfigDict, Field, condecimal, field_validator

Money = condecimal(max_digits=12, decimal_places=2, ge=0)
SignedMoney = condecimal(max_digits=12, decimal_places=2)


class Deduction(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    name: str = Field(min_length=1, max_length=80)
    amount: SignedMoney

    @field_validator("name")
    @classmethod
    def _trim(cls, v):
        if not v.strip():
            raise ValueError("Give the deduction a name.")
        return v.strip()


class DeductionOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    name: str
    amount: float


class ReadOption(BaseModel):
    """One value an unclear field could be, with the label it was printed beside."""
    value: object
    label: str = ""
    to_date: bool = False  # from a year-to-date column


class DeductionRead(BaseModel):
    name: str
    amount: Optional[float] = None  # None when it was unclear which amount is its
    options: List[ReadOption] = Field(default_factory=list)


class PayslipSave(BaseModel):
    """The checked figures. Leave a figure empty when it isn't on the payslip."""
    employer: str = Field(min_length=1, max_length=120)
    pay_date: Date
    period: Optional[str] = Field(default=None, max_length=60)
    gross_pay: Money
    taxable_pay: Optional[Money] = None
    income_tax: Optional[SignedMoney] = None  # negative for a tax refund
    national_insurance: Optional[SignedMoney] = None
    pension_employee: Optional[Money] = None
    pension_employer: Optional[Money] = None
    net_pay: Money
    tax_code: Optional[str] = Field(default=None, max_length=20)
    ni_code: Optional[str] = Field(default=None, max_length=5)
    pension_before_gross: bool = False
    pension_account_id: Optional[int] = None
    deductions: List[Deduction] = Field(default_factory=list, max_length=30)

    @field_validator("employer")
    @classmethod
    def _employer(cls, v):
        if not v.strip():
            raise ValueError("Enter the employer.")
        return " ".join(v.split())

    @field_validator("period")
    @classmethod
    def _period(cls, v):
        return (v or "").strip() or None

    @field_validator("tax_code", "ni_code")
    @classmethod
    def _code(cls, v):
        return " ".join((v or "").upper().split()) or None


class PayslipCreate(PayslipSave):
    file_hash: Optional[str] = Field(default=None, pattern=r"^[0-9a-f]{64}$")


class TransactionChoice(BaseModel):
    """The bank transaction for a payslip; null goes back to finding it automatically."""
    transaction_id: Optional[int] = None


# ── Reading a PDF ─────────────────────────────────────────────────────────
class ReadField(BaseModel):
    """`missing`: not found on the payslip. `unclear`: found, but with more than one possible value."""
    value: Optional[object] = None
    status: Literal["read", "missing", "unclear"]
    options: List[ReadOption] = Field(default_factory=list)  # only when unclear


class PayslipReadResult(BaseModel):
    needs_password: bool = False
    has_text: bool = True
    file_hash: Optional[str] = None
    fields: dict[str, ReadField] = Field(default_factory=dict)
    deductions: List[DeductionRead] = Field(default_factory=list)
    pension_before_gross: bool = False
    pension_account_id: Optional[int] = None


# ── Saved payslips ────────────────────────────────────────────────────────
class PayTransaction(BaseModel):
    id: int
    date: Date
    description: str
    amount: float
    account_name: Optional[str] = None


class BankMatch(BaseModel):
    status: Literal["matched", "differs", "none"]
    difference: Optional[float] = None  # received less net pay
    transaction: Optional[PayTransaction] = None
    chosen: bool = False  # picked by the user rather than found


class PayslipOut(BaseModel):
    id: int
    employer: str
    pay_date: Date
    period: Optional[str] = None
    tax_year: str
    gross_pay: float
    taxable_pay: Optional[float] = None
    tax_code: Optional[str] = None
    ni_code: Optional[str] = None
    income_tax: Optional[float] = None
    national_insurance: Optional[float] = None
    pension_employee: Optional[float] = None
    pension_employer: Optional[float] = None
    net_pay: float
    pension_before_gross: bool
    pension_account_id: Optional[int] = None
    deductions: List[DeductionOut]
    other_deductions: float
    # Net pay less what gross minus deductions comes to: 0 when the payslip adds up.
    unexplained: float
    bank: BankMatch
    updated_at: Optional[datetime] = None


class PayslipTotals(BaseModel):
    tax_year: Optional[str] = None  # e.g. "2026/27"; None for all time
    count: int
    gross_pay: float
    income_tax: float
    national_insurance: float
    pension_employee: float
    pension_employer: float
    other_deductions: float
    net_pay: float


class PayslipList(BaseModel):
    payslips: List[PayslipOut]
    tax_years: List[PayslipTotals]
    total: PayslipTotals
