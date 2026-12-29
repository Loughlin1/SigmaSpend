"""Transactions worth checking: duplicates, unusual amounts, likely misfiling. All data is made up."""
import datetime
import logging
from types import SimpleNamespace

import pytest

from app.models.category import Category
from app.models.expense import Expense
from app.models.expense_split import ExpenseSplit
from app.models.transaction_flag import TransactionFlag
from app.services.anomalies import find_duplicates, find_unusual_amounts, same_merchant
from app.services.check import CheckService

API = "/api/v1/checks"
EXPENSES = "/api/v1/expenses"
START = datetime.date(2025, 1, 1)


@pytest.mark.parametrize("a, b, same", [
    ("TESCO STORES 1234", "Tesco Stores 99", True),
    ("CARD PAYMENT TO TESCO STORES", "TESCO STORES 3456 GB", True),
    ("NETFLIX.COM", "NETFLIXCOM 02", True),
    ("TESCO STORES", "ALDI STORES", False),
    ("DIRECT DEBIT SKY", "DIRECT DEBIT EDF", False),
    ("BP", "BP CONNECT", False),  # too short to be sure
])
def test_same_merchant(a, b, same):
    assert same_merchant(a, b) is same
    assert same_merchant(b, a) is same


def rows(*specs):
    """(description, day, amount, more?) in the order they were added."""
    out = []
    for i, (description, day, amount, *more) in enumerate(specs, start=1):
        e = dict(id=i, description=description, date=START + datetime.timedelta(days=day), amount=amount,
                 account_id=1, is_income=False, import_batch=None, category_id=1)
        out.append(SimpleNamespace(**{**e, **(more[0] if more else {})}))
    return out


def duplicates(expenses, targets=None):
    found = find_duplicates(expenses, targets or {e.id for e in expenses})
    return {(d.expense_id, d.other_id) for d in found}


class TestDuplicates:
    def test_same_payment_worded_differently(self):
        assert duplicates(rows(("CARD PAYMENT TO TESCO STORES", 0, 42.5), ("TESCO STORES 3456", 2, 42.5))) == {(2, 1)}

    @pytest.mark.parametrize("second", [
        ("TESCO STORES 3456", 4, 42.5),                     # too far apart
        ("TESCO STORES 3456", 0, 42.51),                    # another amount
        ("ALDI", 0, 42.5),                                  # another merchant
        ("TESCO STORES 3456", 0, 42.5, {"account_id": 2}),  # another account
        ("TESCO STORES 3456", 0, 42.5, {"is_income": True}),  # a refund
    ])
    def test_not_duplicates(self, second):
        assert duplicates(rows(("CARD PAYMENT TO TESCO STORES", 0, 42.5), second)) == set()

    def test_charged_twice_in_one_export_only_counts_close_together(self):
        batch = {"import_batch": "a"}
        assert duplicates(rows(("HOTEL", 0, 90, batch), ("HOTEL", 1, 90, batch))) == {(2, 1)}
        assert duplicates(rows(("HOTEL", 0, 90, batch), ("HOTEL", 3, 90, batch))) == set()

    def test_regular_repeats_and_small_amounts_are_left_out(self):
        assert duplicates(rows(*[("PARKING", day, 6) for day in range(10)])) == set()
        assert duplicates(rows(("COFFEE", 0, 3), ("COFFEE", 0, 3))) == set()

    def test_a_whole_history_imported_again(self):
        months = [("NETFLIX", 30 * m, 9.99, {"import_batch": "a"}) for m in range(6)]
        again = [("CARD PAYMENT NETFLIX", 30 * m + 1, 9.99, {"import_batch": "b"}) for m in range(6)]
        assert duplicates(rows(*months, *again)) == {(7 + m, 1 + m) for m in range(6)}

    def test_each_is_matched_once_and_only_targets_are_raised(self):
        expenses = rows(("HOTEL", 0, 90, {"import_batch": "a"}), ("HOTEL", 9, 90, {"import_batch": "a"}),
                        ("HOTEL LTD", 0, 90, {"import_batch": "b"}), ("HOTEL LTD", 9, 90, {"import_batch": "b"}))
        assert duplicates(expenses) == {(3, 1), (4, 2)}
        assert duplicates(expenses, {4}) == {(4, 2)}


