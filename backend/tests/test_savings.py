"""Money in and out of savings: which way it moved, and transfers counted once."""
from datetime import date

import pytest

from app.models.bank_account import BankAccount
from app.models.category import Category
from app.models.expense import Expense

API = "/api/v1"


@pytest.fixture
def setup(db_session):
    def account(name, is_savings=False):
        a = BankAccount(account_name=name, bank_name="Test Bank", mappings={}, is_savings=is_savings)
        db_session.add(a)
        db_session.flush()
        return a

    parent = Category(name="Savings")
    db_session.add(parent)
    db_session.flush()
    fund = Category(name="Emergency Fund", bucket="20_savings", parent_id=parent.id)
    house = Category(name="House Deposit", bucket="20_savings", parent_id=parent.id)
    food = Category(name="Food", bucket="50_needs")
    db_session.add_all([fund, house, food])
    db_session.flush()
    return {"current": account("Current"), "pot": account("Pot", True), "isa": account("Cash ISA", True),
            "unmarked": account("Unmarked"), "fund": fund, "house": house, "food": food}


@pytest.fixture
def tx(db_session, setup):
    n = iter(range(1000))

    def add(day, amount, account, money_in=False, category="fund", description=None, month=9):
        i = next(n)
        db_session.add(Expense(
            date=date(2026, month, day), amount=amount, is_income=money_in, description=description or f"tx {i}",
            category_id=setup[category].id, account_id=setup[account].id, transaction_hash=f"s-{i}"))
        db_session.flush()
    return add


@pytest.fixture
def saved(client):
    """September's total_saved, from the summary and from Investments: they must agree."""
    def get(**params):
        rows = client.get(f"{API}/expenses/analytics/summary", params=params).json()
        by_row = {(r["period"], r["type"], r["category_name"]): r["total_saved"] for r in rows}
        if not params:
            page = client.get(f"{API}/investments/transactions").json()
            total = sum(v for (_, kind, _), v in by_row.items() if kind == "total")
            assert total == pytest.approx(page["deposits"] - page["withdrawals"])
        return by_row.get(("2026-09", "total", None))
    return get


def test_deposit_seen_from_both_ends_counts_once(tx, saved):
    tx(1, 500, "current")
    tx(2, 500, "pot", money_in=True)
    assert saved() == 500


def test_withdrawal_seen_from_both_ends_counts_against_savings(client, tx, saved):
    tx(1, 200, "pot", description="To current")
    tx(2, 200, "current", money_in=True, description="From pot")
    assert saved() == -200
    page = client.get(f"{API}/investments/transactions").json()
    assert (page["deposits"], page["withdrawals"], page["count"], page["transfers"]) == (0, 200, 1, 1)
    row = page["transactions"][0]
    assert (row["account_name"], row["is_income"], row["transfer_to"], row["transfer_from"]) == ("Current", True, None, "Pot")


@pytest.mark.parametrize("account, money_in, expected", [
    ("current", False, 300), ("current", True, -300), ("pot", True, 300), ("pot", False, -300),
])
def test_one_end_imported(tx, saved, account, money_in, expected):
    tx(1, 300, account, money_in=money_in)
    assert saved() == expected


def test_moving_between_savings_accounts_cancels_out(tx, saved):
    tx(1, 400, "pot")
    tx(1, 400, "isa", money_in=True)
    assert saved() == 0


def test_moving_between_savings_accounts_links_each_end_to_its_own_account(client, tx):
    for name, word in [("Pot", "easy pot"), ("ISA", "cash isa")]:
        client.post(f"{API}/investments/accounts/", json={"name": name, "kind": "savings", "match_terms": [word]})
    tx(1, 400, "pot", description="To cash ISA")
    tx(1, 400, "isa", money_in=True, description="From easy pot")
    rows = client.get(f"{API}/investments/transactions").json()["transactions"]
    assert {(r["linked_account_name"], r["is_income"]) for r in rows} == {("Pot", True), ("ISA", False)}


def test_ends_filed_in_different_savings_categories_count_once(tx, saved):
    tx(1, 500, "current", category="fund")
    tx(1, 500, "pot", money_in=True, category="house")
    assert saved() == 500


def test_transfer_to_an_unmarked_account_is_still_money_put_in(tx, saved):
    tx(1, 500, "current")
    tx(1, 500, "unmarked", money_in=True)
    assert saved() == 500


def test_summary_rows_periods_and_filters(client, setup, tx, saved):
    tx(30, 100, "current", month=8)
    tx(2, 100, "pot", money_in=True)      # August's transfer arriving: counts in August only
    tx(10, 250, "current")
    tx(12, 40, "current", category="food")
    rows = client.get(f"{API}/expenses/analytics/summary").json()
    got = {(r["period"], r["type"], r["category_name"]): r["total_saved"] for r in rows if r["total_saved"]}
    assert got == {
        ("2026-08", "total", None): 100, ("2026-08", "category", "Savings"): 100, ("2026-08", "subcategory", "Emergency Fund"): 100,
        ("2026-09", "total", None): 250, ("2026-09", "category", "Savings"): 250, ("2026-09", "subcategory", "Emergency Fund"): 250,
    }
    assert saved(start_date="2026-09-01", end_date="2026-09-30") == 250
    assert saved(account_id=setup["pot"].id) == 0


def test_account_setting_is_saved_and_off_by_default(client):
    body = {"account_name": "New", "bank_name": "Test Bank", "mappings": {}, "invert_amounts": False}
    created = client.post(f"{API}/accounts/", json=body).json()
    assert created["is_savings"] is False
    updated = client.put(f"{API}/accounts/{created['id']}", json={"is_savings": True}).json()
    assert updated["is_savings"] is True
