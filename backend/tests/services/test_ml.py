"""The category classifier, its evaluation and its report. All data here is made up."""
import datetime
import logging
import random
import subprocess
import sys

import pytest

from app.models.bank_account import BankAccount
from app.models.category import Category
from app.models.category_rules import CategoryRule
from app.models.category_suggestion import ACCEPTED, PENDING, REJECTED, CategorySuggestion
from app.models.expense import Expense
from app.models.expense_split import ExpenseSplit
from app.services.ml import report
from app.services.ml.classifier import (CategoryClassifier, NotEnoughDataError, _Calibration, split_by_date)
from app.services.ml.dataset import Example, load_examples, merchant_key
from app.services.ml.evaluation import Evaluation, Score, evaluate
from app.services.ml.usage import Usage, load_usage

FOOD, TRAVEL, PUB = 1, 2, 3
MERCHANTS = {FOOD: ["TESCO STORES", "SAINSBURYS S/MKT", "ALDI"], TRAVEL: ["TFL TRAVEL", "TRAINLINE", "UBER TRIP"],
             PUB: ["RED LION PUB", "CROWN PUB", "SWAN PUB"]}
START = datetime.date(2025, 1, 1)


def example(description, category_id=None, day=0, amount=10.0, **more):
    return Example(description=description, amount=amount, is_income=False, account_id=1,
                   date=START + datetime.timedelta(days=day), category_id=category_id, source="manual", **more)


def history(count=300, wrong=0.0, seed=1):
    rng = random.Random(seed)
    out = []
    for i in range(count):
        category = rng.choice([FOOD, TRAVEL, PUB])
        name = f"{rng.choice(MERCHANTS[category])} {rng.randint(100, 9999)}"
        if rng.random() < wrong:
            category = rng.choice([FOOD, TRAVEL, PUB])
        out.append(example(name, category, day=i))
    return out


@pytest.mark.parametrize("description, key", [
    ("TESCO STORES 1234", "tesco stores"),
    ("Tesco  Stores 99 ", "tesco stores"),
    ("SAINSBURY'S S/MKT 12/05", "sainsburys smkt"),
    ("Landlord Rent August", "landlord rent"),
    ("12345", "12345"),  # nothing but numbers: keep them
])
def test_merchant_key(description, key):
    assert merchant_key(description) == key


def test_split_by_date_never_shares_a_day():
    rows = [example("A", FOOD, day=d) for d in (0, 1, 2, 2, 2, 3)]
    older, newest = split_by_date(rows, 0.5)
    assert (len(older), len(newest)) == (2, 4)
    assert split_by_date([], 0.5) == ([], [])


@pytest.fixture(scope="module")
def fitted():
    return CategoryClassifier().fit(history())


@pytest.fixture(scope="module")
def evaluated():
    return evaluate(history())


class TestClassifier:
    def test_known_and_similar_merchants(self, fitted):
        model = fitted
        assert model.is_calibrated
        got = model.predict([example("TESCO STORES 5555"), example("GREEN DRAGON PUB"), example("TFL TRAVEL CH")])
        assert [p.category_id for p in got] == [FOOD, PUB, TRAVEL]
        assert all(0 < p.confidence < 1 for p in got)
        assert model.predict([]) == []

    def test_unsure_about_something_new(self):
        model = CategoryClassifier().fit(history(wrong=0.2))
        known, new = model.predict([example("TESCO STORES 5555"), example("ZZYZX QQQ")])
        assert new.confidence < known.confidence

    def test_confidence_matches_how_often_it_is_right(self):
        # Three in ten labels are random, so about 80% of the best guesses can be right.
        model = CategoryClassifier().fit(history(1200, wrong=0.3))
        test = history(600, wrong=0.3, seed=2)
        got = model.predict(test)
        right = sum(p.category_id == e.category_id for p, e in zip(got, test)) / len(test)
        assert sum(p.confidence for p in got) / len(got) == pytest.approx(right, abs=0.06)

    def test_needs_enough_to_learn_from(self):
        with pytest.raises(NotEnoughDataError):
            CategoryClassifier().fit(history(10))
        with pytest.raises(NotEnoughDataError):
            CategoryClassifier().fit([example("A", FOOD, day=i) for i in range(80)])
        with pytest.raises(RuntimeError):
            CategoryClassifier().predict([example("A")])

    def test_too_little_to_calibrate(self):
        model = CategoryClassifier().fit(history(60))
        assert not model.is_calibrated
        assert model.predict([example("TESCO STORES")])[0].category_id == FOOD


