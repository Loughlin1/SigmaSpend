# app/services/anomalies.py
"""Finds possible duplicates and unusual amounts with simple statistics. Works on plain
transactions and touches no database, so each rule can be tested on its own."""
import math
import re
from collections import defaultdict
from dataclasses import dataclass
from difflib import SequenceMatcher
from statistics import median
from typing import Dict, List, Sequence, Set

from app.services.ml.dataset import merchant_key

# The same payment can be dated a few days apart in two exports. Within one export, only
# the same or the next day suggests being charged twice.
DUPLICATE_DAYS = 3
CHARGED_TWICE_DAYS = 1
DUPLICATE_MIN_AMOUNT = 5  # two small, equal purchases close together are usually just that

MERCHANT_HISTORY = 6
CATEGORY_HISTORY = 20
# How far above usual, in robust standard deviations of the log amount. The floor stops
# merchants that always charge the same from flagging small rises.
UNUSUAL_SCORE = 4
SPREAD_FLOOR = 0.15
MERCHANT_MIN_RISE = 20
CATEGORY_MIN_RISE = 50

# Words banks add around the merchant's name
_BANK_WORDS = set(
    "card payment payments purchase to from on at the visa mastercard debit credit direct dd so "
    "contactless pos bank transfer faster online ref reference gbp gb uk ltd limited co com www".split()
)


@dataclass(frozen=True)
class DuplicateFound:
    expense_id: int
    other_id: int


@dataclass(frozen=True)
class AmountFound:
    expense_id: int
    typical_amount: float
    typical_for: str


def _words(description: str) -> tuple:
    words = merchant_key(description).split()
    return tuple(w for w in words if w not in _BANK_WORDS) or tuple(words)


def same_merchant(a: str, b: str) -> bool:
    """Whether two descriptions look like one merchant worded by different exports."""
    first, second = _words(a), _words(b)
    if first == second:
        return True
    short, long = sorted((set(first), set(second)), key=len)
    if short <= long and max(map(len, short)) >= 4:
        return True
    return SequenceMatcher(None, " ".join(first), " ".join(second)).ratio() >= 0.85


def _same_export(a, b) -> bool:
    if a.import_batch or b.import_batch:
        return a.import_batch == b.import_batch
    # Imports weren't always recorded: one bank export words a merchant the same way each time.
    return re.sub(r"\d+", "#", a.description.lower()) == re.sub(r"\d+", "#", b.description.lower())


def find_duplicates(expenses: Sequence, targets: Set[int]) -> List[DuplicateFound]:
    """Transactions among `targets` that match one added earlier: same account, direction and
    amount, a similar description and close dates. Regular repeats (a daily fare) are left out."""
    alike = defaultdict(list)
    for e in expenses:
        if e.amount >= DUPLICATE_MIN_AMOUNT:
            alike[(e.account_id, bool(e.is_income), round(e.amount * 100))].append(e)

    found = []
    for group in alike.values():
        if len(group) < 2:
            continue
        group.sort(key=lambda e: e.id)
        used = set()

        def close(a, b) -> bool:
            days = CHARGED_TWICE_DAYS if _same_export(a, b) else DUPLICATE_DAYS
            return abs((a.date - b.date).days) <= days

        for i, e in enumerate(group):
            if e.id not in targets:
                continue
            options = [o for o in group[:i] if o.id not in used and close(e, o)
                       and same_merchant(e.description, o.description)]
            if not options:
                continue
            # A different export first (the same payment twice), then the nearest day.
            other = min(options, key=lambda o: (_same_export(e, o), abs((e.date - o.date).days), o.id))
            rest = [o for o in group if o.id not in (e.id, other.id) and same_merchant(e.description, o.description)]
            repeats = sum(any(o is not p and _same_export(o, p) and close(o, p) for p in rest) for o in rest)
            if repeats >= 2:
                continue
            used.add(other.id)
            found.append(DuplicateFound(e.id, other.id))
    return found


def _usual(amounts: List[float]):
    """(middle, spread) of the log amounts. Medians, so the odd one out barely moves them."""
    logs = [math.log(a) for a in amounts]
    middle = median(logs)
    return middle, max(1.4826 * median(abs(v - middle) for v in logs), SPREAD_FLOOR)


def find_unusual_amounts(expenses: Sequence, targets: Set[int], skip_categories: Set[int]) -> List[AmountFound]:
    """Transactions among `targets` far larger than usual for their merchant or, for a merchant
    with little history, their category. `skip_categories` (savings) naturally vary."""
    by_merchant: Dict[tuple, List[float]] = defaultdict(list)
    by_category: Dict[tuple, List[float]] = defaultdict(list)
    considered = [e for e in expenses if e.amount > 0 and e.category_id not in skip_categories]
    for e in considered:
        by_merchant[(bool(e.is_income), _words(e.description))].append(e.amount)
        if e.category_id is not None:
            by_category[(bool(e.is_income), e.category_id)].append(e.amount)

    usual = {}
    found = []
    for e in considered:
        if e.id not in targets:
            continue
        key, least, rise, basis = (bool(e.is_income), _words(e.description)), MERCHANT_HISTORY, MERCHANT_MIN_RISE, "merchant"
        amounts = by_merchant[key]
        if len(amounts) < least:
            key, least, rise, basis = (bool(e.is_income), e.category_id), CATEGORY_HISTORY, CATEGORY_MIN_RISE, "category"
            amounts = by_category.get(key, [])
            if len(amounts) < least:
                continue
        if (basis, key) not in usual:
            usual[(basis, key)] = _usual(amounts)
        middle, spread = usual[(basis, key)]
        typical = math.exp(middle)
        if (math.log(e.amount) - middle) / spread > UNUSUAL_SCORE and e.amount - typical >= rise:
            found.append(AmountFound(e.id, round(typical, 2), basis))
    return found
