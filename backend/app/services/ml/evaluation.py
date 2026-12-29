# app/services/ml/evaluation.py
"""Measures the category classifier the way it would be used: learn from older transactions,
then predict newer ones. The result holds only counts, shares and category ids."""
from collections import Counter, defaultdict
from dataclasses import dataclass, field
from typing import Dict, List, Optional, Sequence

from app.services.ml.classifier import CategoryClassifier, split_by_date
from app.services.ml.dataset import Example

TEST_SHARE = 0.25
THRESHOLDS = (0.5, 0.7, 0.8, 0.9)
BANDS = ((0.0, 0.5), (0.5, 0.7), (0.7, 0.8), (0.8, 0.9), (0.9, 1.01))


@dataclass
class Score:
    """How often each was right. The baseline having no answer counts as wrong."""
    count: int
    model: Optional[float]
    baseline: Optional[float]


@dataclass
class Threshold:
    minimum: float
    suggested: float  # share of transactions that would get a suggestion
    right: Optional[float]  # share of those suggestions that are right


@dataclass
class Band:
    low: float
    high: float
    count: int
    said: float
    right: float


@dataclass
class Evaluation:
    trained_on: int
    tested_on: int
    sources: Dict[str, int]
    categories: int
    is_calibrated: bool
    everything: Score
    rules_miss: Score
    new_merchants: Score
    # On the transactions rules miss, or on all of them if the rules missed none.
    thresholds: List[Threshold] = field(default_factory=list)
    bands: List[Band] = field(default_factory=list)
    by_category: Dict[int, Score] = field(default_factory=dict)


def last_used_categories(examples: Sequence[Example]) -> Dict[str, int]:
    """The simple alternative to a model: whatever each merchant was filed under last time."""
    return {e.merchant: e.category_id for e in examples}


def _share(values: List[bool]) -> Optional[float]:
    return sum(values) / len(values) if values else None


def evaluate(examples: Sequence[Example]) -> Evaluation:
    train, test = split_by_date(examples, TEST_SHARE)
    classifier = CategoryClassifier().fit(train)

    last_used = last_used_categories(train)
    rows = [
        (e, p.confidence, p.category_id == e.category_id, last_used.get(e.merchant) == e.category_id)
        for e, p in zip(test, classifier.predict(test))
    ]

    def score(chosen) -> Score:
        return Score(len(chosen), _share([r[2] for r in chosen]), _share([r[3] for r in chosen]))

    missed = [r for r in rows if not r[0].covered_by_rule]
    result = Evaluation(
        trained_on=len(train), tested_on=len(test),
        sources=dict(Counter(e.source for e in examples)),
        categories=len({e.category_id for e in examples}),
        is_calibrated=classifier.is_calibrated,
        everything=score(rows),
        rules_miss=score(missed),
        new_merchants=score([r for r in rows if r[0].merchant not in last_used]),
    )

    judged = missed or rows
    for minimum in THRESHOLDS:
        shown = [r for r in judged if r[1] >= minimum]
        result.thresholds.append(Threshold(minimum, len(shown) / len(judged), _share([r[2] for r in shown])))
    for low, high in BANDS:
        band = [r for r in judged if low <= r[1] < high]
        if band:
            result.bands.append(Band(low, min(high, 1.0), len(band),
                                     sum(r[1] for r in band) / len(band), _share([r[2] for r in band])))

    grouped = defaultdict(list)
    for r in judged:
        grouped[r[0].category_id].append(r)
    result.by_category = {category_id: score(group) for category_id, group in grouped.items()}
    return result
