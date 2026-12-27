"""UK income tax and Capital Gains Tax sums, for England, Wales and Northern Ireland.

An estimate from yearly totals: no database, no dates. Rates are from GOV.UK:
  gov.uk/government/publications/rates-and-allowances-income-tax
  gov.uk/guidance/capital-gains-tax-rates-and-allowances
and, for 2021/22 and 2022/23, Annex A of the Autumn Budget 2021 tax rates.

Left out: National Insurance on self-employment (Class 4), student loans, the High Income
Child Benefit Charge, Marriage Allowance, Gift Aid and tax relief on personal pensions.
"""
from dataclasses import dataclass, field
from decimal import ROUND_HALF_UP, Decimal
from typing import Dict, List, Optional, Tuple

ZERO = Decimal(0)
TAPER_FROM = Decimal(100_000)        # above this the personal allowance shrinks by £1 for every £2
STARTING_RATE_BAND = Decimal(5_000)  # savings taxed at 0%, less any other taxable income
INCOME_RATES = (Decimal(20), Decimal(40), Decimal(45))
SMALL_INCOME_ALLOWANCE = Decimal(1_000)  # one for trading, one for property


@dataclass(frozen=True)
class YearRates:
    additional_from: int                      # taxable income above this pays the additional rate
    dividend_allowance: int
    dividend_rates: Tuple[str, str, str]      # basic, higher, additional
    gains_exempt: int
    gains_rates: Tuple[int, int]              # basic, higher
    early_gains_rates: Optional[Tuple[int, int]] = None  # where rates changed during the year
    personal_allowance: int = 12_570
    basic_band: int = 37_700


# By the year each tax year starts in.
RATES: Dict[int, YearRates] = {
    2021: YearRates(150_000, 2_000, ("7.5", "32.5", "38.1"), 12_300, (10, 20)),
    2022: YearRates(150_000, 2_000, ("8.75", "33.75", "39.35"), 12_300, (10, 20)),
    2023: YearRates(125_140, 1_000, ("8.75", "33.75", "39.35"), 6_000, (10, 20)),
    2024: YearRates(125_140, 500, ("8.75", "33.75", "39.35"), 3_000, (18, 24), (10, 20)),
    2025: YearRates(125_140, 500, ("8.75", "33.75", "39.35"), 3_000, (18, 24)),
    2026: YearRates(125_140, 500, ("10.75", "35.75", "39.35"), 3_000, (18, 24)),
}


@dataclass
class YearIncome:
    """A year's totals. Pay is taxable pay; tax-free income is already left out."""
    pay: Decimal = ZERO
    self_employment: Decimal = ZERO
    self_employment_expenses: Decimal = ZERO
    rental: Decimal = ZERO
    rental_expenses: Decimal = ZERO
    other: Decimal = ZERO
    interest: Decimal = ZERO
    dividends: Decimal = ZERO
    gains: List[Decimal] = field(default_factory=list)        # losses are negative
    early_gains: List[Decimal] = field(default_factory=list)  # sold before the rates changed
    tax_paid: Decimal = ZERO


def _pence(value: Decimal) -> Decimal:
    return value.quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)


def after_allowance(income: Decimal, expenses: Decimal) -> Decimal:
    """Profit after expenses or the £1,000 allowance, whichever takes off more."""
    return max(ZERO, income - max(expenses, SMALL_INCOME_ALLOWANCE))


