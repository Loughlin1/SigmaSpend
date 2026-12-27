from datetime import date as Date
from typing import Dict, List, Literal, Optional

from pydantic import BaseModel, Field, condecimal, field_validator

Money = condecimal(max_digits=14, decimal_places=2, ge=0)
Kind = Literal["investments", "savings"]


# ── Accounts ──────────────────────────────────────────────────────────────
MAX_TERMS = 20
MIN_TERM = 3


def clean_terms(terms: Optional[List[str]]) -> Optional[List[str]]:
    """Strip each word, drop blanks and repeats (ignoring capitals), keeping the order."""
    if terms is None:
        return None
    out, seen = [], set()
    for t in terms:
        t = " ".join((t or "").split())
        if not t or t.lower() in seen:
            continue
        if len(t) < MIN_TERM:
            raise ValueError(f"“{t}” is too short: use at least {MIN_TERM} characters, so it doesn’t match everything.")
        if len(t) > 60:
            raise ValueError(f"“{t[:20]}…” is too long: keep each to 60 characters.")
        seen.add(t.lower())
        out.append(t)
    if len(out) > MAX_TERMS:
        raise ValueError(f"Use at most {MAX_TERMS} words for one account.")
    return out


class InvestmentAccountCreate(BaseModel):
    name: str = Field(min_length=1, max_length=80)
    provider: Optional[str] = Field(default=None, max_length=80)
    kind: Kind = "investments"
    match_terms: List[str] = Field(default_factory=list, max_length=100)
    # The groups to put the account in.
    group_ids: List[int] = Field(default_factory=list, max_length=100)

    @field_validator("match_terms")
    @classmethod
    def _terms(cls, v):
        return clean_terms(v)

    @field_validator("name")
    @classmethod
    def _strip_name(cls, v):
        v = v.strip()
        if not v:
            raise ValueError("Give the account a name.")
        return v


class InvestmentAccountUpdate(BaseModel):
    """Partial update: only the fields sent are changed."""
    name: Optional[str] = Field(default=None, min_length=1, max_length=80)
    provider: Optional[str] = Field(default=None, max_length=80)
    kind: Optional[Kind] = None
    is_closed: Optional[bool] = None
    match_terms: Optional[List[str]] = Field(default=None, max_length=100)
    # Replaces the groups the account is in; leave out to keep them.
    group_ids: Optional[List[int]] = Field(default=None, max_length=100)

    @field_validator("match_terms")
    @classmethod
    def _terms(cls, v):
        return clean_terms(v)


class InvestmentAccountResponse(BaseModel):
    id: int
    name: str
    provider: Optional[str] = None
    kind: Kind
    is_closed: bool = False
    match_terms: List[str] = Field(default_factory=list)
    group_ids: List[int] = Field(default_factory=list)

    @field_validator("match_terms", mode="before")
    @classmethod
    def _none_is_empty(cls, v):
        return v or []

    model_config = {"from_attributes": True}


# ── Groups ────────────────────────────────────────────────────────────
class AccountGroupCreate(BaseModel):
    name: str = Field(min_length=1, max_length=80)
    account_ids: List[int] = Field(default_factory=list, max_length=100)

    @field_validator("name")
    @classmethod
    def _strip_name(cls, v):
        v = v.strip()
        if not v:
            raise ValueError("Give the group a name.")
        return v


class AccountGroupUpdate(BaseModel):
    """Partial update: only the fields sent are changed. `account_ids` replaces the members."""
    name: Optional[str] = Field(default=None, min_length=1, max_length=80)
    account_ids: Optional[List[int]] = Field(default=None, max_length=100)


class AccountGroupResponse(BaseModel):
    id: int
    name: str
    account_ids: List[int]


# ── Balances ──────────────────────────────────────────────────────────────
class BalanceEntry(BaseModel):
    account_id: int
    # None removes that account's balance on the date.
    balance: Optional[Money] = None