class TestUnusualAmounts:
    def find(self, expenses, skip=frozenset()):
        return [(a.expense_id, a.typical_amount, a.typical_for)
                for a in find_unusual_amounts(expenses, {e.id for e in expenses}, set(skip))]

    def test_far_above_usual_for_the_merchant(self):
        expenses = rows(*[("CAFE", d, 11 + d % 3) for d in range(9)], ("CAFE", 20, 84))
        assert self.find(expenses) == [(10, 12.0, "merchant")]
        assert self.find(expenses, skip={1}) == []

    def test_small_rises_low_amounts_and_varied_merchants_are_fine(self):
        assert self.find(rows(*[("NETFLIX", d, 9.99) for d in range(9)], ("NETFLIX", 20, 14.99))) == []
        assert self.find(rows(*[("CAFE", d, 40) for d in range(9)], ("CAFE", 20, 1))) == []
        assert self.find(rows(*[("AMAZON", d, 5 * 2 ** (d % 6)) for d in range(12)], ("AMAZON", 20, 200))) == []

    def test_new_merchant_uses_its_category(self):
        names = [f"{a}{b}ING PLACE" for a in "BCDFG" for b in "AEIO"]
        expenses = rows(*[(n, d, 20 + d % 5) for d, n in enumerate(names)], ("SOMEWHERE GRAND", 30, 400))
        assert self.find(expenses) == [(21, 22.0, "category")]


@pytest.fixture
def ledger(db_session, test_bank_account):
    """200 filed transactions from four merchants, plus a way to add more."""
    food, travel = Category(name="Food"), Category(name="Travel")
    db_session.add_all([food, travel])
    db_session.flush()

    def add(description, category_id, day, amount=10, **more):
        e = Expense(account_id=test_bank_account["id"], date=START + datetime.timedelta(days=day), amount=amount,
                    description=description, category_id=category_id,
                    transaction_hash=f"{description}-{day}-{db_session.query(Expense).count()}", **more)
        db_session.add(e)
        db_session.commit()
        return e.id

    names = [("TESCO STORES", food.id), ("TFL TRAVEL", travel.id), ("ALDI SHOP", food.id), ("TRAINLINE", travel.id)]
    db_session.add_all([
        Expense(account_id=test_bank_account["id"], date=START + datetime.timedelta(days=i), amount=10 + i % 3,
                description=f"{names[i % 4][0]} {i}", category_id=names[i % 4][1], transaction_hash=f"h{i}")
        for i in range(200)
    ])
    db_session.commit()
    add.food, add.travel = food.id, travel.id
    return add


def flags(client, expense_id):
    return client.get(f"{EXPENSES}/{expense_id}").json()["flags"]


def run(client):
    r = client.post(f"{API}/run")
    assert r.status_code == 200
    return r.json()


def test_finds_each_kind_and_says_why(client, ledger):
    big = ledger("TESCO STORES 5", ledger.food, 300, amount=150)
    first = ledger("CARD PAYMENT TO TRAINLINE", ledger.travel, 310, amount=28)
    second = ledger("TRAINLINE 77", ledger.travel, 311, amount=28)
    wrong = ledger("ALDI SHOP 9", ledger.travel, 320)
    assert run(client) == {"flagged": 3, "categories_checked": True}

    assert [(f["kind"], f["reason"]) for f in flags(client, big)] == [
        ("amount", "£150.00, when about £11.00 is usual for this one")]
    [duplicate] = flags(client, second)
    assert duplicate["reason"] == "Looks the same as “CARD PAYMENT TO TRAINLINE” on 7 Nov 2025"
    assert duplicate["other_id"] == first and flags(client, first) == []
    [misfiled] = flags(client, wrong)
    assert misfiled["reason"] == "Filed as Travel, but looks like Food"
    assert misfiled["suggested_category_id"] == ledger.food

    page = client.get(f"{EXPENSES}/", params={"flagged": True}).json()
    assert ([e["id"] for e in page["items"]], page["total_count"]) == ([wrong, second, big], 3)
    assert run(client)["flagged"] == 3  # checking again doesn't add more


def test_dismissed_flags_stay_away_until_reopened(client, ledger):
    big = ledger("TESCO STORES 5", ledger.food, 300, amount=150)
    run(client)
    ids = {"flag_ids": [flags(client, big)[0]["id"]]}
    assert client.post(f"{API}/dismiss", json=ids).json() == {"updated": 1}
    assert flags(client, big) == [] and client.get(f"{API}/").json() == {"flagged": 0}
    assert run(client)["flagged"] == 0
    assert client.post(f"{API}/reopen", json=ids).json() == {"updated": 1}
    assert client.get(f"{API}/").json() == {"flagged": 1}