def personal_allowance(rates: YearRates, total_income: Decimal) -> Decimal:
    over = max(ZERO, total_income - TAPER_FROM)
    return max(ZERO, Decimal(rates.personal_allowance) - over // 2)


class _Bands:
    """Fills the bands from the bottom up, noting each slice taxed."""

    def __init__(self, rates: YearRates):
        self.tops = (Decimal(rates.basic_band), Decimal(rates.additional_from), None)
        self.used = ZERO
        self.lines: List[dict] = []

    def _note(self, kind: str, amount: Decimal, rate: Decimal) -> None:
        if amount > 0:
            self.lines.append({"kind": kind, "amount": amount, "rate": rate, "tax": _pence(amount * rate / 100)})

    def tax(self, kind: str, amount: Decimal, by_band) -> None:
        for top, rate in zip(self.tops, by_band):
            room = amount if top is None else min(amount, max(ZERO, top - self.used))
            self._note(kind, room, Decimal(rate))
            self.used += room
            amount -= room

    def nil(self, kind: str, amount: Decimal) -> None:
        """Covered by an allowance: no tax, but it still uses up the bands."""
        self._note(kind, amount, ZERO)
        self.used += amount


def _income_tax(rates: YearRates, earned: Decimal, interest: Decimal, dividends: Decimal,
                allowance: Decimal, on_interest: Decimal) -> Tuple[List[dict], Decimal]:
    """The slices taxed and the taxable income, with `on_interest` of the personal allowance
    set against interest and what's left of it against dividends."""
    on_earned = min(allowance, earned)
    taxable = {"earned": earned - on_earned, "interest": interest - on_interest,
               "dividends": max(ZERO, dividends - (allowance - on_earned - on_interest))}
    total = sum(taxable.values(), ZERO)

    # The savings allowance depends on the highest band any income reaches.
    savings_allowance = Decimal(0 if total > rates.additional_from else 500 if total > rates.basic_band else 1_000)
    bands = _Bands(rates)
    bands.tax("earned", taxable["earned"], INCOME_RATES)
    free = min(taxable["interest"], max(ZERO, STARTING_RATE_BAND - taxable["earned"]) + savings_allowance)
    bands.nil("interest", free)
    bands.tax("interest", taxable["interest"] - free, INCOME_RATES)
    free = min(taxable["dividends"], Decimal(rates.dividend_allowance))
    bands.nil("dividends", free)
    bands.tax("dividends", taxable["dividends"] - free, rates.dividend_rates)
    return bands.lines, total


def _best_income_tax(rates: YearRates, earned: Decimal, interest: Decimal,
                     dividends: Decimal) -> Tuple[List[dict], Decimal, Decimal]:
    """The slices taxed, taxable income and personal allowance, with the allowance used where it
    saves most. That's always at a point where one of the 0% amounts is exactly filled."""
    allowance = personal_allowance(rates, earned + interest + dividends)
    spare = max(ZERO, allowance - earned)
    least, most = max(ZERO, min(spare - dividends, interest)), min(spare, interest)
    points = {least, most, spare - max(ZERO, dividends - rates.dividend_allowance)}
    points |= {interest - STARTING_RATE_BAND - extra for extra in (0, 500, 1_000)}
    lines, taxable = min(
        (_income_tax(rates, earned, interest, dividends, allowance, min(most, max(least, p))) for p in sorted(points)),
        key=lambda r: sum((line["tax"] for line in r[0]), ZERO))
    return lines, taxable, allowance


def _gains_tax(rates: YearRates, income: YearIncome, taxable_income: Decimal) -> List[dict]:
    """Losses, the exempt amount and any unused basic rate band go where they save most."""
    groups = [(income.gains, rates.gains_rates), (income.early_gains, rates.early_gains_rates or rates.gains_rates)]
    left = [sum((g for g in gains if g > 0), ZERO) for gains, _ in groups]
    off = -sum((g for gains, _ in groups for g in gains if g < 0), ZERO)
    for relief in (off, Decimal(rates.gains_exempt)):  # against the higher-taxed gains first
        for i in (0, 1):
            used = min(relief, left[i])
            left[i] -= used
            relief -= used
    lines = []
    basic = max(ZERO, Decimal(rates.basic_band) - taxable_income)
    for i in (1, 0):  # the basic band saves more on the earlier gains
        at_basic = min(basic, left[i])
        basic -= at_basic
        for amount, rate in zip((at_basic, left[i] - at_basic), groups[i][1]):
            if amount > 0:
                lines.append({"kind": "gains", "amount": amount, "rate": Decimal(rate),
                              "tax": _pence(amount * rate / 100)})
    return lines


def estimate(start_year: int, income: YearIncome) -> Optional[dict]:
    """The tax for a year, less what was paid through PAYE. None when its rates aren't known."""
    rates = RATES.get(start_year)
    if rates is None:
        return None
    earned = (income.pay + income.other
              + after_allowance(income.self_employment, income.self_employment_expenses)
              + after_allowance(income.rental, income.rental_expenses))
    lines, taxable, allowance = _best_income_tax(rates, earned, income.interest, income.dividends)
    gains = _gains_tax(rates, income, taxable)
    income_tax = sum((line["tax"] for line in lines), ZERO)
    gains_tax = sum((line["tax"] for line in gains), ZERO)
    return {
        "total_income": earned + income.interest + income.dividends,
        "personal_allowance": allowance,
        "taxable_income": taxable,
        "lines": [*lines, *gains],
        "income_tax": income_tax,
        "gains_tax": gains_tax,
        "tax_paid": income.tax_paid,
        "owed": income_tax + gains_tax - income.tax_paid,  # negative: a refund
    }