class BalancesUpdate(BaseModel):
    """Balances on one date, for any number of accounts. Accounts left out are unchanged."""
    balances: List[BalanceEntry] = Field(min_length=1, max_length=100)


class AccountBalanceResponse(BaseModel):
    account_id: int
    date: Date
    balance: float

    model_config = {"from_attributes": True}


# ── Deposits & withdrawals ────────────────────────────────────────────────
class InvestmentTransaction(BaseModel):
    """A transaction in an investing or saving category. Money out of a bank account is
    a deposit; money in to one is a withdrawal. Or a payslip's pension contribution, when
    `source` is "payslip" and `id` is the payslip's."""
    source: Literal["bank", "payslip"] = "bank"
    id: int
    # Set when this is one part of a split transaction: the part's id.
    part: Optional[int] = None
    date: Date
    description: str
    notes: Optional[str] = None
    amount: float
    is_income: bool
    account_name: Optional[str] = None
    category_name: Optional[str] = None
    kind: Literal["investing", "saving"]
    # Set on a deposit whose arrival in another of your accounts was also imported: the
    # account it went to. That arrival is left out, so the transfer is counted once.
    transfer_to: Optional[str] = None
    # For money taken out of a savings account whose own side was imported too: that account.
    transfer_from: Optional[str] = None
    # The investment or savings account this went to (or came from), by the words set on
    # the account; None when no account's words match.
    linked_account_id: Optional[int] = None
    linked_account_name: Optional[str] = None


class InvestmentTransactionList(BaseModel):
    transactions: List[InvestmentTransaction]
    deposits: float
    withdrawals: float
    count: int
    transfers: int = 0
    unlinked: int = 0


class MatchExample(BaseModel):
    date: Date
    description: str
    amount: float
    is_income: bool


class MatchPreview(BaseModel):
    """What a set of words would link to an account: how many transactions (all time),
    a few of them, and how many others mention them but go to an account with a longer match."""
    count: int
    examples: List[MatchExample]
    taken: int = 0
    taken_by: List[str] = Field(default_factory=list)


# ── Page summary ──────────────────────────────────────────────────────────
class CategoryRef(BaseModel):
    id: int
    name: str


class MonthContribution(BaseModel):
    month: str  # YYYY-MM
    investing: float
    saving: float


class ContributionSummary(BaseModel):
    """Average money moved into investing and saving categories each month."""
    start_month: Optional[str] = None
    end_month: Optional[str] = None
    months: int
    monthly_investing: float
    monthly_saving: float
    by_month: List[MonthContribution]


class AccountSummary(InvestmentAccountResponse):
    """An account with its latest balance and the change since the balance before."""
    balance: Optional[float] = None
    balance_date: Optional[Date] = None
    change: Optional[float] = None
    change_since: Optional[Date] = None


class HistoryPoint(BaseModel):
    """Totals on a date any balance was entered: each account counts with its latest
    balance on or before that date. `entered` holds the balances entered that day, by
    account id. Change since the date before is split into money put in (less money taken
    out), the opening balances of accounts added since, and growth."""
    date: Date
    investments: float
    savings: float
    total: float
    entered: Dict[int, float]
    # Every account's balance counted on the date (entered that day or carried forward).
    by_account: Dict[int, float]
    change: Optional[float] = None
    contributed: Optional[float] = None
    growth: Optional[float] = None
    # Money put in since the date before (deposits less withdrawals), by linked account id.
    contributed_by_account: Dict[int, float] = Field(default_factory=dict)
    # What accounts added since the date before already held, by account id and in total:
    # neither money put in nor growth.
    added: float = 0.0
    added_by_account: Dict[int, float] = Field(default_factory=dict)


class InvestmentSummary(BaseModel):
    accounts: List[AccountSummary]
    groups: List[AccountGroupResponse]
    investment_categories: List[CategoryRef]
    savings_categories: List[CategoryRef]
    # True when the categories were never chosen and these are suggestions.
    categories_suggested: bool
    contributions: ContributionSummary
    history: List[HistoryPoint]
