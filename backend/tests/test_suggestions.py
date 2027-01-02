"""Suggested categories: making them, accepting, rejecting, undoing. All data here is made up."""
import datetime
import logging

import pytest

from app.models.category import Category
from app.models.category_suggestion import CategorySuggestion
from app.models.expense import Expense
from app.services.suggestion import SuggestionService

API = "/api/v1/suggestions"
EXPENSES = "/api/v1/expenses"


@pytest.fixture
def ledger(db_session, test_bank_account):
    """200 filed transactions from four merchants, plus a way to add more."""
    food, travel = Category(name="Food"), Category(name="Travel")
    db_session.add_all([food, travel])
    db_session.flush()

    def add(description, category_id=None, day=0, **more):
        e = Expense(account_id=test_bank_account["id"], date=datetime.date(2025, 1, 1) + datetime.timedelta(days=day),
                    amount=10, description=description, category_id=category_id,
                    transaction_hash=f"{description}-{day}-{db_session.query(Expense).count()}", **more)
        db_session.add(e)
        db_session.commit()
        return e.id

    names = [("TESCO STORES", food.id), ("TFL TRAVEL", travel.id), ("ALDI SHOP", food.id), ("TRAINLINE", travel.id)]
    db_session.add_all([
        Expense(account_id=test_bank_account["id"], date=datetime.date(2025, 1, 1) + datetime.timedelta(days=i),
                amount=10, description=f"{names[i % 4][0]} {i}", category_id=names[i % 4][1], transaction_hash=f"h{i}")
        for i in range(200)
    ])
    db_session.commit()
    add.food, add.travel = food.id, travel.id
    return add


def suggestion(client, expense_id):
    return client.get(f"{EXPENSES}/{expense_id}").json()["suggestion"]


def filed(db, expense_id):
    db.expire_all()
    e = db.get(Expense, expense_id)
    return e.category_id, e.category_source


def pick(expense_id, category_id):
    return {"items": [{"expense_id": expense_id, "category_id": category_id}]}


def test_suggests_without_filing_anything(client, db_session, ledger):
    shop, train = ledger("TESCO STORES 999", day=300), ledger("TRAINLINE 12", day=301)
    before = client.get(f"{API}/").json()
    assert before == {"pending": 0, "confident": 0, "uncategorised": 2, "confident_from": 0.8}

    after = client.post(f"{API}/refresh").json()
    assert (after["pending"], after["confident"]) == (2, 2)
    assert suggestion(client, shop)["category_id"] == ledger.food
    assert 0.8 <= suggestion(client, train)["confidence"] < 1
    assert filed(db_session, shop) == (None, None)

    client.post(f"{API}/refresh")  # asking again replaces them
    assert db_session.query(CategorySuggestion).count() == 2


def test_only_unsure_guesses_are_left_out(client, ledger, monkeypatch):
    ledger("TESCO STORES 999", day=300)
    monkeypatch.setattr("app.services.suggestion.SHOWN_FROM", 1.0)
    assert client.post(f"{API}/refresh").json()["pending"] == 0


def test_accept_then_undo(client, db_session, ledger):
    eid = ledger("TESCO STORES 999", day=300)
    client.post(f"{API}/refresh")
    assert client.post(f"{API}/accept", json=pick(eid, ledger.food)).json() == {"updated": 1}
    assert filed(db_session, eid) == (ledger.food, "suggestion")
    assert suggestion(client, eid) is None
    assert client.post(f"{API}/accept", json=pick(eid, ledger.food)).json() == {"updated": 0}

    assert client.post(f"{API}/restore", json=pick(eid, ledger.food)).json() == {"updated": 1}
    assert filed(db_session, eid) == (None, None)
    assert suggestion(client, eid)["category_id"] == ledger.food


def test_undo_leaves_a_later_choice_alone(client, db_session, ledger):
    eid = ledger("TESCO STORES 999", day=300)
    client.post(f"{API}/refresh")
    client.post(f"{API}/accept", json=pick(eid, ledger.food))
    client.post(f"{EXPENSES}/bulk-classify", json={"expense_ids": [eid], "category_id": ledger.travel})
    assert client.post(f"{API}/restore", json=pick(eid, ledger.food)).json() == {"updated": 0}
    assert filed(db_session, eid) == (ledger.travel, "manual")