def test_calibration_copes_when_every_answer_is_the_same_or_scores_mislead():
    import numpy as np
    scores = np.linspace(0.5, 0.99, 40)
    for right in (np.ones(40, bool), np.zeros(40, bool), scores < 0.7):
        got = _Calibration(scores, right)(scores)
        assert ((got > 0) & (got < 1)).all()
        assert (np.diff(got) > 0).all()  # a higher score never means less confidence


class TestLoadExamples:
    @pytest.fixture
    def setup(self, db_session):
        account = BankAccount(account_name="A", bank_name="B", amount_style="single_column",
                              invert_amounts=False, mappings={})
        food, pub = Category(name="Food"), Category(name="Pub")
        db_session.add_all([account, food, pub])
        db_session.flush()
        db_session.add(CategoryRule(keyword="tesco", match_field="description", category_id=food.id))

        def add(description, category_id, source=None, day=1):
            e = Expense(account_id=account.id, date=datetime.date(2026, 1, day), amount=5, description=description,
                        category_id=category_id, category_source=source, transaction_hash=f"{description}{day}")
            db_session.add(e)
            db_session.flush()
            return e
        return db_session, food.id, pub.id, add

    def test_sources_rules_and_order(self, setup):
        db, food, pub, add = setup
        add("TESCO 1", food, day=9)            # not recorded, but the rule agrees
        add("TESCO 2", pub, day=8)             # not recorded, and the rule disagrees
        add("TESCO 3", food, "manual", day=7)  # recorded
        add("SWAN", pub, day=6)
        add("MYSTERY", None)
        got = [(e.description, e.source, e.covered_by_rule) for e in load_examples(db)]
        assert got == [("SWAN", "manual", False), ("TESCO 3", "manual", True),
                       ("TESCO 2", "manual", True), ("TESCO 1", "rule", True)]

    def test_leaves_out_split_transactions(self, setup):
        db, food, pub, add = setup
        e = add("AMAZON", food)
        db.add_all([ExpenseSplit(expense_id=e.id, amount=2, category_id=food),
                    ExpenseSplit(expense_id=e.id, amount=3, category_id=pub)])
        db.flush()
        assert load_examples(db) == []

    def test_logs_nothing(self, setup, caplog):
        db, food, _, add = setup
        add("TESCO SECRET", food)
        with caplog.at_level(logging.DEBUG):
            assert len(load_examples(db)) == 1
        assert "sigmaspend" not in {r.name.split(".")[0] for r in caplog.records}


class TestEvaluation:
    def test_tests_on_newer_transactions_and_compares(self):
        rows = history(400)
        rows += [example(f"NEW{i % 7}X INN PUB", PUB, day=400 + i) for i in range(20)]
        result = evaluate(rows)
        assert result.trained_on + result.tested_on == 420
        assert result.tested_on == 105
        assert result.everything.model > 0.9
        assert result.new_merchants.count == 0 or result.new_merchants.baseline == 0
        assert sum(b.count for b in result.bands) == result.rules_miss.count == 105
        shares = [t.suggested for t in result.thresholds]
        assert shares == sorted(shares, reverse=True)

    def test_merchants_not_seen_before(self):
        rows = history(300) + [example(f"{n} PUB", PUB, day=300 + i)
                               for i, n in enumerate(["FOX", "BELL", "PLOUGH", "ANCHOR"] * 5)]
        result = evaluate(rows)
        assert result.new_merchants.count == 20
        assert result.new_merchants.baseline == 0
        assert result.new_merchants.model > 0.7


