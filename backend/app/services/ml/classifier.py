# app/services/ml/classifier.py
"""Learns which category a transaction belongs in from the ones already categorised.

Runs entirely on this machine. scikit-learn is slow to import, so import this module only
where it's used, not when the app starts.
"""
import math
import re
from dataclasses import dataclass
from typing import List, Sequence

import numpy as np
from scipy.optimize import minimize
from scipy.sparse import hstack
from sklearn.feature_extraction import DictVectorizer
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.linear_model import LogisticRegression

from app.services.ml.dataset import Example
from app.services.progress import Report, no_report

MIN_EXAMPLES = 50
# The newest part of the training data, held back to learn how far to trust the model.
CALIBRATION_SHARE = 0.2
MIN_CALIBRATION = 30
# Roughly how much of the time learning takes goes on that.
CALIBRATION_WORK = 0.45


class NotEnoughDataError(Exception):
    """Too few categorised transactions, or only one category, to learn from."""


@dataclass(frozen=True)
class Prediction:
    category_id: int
    confidence: float  # the chance this category is right, 0 to 1


def split_by_date(examples: Sequence[Example], newest_share: float):
    """(older, newest) with no day in both. Expects the oldest first."""
    if not examples:
        return [], []
    cutoff = examples[min(int(len(examples) * (1 - newest_share)), len(examples) - 1)].date
    return [e for e in examples if e.date < cutoff], [e for e in examples if e.date >= cutoff]


def _clean(description: str) -> str:
    return re.sub(r"\d+", "#", description.lower())


def _details(e: Example) -> dict:
    return {
        f"income={e.is_income}": 1,
        f"account={e.account_id}": 1,
        f"weekday={e.date.weekday()}": 1,
        f"size={int(math.log2(abs(e.amount) + 1))}": 1,  # £0-1, £1-3, £3-7, £7-15 …
    }


class _Model:
    """Letter patterns in the description plus a few details, into logistic regression."""

    DETAILS_WEIGHT = 0.3  # the description matters most

    def __init__(self, examples: Sequence[Example]):
        # Letter patterns inside words cope with shortened and run-together merchant names.
        self.text = TfidfVectorizer(preprocessor=_clean, analyzer="char_wb", ngram_range=(2, 5),
                                    sublinear_tf=True, max_features=30000)
        self.details = DictVectorizer()
        self.text.fit([e.description for e in examples])
        self.details.fit([_details(e) for e in examples])
        self.regression = LogisticRegression(C=10, max_iter=1000)
        self.regression.fit(self._features(examples), [e.category_id for e in examples])

    def _features(self, examples: Sequence[Example]):
        return hstack([
            self.text.transform([e.description for e in examples]),
            self.details.transform([_details(e) for e in examples]) * self.DETAILS_WEIGHT,
        ]).tocsr()

    def top(self, examples: Sequence[Example]):
        """(category ids, raw scores) of the best category for each."""
        scores = self.regression.predict_proba(self._features(examples))
        return self.regression.classes_[scores.argmax(axis=1)], scores.max(axis=1)


class _Calibration:
    """Turns the model's raw score into the chance it's right, learnt from newer transactions
    it hadn't seen. A right answer it couldn't have given (a new category) counts as wrong.

    It starts from the raw score and moves away only as far as the evidence takes it. A higher
    score always stays more confident: the held-back transactions can all be familiar merchants,
    which says nothing about how to rank an unfamiliar one below them."""

    MIN_SLOPE = 0.2

    def __init__(self, scores: np.ndarray, right: np.ndarray):
        x = self._logit(scores)
        # One made-up right and one wrong answer, so a short perfect run never reads as certain.
        middle = float(np.median(x))
        x = np.append(x, [middle, middle])
        y = np.append(right.astype(int), [1, 0])

        def loss(params):
            z = params[0] * x + params[1]
            return np.sum(np.logaddexp(0, z) - y * z) + (params[0] - 1) ** 2

        fit = minimize(loss, x0=[1.0, 0.0], method="L-BFGS-B", bounds=[(self.MIN_SLOPE, None), (None, None)])
        self.slope, self.offset = (float(v) for v in fit.x)

    @staticmethod
    def _logit(scores: np.ndarray) -> np.ndarray:
        p = np.clip(scores, 1e-6, 1 - 1e-6)
        return np.log(p / (1 - p))

    def __call__(self, scores: np.ndarray) -> np.ndarray:
        return 1 / (1 + np.exp(-(self.slope * self._logit(scores) + self.offset)))


class CategoryClassifier:
    """Fit on examples with a category, oldest first, then ask for a category and confidence."""

    def __init__(self) -> None:
        self._model = None
        self._calibration = None

    @property
    def is_calibrated(self) -> bool:
        """False when there was too little data to check the confidence against."""
        return self._calibration is not None

    def fit(self, examples: Sequence[Example], report: Report = no_report) -> "CategoryClassifier":
        self._check(examples)
        self._calibration = None
        older, newest = split_by_date(examples, CALIBRATION_SHARE)
        # Suggestions are for what the rules miss, which is harder, so judge the model on those
        # when there are enough of them.
        missed = [e for e in newest if not e.covered_by_rule]
        held_back = missed if len(missed) >= MIN_CALIBRATION else newest
        if len(held_back) >= MIN_CALIBRATION and len({e.category_id for e in older}) > 1:
            ids, scores = _Model(older).top(held_back)
            self._calibration = _Calibration(scores, ids == np.array([e.category_id for e in held_back]))
        report(CALIBRATION_WORK)
        self._model = _Model(examples)
        report(1)
        return self

    def predict(self, examples: Sequence[Example]) -> List[Prediction]:
        if self._model is None:
            raise RuntimeError("fit() the classifier first")
        if not examples:
            return []
        ids, scores = self._model.top(examples)
        if self._calibration is not None:
            scores = self._calibration(scores)
        return [Prediction(int(i), float(s)) for i, s in zip(ids, scores)]

    @staticmethod
    def _check(examples: Sequence[Example]) -> None:
        if len(examples) < MIN_EXAMPLES:
            raise NotEnoughDataError(
                f"There are only {len(examples)} categorised transactions to learn from; "
                f"it needs at least {MIN_EXAMPLES}.")
        if len({e.category_id for e in examples}) < 2:
            raise NotEnoughDataError("Every transaction to learn from is in the same category.")
