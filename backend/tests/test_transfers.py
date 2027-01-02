"""Transfers between your own accounts: matching the two sides and leaving them out of totals."""
import datetime
from types import SimpleNamespace

import pytest

from app.models.bank_account import BankAccount
from app.models.category import Category
from app.models.expense import Expense
from app.services.transfer import find_pairs

API = "/api/v1"


def row(id_, day, amount=800, money_in=False, account=1):
    return SimpleNamespace(id=id_, date=datetime.date(2026, 1, 1) + datetime.timedelta(days=day),
                           amount=amount, is_income=money_in, account_id=account)


@pytest.mark.parametrize("rows, pairs", [
    ([row(1, 0), row(2, 1, money_in=True, account=2)], {1: 2, 2: 1}),
    ([row(1, 1), row(2, 0, money_in=True, account=2)], {1: 2, 2: 1}),  # arrived first
    ([row(1, 0), row(2, 6, money_in=True, account=2)], {}),  # too far apart
    ([row(1, 0), row(2, 1, money_in=True)], {}),  # same account
    ([row(1, 0), row(2, 1, amount=800.01, money_in=True, account=2)], {}),
    ([row(1, 0), row(2, 1, account=2)], {}),  # both going out
    # The nearest is taken, and each side only once
    ([row(1, 0), row(2, 2), row(3, 2, money_in=True, account=2)], {2: 3, 3: 2}),
    ([row(1, 0), row(2, 2), row(3, 2, money_in=True, account=2), row(4, 4, money_in=True, account=2)],
     {2: 3, 3: 2, 1: 4, 4: 1}),
])
def test_find_pairs(rows, pairs):
    assert find_pairs(rows) == pairs


@pytest.fixture
def ledger(db_session):
    """Adds transactions to a current account or a credit card."""
    accounts = {n: BankAccount(account_name=n, bank_name="Test", mappings={}) for n in ("current", "card")}
    categories = {n: Category(name=n) for n in ("Transfers", "Groceries")}
    categories["Pots"] = Category(name="Pots", bucket="20_savings")
    db_session.add_all([*accounts.values(), *categories.values()])
    db_session.flush()

    def add(description, amount, date, account="current", money_in=False, category="Transfers", **more):
        e = Expense(account_id=accounts[account].id, date=datetime.date.fromisoformat(date), amount=amount,
                    is_income=money_in, description=description,
                    category_id=categories[category].id if category else None,
                    transaction_hash=f"t{db_session.query(Expense).count()}", **more)
        db_session.add(e)
        db_session.commit()
        return e.id
    add.categories = categories
    return add


@pytest.fixture
def card_payment(ledger):
    """Leaves on the last day of January and arrives on the first of February."""
    return (ledger("CARD PAYMENT", 800, "2026-01-31"),
            ledger("PAYMENT RECEIVED", 800, "2026-02-01", "card", money_in=True))


def months(client, **params):
    rows = client.get(f"{API}/expenses/analytics/summary", params=params).json()
    return {r["period"]: (r["total_expenses"], r["total_income"]) for r in rows if r["type"] == "total"}


def listed(client, **params):
    return client.get(f"{API}/expenses/", params=params).json()