def test_accepts_only_what_was_shown(client, db_session, ledger):
    eid = ledger("TESCO STORES 999", day=300)
    client.post(f"{API}/refresh")
    assert client.post(f"{API}/accept", json=pick(eid, ledger.travel)).json() == {"updated": 0}
    assert filed(db_session, eid) == (None, None)


def test_a_rejected_category_is_not_suggested_again(client, ledger):
    eid = ledger("TESCO STORES 999", day=300)
    client.post(f"{API}/refresh")
    assert client.post(f"{API}/reject", json={"expense_ids": [eid]}).json() == {"updated": 1}
    assert suggestion(client, eid) is None
    assert client.post(f"{API}/refresh").json()["pending"] == 0
    client.post(f"{API}/restore", json=pick(eid, ledger.food))
    assert suggestion(client, eid)["category_id"] == ledger.food


def test_choosing_another_way_answers_the_suggestion(client, db_session, ledger):
    same, other = ledger("TESCO STORES 998", day=300), ledger("TESCO STORES 999", day=301)
    client.post(f"{API}/refresh")
    for eid, category in ((same, ledger.food), (other, ledger.travel)):
        client.post(f"{EXPENSES}/bulk-classify", json={"expense_ids": [eid], "category_id": category})
        assert suggestion(client, eid) is None
    assert client.get(f"{API}/").json()["pending"] == 0
    client.post(f"{API}/refresh")
    assert {s.expense_id: s.status for s in db_session.query(CategorySuggestion)} == {
        same: "accepted", other: "rejected"}


def test_filter_lists_only_those_with_a_suggestion(client, ledger):
    eid = ledger("TESCO STORES 999", day=300)
    client.post(f"{API}/refresh")
    ledger("TESCO STORES 1000", day=302)  # uncategorised, but added since
    page = client.get(f"{EXPENSES}/", params={"suggested": True}).json()
    assert [e["id"] for e in page["items"]] == [eid]
    assert (page["total_count"], page["total_expenses"]) == (1, 10)
    assert page["items"][0]["suggestion"]["category_id"] == ledger.food


@pytest.mark.parametrize("how", ["one", "bulk", "category"])
def test_deleting_clears_suggestions(client, db_session, ledger, how):
    eid = ledger("TESCO STORES 999", day=300)
    client.post(f"{API}/refresh")
    if how == "one":
        client.delete(f"{EXPENSES}/{eid}")
    elif how == "bulk":
        client.post(f"{EXPENSES}/bulk-delete", json={"expense_ids": [eid]})
    else:
        client.delete(f"/api/v1/categories/{ledger.food}")
    assert db_session.query(CategorySuggestion).count() == 0


def test_too_little_to_learn_from(client, db_session, test_bank_account):
    db_session.add(Expense(account_id=test_bank_account["id"], date=datetime.date(2025, 1, 1), amount=1,
                           description="X", transaction_hash="x"))
    db_session.commit()
    r = client.post(f"{API}/refresh")
    assert r.status_code == 400
    assert "Can't suggest categories yet" in r.json()["detail"]


class TestImport:
    CSV = b"Date,Description,Amount\n2025-12-01,TESCO STORES 77,-5\n2025-12-02,ALDI SHOP 9,-6\n"

    def upload(self, client, account):
        r = client.post(f"/api/v1/upload/statement?account_id={account['id']}",
                        files=[("files", ("s.csv", self.CSV, "text/csv"))])
        assert r.status_code == 201
        return r.json()["summary"]

    def test_suggests_for_what_was_imported(self, client, ledger, test_bank_account):
        ledger("TFL TRAVEL 5", day=300)  # suggested too, but not part of this import
        assert self.upload(client, test_bank_account)["suggested"] == 2
        assert client.get(f"{API}/").json()["pending"] == 3

    def test_import_works_without_enough_to_learn_from(self, client, test_bank_account):
        summary = self.upload(client, test_bank_account)
        assert (summary["added"], summary["suggested"]) == (2, 0)

    def test_a_failure_does_not_break_the_import_or_log_its_text(self, client, ledger, test_bank_account,
                                                                 monkeypatch, caplog):
        def fail(*args):
            raise ValueError("TESCO STORES 77")
        monkeypatch.setattr(SuggestionService, "refresh", staticmethod(fail))
        with caplog.at_level(logging.DEBUG):
            summary = self.upload(client, test_bank_account)
        assert (summary["added"], summary["suggested"]) == (2, 0)
        assert "ValueError" in caplog.text
        assert "TESCO" not in caplog.text
