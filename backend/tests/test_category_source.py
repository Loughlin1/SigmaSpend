"""Every way of setting a category records whether a rule or the user chose it."""
import datetime

import pytest

from app.models.category import Category
from app.models.category_rules import CategoryRule
from app.models.expense import Expense

EXPENSES = "/api/v1/expenses"


@pytest.fixture
def cats(db_session):
    food, travel = Category(name="Food"), Category(name="Travel")
    db_session.add_all([food, travel])
    db_session.commit()
    return food.id, travel.id


@pytest.fixture
def add(db_session, test_bank_account):
    def _add(description="TESCO", category_id=None, source=None):
        e = Expense(account_id=test_bank_account["id"], date=datetime.date(2026, 1, 5), amount=10,
                    description=description, category_id=category_id, category_source=source,
                    transaction_hash=f"h{db_session.query(Expense).count()}")
        db_session.add(e)
        db_session.commit()
        return e.id
    return _add


def saved(db, expense_id):
    db.expire_all()
    e = db.get(Expense, expense_id)
    return e.category_id, e.category_source


def payload(account, **changes):
    return {"account_id": account["id"], "date": "2026-01-05", "amount": 10, "description": "TESCO", **changes}


def test_import_records_the_rule(client, db_session, test_bank_account, cats):
    db_session.add(CategoryRule(keyword="tesco", match_field="description", category_id=cats[0]))
    db_session.commit()
    csv = b"Date,Description,Amount\n2026-01-05,TESCO 12,-5\n2026-01-06,MYSTERY,-5\n"
    r = client.post(f"/api/v1/upload/statement?account_id={test_bank_account['id']}",
                    files=[("files", ("s.csv", csv, "text/csv"))])
    assert r.status_code < 300
    found = {e.description: (e.category_id, e.category_source) for e in db_session.query(Expense)}
    assert found == {"TESCO 12": (cats[0], "rule"), "MYSTERY": (None, None)}


def test_new_transaction(client, db_session, test_bank_account, cats):
    made = client.post(f"{EXPENSES}/", json=payload(test_bank_account, category_id=cats[0])).json()
    assert saved(db_session, made["id"]) == (cats[0], "manual")
    blank = client.post(f"{EXPENSES}/", json=payload(test_bank_account, description="X")).json()
    assert saved(db_session, blank["id"]) == (None, None)


def test_editing_only_counts_when_the_category_changes(client, db_session, test_bank_account, cats, add):
    eid = add(category_id=cats[0], source="rule")

    def put(**changes):
        assert client.put(f"{EXPENSES}/{eid}", json=payload(test_bank_account, **changes)).status_code == 200
        return saved(db_session, eid)

    assert put(category_id=cats[0], notes="weekly shop") == (cats[0], "rule")
    assert put(category_id=cats[1]) == (cats[1], "manual")
    assert put(category_id=None) == (None, None)


def test_bulk_classify(client, db_session, cats, add):
    eid = add(category_id=cats[0], source="rule")
    client.post(f"{EXPENSES}/bulk-classify", json={"expense_ids": [eid], "category_id": cats[1]})
    assert saved(db_session, eid) == (cats[1], "manual")
    client.post(f"{EXPENSES}/bulk-classify", json={"expense_ids": [eid], "category_id": None})
    assert saved(db_session, eid) == (None, None)


def test_rerunning_and_creating_rules(client, db_session, cats, add):
    first = add()
    client.post("/api/v1/rules/", json={"keyword": "tesco", "match_field": "description",
                                        "category_id": cats[0], "apply_to_uncategorised": True})
    assert saved(db_session, first) == (cats[0], "rule")
    second = add("TESCO EXPRESS")
    client.post(f"{EXPENSES}/bulk-reclassify", json={"expense_ids": [second]})
    assert saved(db_session, second) == (cats[0], "rule")


def test_deleting_a_category_clears_the_source(client, db_session, cats, add):
    gone, kept = add(category_id=cats[0], source="manual"), add(category_id=cats[1], source="rule")
    assert client.delete(f"/api/v1/categories/{cats[0]}").status_code == 204
    assert saved(db_session, gone) == (None, None)
    assert saved(db_session, kept) == (cats[1], "rule")
