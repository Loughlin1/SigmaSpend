# app/services/ml/report.py
"""Prints how well the category classifier does on your own transactions.

    make ml-report                  (or: python -m app.services.ml.report [--by-category])

Only reads the database. Prints counts and percentages, never a description, amount or date.
Category names are shown only with --by-category.
"""
import argparse
import sys
from typing import Dict, Optional

from sqlalchemy.exc import OperationalError

import app.models.bank_account  # noqa: F401  (registers the tables transactions link to)
import app.models.holiday  # noqa: F401
from app.database.session import SessionLocal
from app.models.category import Category
from app.services.ml.classifier import NotEnoughDataError
from app.services.ml.dataset import load_examples
from app.services.ml.evaluation import Evaluation, Score, evaluate
from app.services.ml.usage import Usage, load_usage
from app.services.suggestion import CONFIDENT_FROM

ENOUGH_TO_JUDGE = 100


def _pct(value: Optional[float]) -> str:
    return "–" if value is None else f"{value:.0%}"


def verdict(result: Evaluation) -> str:
    score = result.rules_miss
    if score.count < ENOUGH_TO_JUDGE:
        return (f"Too soon to say: your rules missed only {score.count} of the test transactions, "
                f"and it takes about {ENOUGH_TO_JUDGE} to judge.")
    gain = score.model - score.baseline
    if gain >= 0.03:
        return f"Worth using: right {gain * 100:.0f} points more often than reusing the last category."
    if gain > -0.03:
        return "About the same as reusing each merchant's last category, which is simpler."
    return "Not worth using yet: reusing each merchant's last category does better."


def render_usage(usage: Usage) -> str:
    out = ["How it's done in real use"]
    if not usage.decided:
        return "\n".join(out + [f"  You haven't accepted or rejected any suggestions yet ({usage.waiting} waiting)."])

    def line(label: str, count: int, said: str, right: Optional[float]) -> str:
        return f"  {label:<32}{count:>7}{said:>9}{_pct(right):>9}"

    out += [
        "  Right means the transaction has the suggested category today.",
        f"  {'confidence':<32}{'decided':>7}{'said':>9}{'right':>9}",
        *(line(f"{_pct(b.low)} to {_pct(b.high)}", b.count, _pct(b.said), b.right) for b in usage.bands),
        line("All", usage.decided, "", usage.share_right),
        line(f"{_pct(CONFIDENT_FROM)} or more (Accept all)", usage.confident, "", usage.confident_share_right),
        f"  Accepted but changed later: {usage.changed_later}. Still waiting, so not counted: {usage.waiting}.",
    ]
    if usage.decided < ENOUGH_TO_JUDGE:
        out.append(f"  Treat these as rough: it takes about {ENOUGH_TO_JUDGE} decisions to judge.")
    return "\n".join(out)


def render(result: Evaluation, category_names: Optional[Dict[int, str]] = None,
           usage: Optional[Usage] = None) -> str:
    def line(label: str, score: Score) -> str:
        return f"  {label:<32}{score.count:>7}{_pct(score.model):>9}{_pct(score.baseline):>15}"

    sources = result.sources
    judged = "transactions your rules miss" if result.rules_miss.count else "all test transactions"
    out = [
        "Category classifier report",
        "",
        f"  Learnt from the oldest {result.trained_on}, tested on the newest {result.tested_on}, "
        f"in {result.categories} categories.",
        f"  Categorised by rules: {sources.get('rule', 0)}. By you: {sources.get('manual', 0)}. "
        f"Suggestions you accepted: {sources.get('suggestion', 0)}. "
        "(Worked out from your current rules where it wasn't recorded.)",
        "",
        "How often it's right",
        f"  {'':<32}{'tested':>7}{'model':>9}{'last category':>15}",
        line("Everything", result.everything),
        line("Your rules miss", result.rules_miss),
        line("Merchants it hasn't seen", result.new_merchants),
        "",
        f"If it only suggests when it's confident ({judged})",
        f"  {'confidence at least':<32}{'suggests for':>14}{'right':>9}",
        *(f"  {_pct(t.minimum):<32}{_pct(t.suggested):>14}{_pct(t.right):>9}" for t in result.thresholds),
        "",
        "Is its confidence honest? The last two columns should be close",
        f"  {'confidence':<32}{'tested':>7}{'said':>9}{'right':>9}",
        *(f"  {_pct(b.low) + ' to ' + _pct(b.high):<32}{b.count:>7}{_pct(b.said):>9}{_pct(b.right):>9}"
          for b in result.bands),
    ]
    if not result.is_calibrated:
        out += ["", "  There wasn't enough data to check its confidence, so treat those figures as rough."]
    if usage is not None:
        out += ["", render_usage(usage)]
    if category_names is not None:
        out += ["", f"By category ({judged})", f"  {'':<32}{'tested':>7}{'model':>9}{'last category':>15}"]
        out += [line(category_names.get(i, "?")[:31], s)
                for i, s in sorted(result.by_category.items(), key=lambda item: -item[1].count)]
    return "\n".join(out + ["", verdict(result)])


def main() -> int:
    parser = argparse.ArgumentParser(description="How well the category classifier does on your transactions.")
    parser.add_argument("--by-category", action="store_true", help="also show each category, by name")
    args = parser.parse_args()

    db = SessionLocal()
    try:
        result = evaluate(load_examples(db))
        names = dict(db.query(Category.id, Category.name).all()) if args.by_category else None
        print(render(result, names, load_usage(db)))
        return 0
    except NotEnoughDataError as e:
        print(f"Can't test the classifier yet. {e}")
        return 1
    except OperationalError:
        # The error itself quotes the query, so it isn't shown.
        print("Couldn't read the transactions. Check the database exists and its migrations are up to date.")
        return 1
    finally:
        db.close()


if __name__ == "__main__":
    sys.exit(main())