def test_fixing_it_clears_the_flag(client, ledger, test_bank_account):
    wrong = ledger("ALDI SHOP 9", ledger.travel, 320)
    big = ledger("TESCO STORES 5", ledger.food, 300, amount=150)
    run(client)
    client.post(f"{EXPENSES}/bulk-classify", json={"expense_ids": [wrong], "category_id": ledger.food})
    assert flags(client, wrong) == []
    client.put(f"{EXPENSES}/{big}", json={"account_id": test_bank_account["id"], "date": "2025-10-28", "amount": 15,
                                          "description": "TESCO STORES 5", "category_id": ledger.food})
    assert flags(client, big) == [] and client.get(f"{API}/").json() == {"flagged": 0}


def test_leaves_out_split_and_older_transactions(client, db_session, ledger):
    split = ledger("TESCO STORES 5", ledger.food, 300, amount=150)
    db_session.add_all([ExpenseSplit(expense_id=split, amount=75, category_id=c) for c in (ledger.food, ledger.travel)])
    db_session.commit()
    ledger("TESCO STORES 6", ledger.food, 100, amount=150)
    ledger("TESCO STORES 7", ledger.food, 480)  # over a year after the one above
    assert run(client)["flagged"] == 0


@pytest.mark.parametrize("which", ["flagged", "other", "bulk", "category"])
def test_deleting_clears_flags(client, db_session, ledger, which):
    first = ledger("CARD PAYMENT TO TRAINLINE", ledger.travel, 310, amount=28)
    second = ledger("TRAINLINE 77", ledger.travel, 311, amount=28)
    ledger("ALDI SHOP 9", ledger.travel, 320)
    run(client)
    assert db_session.query(TransactionFlag).count() == 2
    if which == "bulk":
        client.post(f"{EXPENSES}/bulk-delete", json={"expense_ids": [second]})
    elif which == "category":
        client.delete(f"/api/v1/categories/{ledger.travel}")
    else:
        client.delete(f"{EXPENSES}/{second if which == 'flagged' else first}")
    db_session.expire_all()
    left = {f.kind: f.category_id for f in db_session.query(TransactionFlag)}
    assert left == ({"duplicate": None} if which == "category" else {"category": ledger.travel})


def test_regular_payments_are_not_hidden_from_their_own_check(client, ledger):
    """Four merchants in strict turn once put all of one in the same group, flagging every one."""
    wrong = ledger("ALDI SHOP 9", ledger.travel, 320)
    assert run(client)["flagged"] == 1
    assert [f["kind"] for f in flags(client, wrong)] == ["category"]


def test_too_little_to_check_categories(client, db_session, test_bank_account):
    assert run(client) == {"flagged": 0, "categories_checked": False}  # nothing at all
    db_session.add_all([Expense(account_id=test_bank_account["id"], date=START, amount=50, description=d,
                                transaction_hash=d) for d in ("HOTEL", "CARD PAYMENT HOTEL")])
    db_session.commit()
    assert run(client) == {"flagged": 1, "categories_checked": False}


class TestImport:
    CSV = b"Date,Description,Amount\n01/12/2025,CARD PAYMENT TO ALDI SHOP,-61\n02/12/2025,TFL TRAVEL 9,-10\n"

    def upload(self, client, account):
        r = client.post(f"/api/v1/upload/statement?account_id={account['id']}",
                        files=[("files", ("s.csv", self.CSV, "text/csv"))])
        assert r.status_code == 201
        return r.json()["summary"]

    def test_checks_only_what_was_imported(self, client, ledger, test_bank_account):
        ledger("TESCO STORES 5", ledger.food, 300, amount=150)
        ledger("ALDI SHOP 4", ledger.food, 333, amount=61)
        assert self.upload(client, test_bank_account)["flagged"] == 1
        assert client.get(f"{API}/").json() == {"flagged": 1}

    def test_a_failure_does_not_break_the_import_or_log_its_text(self, client, ledger, test_bank_account,
                                                                 monkeypatch, caplog):
        def fail(db, batch):
            raise ValueError("ALDI SHOP")
        monkeypatch.setattr(CheckService, "run", staticmethod(fail))
        with caplog.at_level(logging.DEBUG):
            summary = self.upload(client, test_bank_account)
        assert (summary["added"], summary["flagged"]) == (2, 0)
        assert "ValueError" in caplog.text and "ALDI" not in caplog.text