def make_result(model, baseline, count=200):
    score = Score(count, model, baseline)
    return Evaluation(600, 200, {"rule": 500, "manual": 300}, 5, True, score, score, Score(0, None, None))


class TestReport:
    @pytest.mark.parametrize("args, start", [
        ((0.9, 0.7), "Worth using: right 20 points"),
        ((0.71, 0.7), "About the same"),
        ((0.5, 0.7), "Not worth using yet"),
        ((0.9, 0.7, 20), "Too soon to say"),
        ((None, None, 0), "Too soon to say"),
    ])
    def test_verdict(self, args, start):
        assert report.verdict(make_result(*args)).startswith(start)

    def test_shows_no_transactions(self, evaluated):
        text = report.render(evaluated).lower()
        assert "how often it's right" in text
        for names in MERCHANTS.values():
            assert not [n for n in names if n.lower() in text]

    def test_category_names_only_when_asked(self, evaluated):
        result = evaluated
        names = {FOOD: "Groceries", TRAVEL: "Trains", PUB: "Pubs"}
        assert "Groceries" not in report.render(result)
        assert "Groceries" in report.render(result, names)


class TestUsage:
    @pytest.fixture
    def suggested(self, db_session):
        account = BankAccount(account_name="Test", bank_name="Test Bank", mappings={})
        food, travel = Category(name="Food"), Category(name="Travel")
        db_session.add_all([account, food, travel])
        db_session.flush()

        def add(status, confidence, now=None, split=False):
            """Food was suggested; `now` is the category the transaction has today."""
            category_id = {"food": food.id, "travel": travel.id, None: None}[now]
            e = Expense(account_id=account.id, date=datetime.date(2026, 1, 1), amount=10, description="SECRET SHOP",
                        category_id=category_id, transaction_hash=f"u{db_session.query(Expense).count()}")
            if split:
                e.splits = [ExpenseSplit(position=i, amount=5, category_id=food.id) for i in range(2)]
            db_session.add(e)
            db_session.flush()
            db_session.add(CategorySuggestion(expense_id=e.id, category_id=food.id, confidence=confidence, status=status))
            db_session.commit()
        return add

    def test_judges_by_the_category_it_has_now(self, suggested, db_session):
        suggested(ACCEPTED, 0.95, "food")
        suggested(ACCEPTED, 0.85, "travel")  # accepted, then corrected
        suggested(REJECTED, 0.6)
        suggested(REJECTED, 0.6, "food")  # turned down, then filed there after all
        suggested(PENDING, 0.8, "food")  # answered by choosing a category, not yet tidied up
        suggested(PENDING, 0.9)  # still waiting
        suggested(ACCEPTED, 0.9, "food", split=True)
        usage = load_usage(db_session)
        assert (usage.decided, usage.right, usage.changed_later, usage.waiting) == (5, 3, 1, 1)
        assert (usage.confident, usage.confident_right) == (3, 2)
        assert [(b.low, b.count, b.right) for b in usage.bands] == [(0.5, 2, 0.5), (0.8, 2, 0.5), (0.9, 1, 1.0)]

    def test_shown_in_the_report(self, suggested, db_session, evaluated):
        suggested(ACCEPTED, 0.95, "food")
        text = report.render(evaluated, usage=load_usage(db_session))
        assert "How it's done in real use" in text
        assert "Treat these as rough" in text
        assert "SECRET" not in text

    def test_nothing_decided(self, db_session):
        assert "haven't accepted or rejected any" in report.render_usage(load_usage(db_session))

    def test_enough_decisions_are_not_called_rough(self):
        assert "rough" not in report.render_usage(Usage(decided=100, right=90))


def test_the_app_starts_without_loading_scikit_learn():
    code = "import sys, app.main; sys.exit('sklearn' in sys.modules)"
    assert subprocess.run([sys.executable, "-c", code], capture_output=True).returncode == 0