class TestTotals:
    def test_a_pair_across_a_month_end_counts_in_neither(self, client, ledger, card_payment):
        ledger("TESCO", 50, "2026-01-20", category="Groceries")
        ledger("ALDI", 30, "2026-02-20", "card", category="Groceries")
        assert months(client) == {"2026-01": (50, 0), "2026-02": (30, 0)}

    def test_ledger_leaves_it_out_and_says_so(self, client, ledger, card_payment):
        ledger("TESCO", 50, "2026-01-20", category="Groceries")
        page = listed(client)
        assert (page["total_count"], page["total_expenses"], page["total_income"]) == (3, 50, 0)
        assert (page["transfers_left_out"], page["transfers_amount"]) == (1, 800)
        january = listed(client, end_date="2026-01-31")  # only one side is in range
        assert (january["total_expenses"], january["transfers_left_out"]) == (50, 1)

    def test_one_side_alone_still_counts(self, client, ledger):
        ledger("CARD PAYMENT", 800, "2026-01-31")
        assert months(client) == {"2026-01": (800, 0)}
        assert listed(client)["transfers_left_out"] == 0

    def test_other_categories_are_never_paired(self, client, ledger):
        ledger("SHOP", 20, "2026-01-10", category="Groceries")
        ledger("REFUND", 20, "2026-01-11", "card", money_in=True, category="Groceries")
        assert months(client) == {"2026-01": (20, 20)}

    def test_subcategories_count_as_transfers(self, client, db_session, ledger):
        cards = Category(name="Card payments", parent_id=ledger.categories["Transfers"].id)
        db_session.add(cards)
        db_session.flush()
        ledger.categories["Card payments"] = cards
        ledger("CARD PAYMENT", 800, "2026-01-31", category="Card payments")
        ledger("PAYMENT RECEIVED", 800, "2026-02-01", "card", money_in=True)
        assert months(client) == {}

    def test_trips(self, client, db_session, ledger, card_payment):
        trip = client.post(f"{API}/holidays/", json={"name": "Paris"}).json()
        db_session.get(Expense, card_payment[0]).holiday_id = trip["id"]
        db_session.commit()
        assert client.get(f"{API}/holidays/").json()[0]["total_spend"] == 0


class TestUnmatched:
    def test_finds_a_likely_other_side_and_filing_it_matches_them(self, client, ledger):
        out = ledger("CARD PAYMENT", 800, "2026-01-31")
        arrived = ledger("THANK YOU", 800, "2026-02-01", "card", money_in=True, category=None)
        ledger("CARD PAYMENT", 75, "2026-03-31")
        assert client.get(f"{API}/transfers/").json() == {"unmatched": 2, "likely": 1}
        assert listed(client, unmatched_transfers=True)["total_count"] == 2

        transfers = ledger.categories["Transfers"].id
        found = client.get(f"{API}/transfers/{out}").json()
        assert found["status"] == "unmatched"
        [option] = found["options"]
        assert (option["id"], option["file_id"], option["category_id"]) == (arrived, arrived, transfers)
        assert (option["account_name"], option["date"]) == ("card", "01/02/2026")

        # The same from the other end
        other_end = client.get(f"{API}/transfers/{arrived}").json()
        assert other_end["status"] is None
        assert [(o["id"], o["file_id"]) for o in other_end["options"]] == [(out, arrived)]

        client.post(f"{API}/expenses/bulk-classify", json={"expense_ids": [arrived], "category_id": transfers})
        assert client.get(f"{API}/transfers/").json() == {"unmatched": 1, "likely": 0}
        assert client.get(f"{API}/transfers/{arrived}").json()["other"]["id"] == out

    def test_savings_are_left_to_their_own_matching(self, client, ledger):
        out = ledger("TO POT", 100, "2026-01-10")
        ledger("FROM CURRENT", 100, "2026-01-10", "card", money_in=True, category="Pots")
        assert client.get(f"{API}/transfers/{out}").json()["options"] == []

    def test_linked_by_hand(self, client, ledger):
        """A payback link already nets them off, so they aren't matched or unmatched."""
        out = ledger("CARD PAYMENT", 800, "2026-01-31")
        arrived = ledger("THANK YOU", 800, "2026-02-01", "card", money_in=True, category=None)
        e = client.get(f"{API}/expenses/{arrived}").json()
        client.put(f"{API}/expenses/{arrived}", json={
            "account_id": e["account_id"], "date": "2026-02-01", "amount": 800, "is_income": True,
            "description": "THANK YOU", "splits": [{"amount": 800, "repays_id": out}]}).raise_for_status()
        assert client.get(f"{API}/transfers/").json() == {"unmatched": 0, "likely": 0}
        assert client.get(f"{API}/transfers/{out}").json()["status"] is None
        assert months(client) == {"2026-01": (800, 800)}  # the category nets to nothing

    def test_no_transfers_category(self, client):
        assert client.get(f"{API}/transfers/").json() == {"unmatched": 0, "likely": 0}
        assert listed(client, unmatched_transfers=True)["total_count"] == 0

    def test_missing_transaction(self, client):
        assert client.get(f"{API}/transfers/999").status_code == 404
