"""Tests for the Investments page API: investment accounts and their balances, investing/saving categories,
average monthly contributions and money put in vs growth."""
from datetime import date, timedelta

import pytest
from fastapi import status

from app.models.bank_account import BankAccount
from app.models.category import Category
from app.models.expense import Expense
from app.services.investment import InvestmentService

ACCOUNTS = "/api/v1/investments/accounts/"
BALANCES = "/api/v1/investments/balances/"
GROUPS = "/api/v1/investments/groups/"
PREVIEW = "/api/v1/investments/match-preview"
TRANSACTIONS = "/api/v1/investments/transactions"
SUMMARY = "/api/v1/investments/summary"
INCOME = "/api/v1/income/"


@pytest.fixture
def savings_tree(db_session):
    """Savings (bucket 20_savings) › Emergency Fund, Investments; plus Groceries."""
    parent = Category(name="Savings", bucket="20_savings")
    db_session.add(parent)
    db_session.flush()
    emergency = Category(name="Emergency Fund", bucket="20_savings", parent_id=parent.id)
    invest = Category(name="Investments", bucket="20_savings", parent_id=parent.id)
    groceries = Category(name="Groceries", bucket="50_needs")
    db_session.add_all([emergency, invest, groceries])
    db_session.flush()
    return {"parent": parent, "emergency": emergency, "invest": invest, "groceries": groceries}


@pytest.fixture
def other_bank_account(db_session):
    acct = BankAccount(account_name="Savings Account", bank_name="Test Bank", mappings={})
    db_session.add(acct)
    db_session.flush()
    return acct


@pytest.fixture
def add_tx(db_session, test_bank_account):
    counter = {"n": 0}

    def add(d, amount, category, is_income=False, account_id=None, description=None):
        counter["n"] += 1
        db_session.add(Expense(
            date=d, amount=amount, is_income=is_income, description=description or f"tx {counter['n']}",
            category_id=category.id if category else None, account_id=account_id or test_bank_account["id"],
            transaction_hash=f"hash-{counter['n']}",
        ))
        db_session.flush()
    return add


@pytest.fixture
def accounts(client):
    def make(name, kind="investments", provider=None):
        r = client.post(ACCOUNTS, json={"name": name, "kind": kind, "provider": provider})
        assert r.status_code == status.HTTP_201_CREATED, r.text
        return r.json()
    return {"isa": make("ISA", provider="Vanguard"), "pension": make("Pension"), "cash": make("Easy access", "savings")}


def put_balances(client, day, **by_id):
    return client.put(BALANCES + day, json={"balances": [{"account_id": k, "balance": v} for k, v in by_id.items()]})


class TestAccounts:
    def test_create_and_list(self, client):
        r = client.post(ACCOUNTS, json={"name": "  Stocks ISA ", "provider": " Vanguard ", "kind": "investments"})
        assert r.status_code == status.HTTP_201_CREATED
        assert r.json() == {"id": r.json()["id"], "name": "Stocks ISA", "provider": "Vanguard", "kind": "investments", "is_closed": False, "match_terms": [], "group_ids": []}
        client.post(ACCOUNTS, json={"name": "Rainy day", "kind": "savings"})
        assert [a["name"] for a in client.get(ACCOUNTS).json()] == ["Stocks ISA", "Rainy day"]

    def test_name_must_be_unique_ignoring_case(self, client):
        client.post(ACCOUNTS, json={"name": "ISA"})
        assert client.post(ACCOUNTS, json={"name": "isa"}).status_code == status.HTTP_409_CONFLICT

    @pytest.mark.parametrize("payload", [{"name": ""}, {"name": "   "}, {"name": "x", "kind": "crypto"}, {"name": "x" * 81}])
    def test_bad_account_rejected(self, client, payload):
        assert client.post(ACCOUNTS, json=payload).status_code == status.HTTP_422_UNPROCESSABLE_ENTITY

    def test_update_and_close(self, client, accounts):
        isa = accounts["isa"]
        data = client.put(ACCOUNTS + str(isa["id"]), json={"name": "S&S ISA", "provider": None, "is_closed": True}).json()
        assert (data["name"], data["provider"], data["is_closed"], data["kind"]) == ("S&S ISA", None, True, "investments")
        # Closed accounts are listed last.
        assert client.get(ACCOUNTS).json()[-1]["id"] == isa["id"]
        assert client.put(ACCOUNTS + str(isa["id"]), json={"name": "Pension"}).status_code == status.HTTP_409_CONFLICT
        assert client.put(ACCOUNTS + "999", json={"name": "x"}).status_code == status.HTTP_404_NOT_FOUND

    def test_delete_removes_its_balances(self, client, accounts):
        isa, cash = accounts["isa"]["id"], accounts["cash"]["id"]
        put_balances(client, "2026-09-30", **{str(isa): 1000, str(cash): 500})
        assert client.delete(ACCOUNTS + str(isa)).status_code == status.HTTP_204_NO_CONTENT
        assert client.get(SUMMARY).json()["history"][0]["total"] == 500.0
        assert client.delete(ACCOUNTS + str(isa)).status_code == status.HTTP_404_NOT_FOUND


class TestBalances:
    def test_set_several_at_once_and_update(self, client, accounts):
        isa, cash = accounts["isa"]["id"], accounts["cash"]["id"]
        r = put_balances(client, "2026-09-30", **{str(isa): 21000.5, str(cash): 9000})
        assert r.status_code == status.HTTP_200_OK
        assert [(b["account_id"], b["balance"]) for b in r.json()] == [(isa, 21000.5), (cash, 9000.0)]
        r = put_balances(client, "2026-09-30", **{str(cash): 9500})
        assert [(b["account_id"], b["balance"]) for b in r.json()] == [(isa, 21000.5), (cash, 9500.0)]

    def test_null_removes_one_balance(self, client, accounts):
        isa, cash = accounts["isa"]["id"], accounts["cash"]["id"]
        put_balances(client, "2026-09-30", **{str(isa): 100, str(cash): 200})
        r = put_balances(client, "2026-09-30", **{str(isa): None})
        assert [b["account_id"] for b in r.json()] == [cash]

    def test_unknown_or_repeated_account_rejected(self, client, accounts):
        assert put_balances(client, "2026-09-30", **{"999": 1}).status_code == status.HTTP_400_BAD_REQUEST
        isa = accounts["isa"]["id"]
        r = client.put(BALANCES + "2026-09-30", json={"balances": [{"account_id": isa, "balance": 1}, {"account_id": isa, "balance": 2}]})
        assert r.status_code == status.HTTP_400_BAD_REQUEST

    def test_future_date_rejected(self, client, accounts):
        tomorrow = (date.today() + timedelta(days=1)).isoformat()
        assert put_balances(client, tomorrow, **{str(accounts["isa"]["id"]): 1}).status_code == status.HTTP_400_BAD_REQUEST

    @pytest.mark.parametrize("day", ["2026-02-30", "2026-9-30", "soon", "2026-09"])
    def test_bad_date_rejected(self, client, accounts, day):
        assert put_balances(client, day, **{str(accounts["isa"]["id"]): 1}).status_code == status.HTTP_400_BAD_REQUEST

    def test_negative_or_empty_rejected(self, client, accounts):
        assert put_balances(client, "2026-09-30", **{str(accounts["isa"]["id"]): -1}).status_code == status.HTTP_422_UNPROCESSABLE_ENTITY
        assert client.put(BALANCES + "2026-09-30", json={"balances": []}).status_code == status.HTTP_422_UNPROCESSABLE_ENTITY

    def test_delete_a_date(self, client, accounts):
        put_balances(client, "2026-09-30", **{str(accounts["isa"]["id"]): 100, str(accounts["cash"]["id"]): 50})
        assert client.delete(BALANCES + "2026-09-30").status_code == status.HTTP_204_NO_CONTENT
        assert client.get(SUMMARY).json()["history"] == []
        assert client.delete(BALANCES + "2026-09-30").status_code == status.HTTP_404_NOT_FOUND


class TestGroups:
    def test_create_list_and_overlap(self, client, accounts):
        isa, pension, cash = (accounts[k]["id"] for k in ("isa", "pension", "cash"))
        r = client.post(GROUPS, json={"name": " Retirement ", "account_ids": [pension, isa, pension]})
        assert r.status_code == status.HTTP_201_CREATED
        assert r.json()["name"] == "Retirement"
        assert sorted(r.json()["account_ids"]) == sorted([pension, isa])
        client.post(GROUPS, json={"name": "Easy to reach", "account_ids": [isa, cash]})  # ISA in both
        listed = client.get(GROUPS).json()
        assert [g["name"] for g in listed] == ["Easy to reach", "Retirement"]
        assert client.get(SUMMARY).json()["groups"] == listed

    def test_empty_group_allowed(self, client):
        assert client.post(GROUPS, json={"name": "Later"}).json()["account_ids"] == []

    def test_name_unique_and_required(self, client):
        client.post(GROUPS, json={"name": "ISAs"})
        assert client.post(GROUPS, json={"name": "isas"}).status_code == status.HTTP_409_CONFLICT
        assert client.post(GROUPS, json={"name": "  "}).status_code == status.HTTP_422_UNPROCESSABLE_ENTITY

    def test_unknown_account_rejected(self, client):
        assert client.post(GROUPS, json={"name": "X", "account_ids": [999]}).status_code == status.HTTP_400_BAD_REQUEST

    def test_rename_and_replace_members(self, client, accounts):
        isa, cash = accounts["isa"]["id"], accounts["cash"]["id"]
        gid = client.post(GROUPS, json={"name": "A", "account_ids": [isa]}).json()["id"]
        data = client.put(GROUPS + str(gid), json={"account_ids": [cash]}).json()
        assert (data["name"], data["account_ids"]) == ("A", [cash])
        data = client.put(GROUPS + str(gid), json={"name": "B"}).json()
        assert (data["name"], data["account_ids"]) == ("B", [cash])
        assert client.put(GROUPS + "999", json={"name": "C"}).status_code == status.HTTP_404_NOT_FOUND

    def test_delete_group_keeps_accounts_and_deleting_account_leaves_group(self, client, accounts):
        isa, cash = accounts["isa"]["id"], accounts["cash"]["id"]
        gid = client.post(GROUPS, json={"name": "A", "account_ids": [isa, cash]}).json()["id"]
        client.delete(ACCOUNTS + str(isa))
        assert client.get(GROUPS).json()[0]["account_ids"] == [cash]
        assert client.delete(GROUPS + str(gid)).status_code == status.HTTP_204_NO_CONTENT
        assert client.get(GROUPS).json() == []
        assert len(client.get(ACCOUNTS).json()) == 2
        assert client.delete(GROUPS + str(gid)).status_code == status.HTTP_404_NOT_FOUND


    def test_account_can_be_put_in_groups_when_made_or_edited(self, client, accounts):
        cash = accounts["cash"]["id"]
        g1 = client.post(GROUPS, json={"name": "Retirement", "account_ids": []}).json()["id"]
        g2 = client.post(GROUPS, json={"name": "Quick", "account_ids": [cash]}).json()["id"]
        r = client.post(ACCOUNTS, json={"name": "SIPP", "group_ids": [g2, g1, g1]})
        assert r.status_code == 201 and r.json()["group_ids"] == [g1, g2]
        sipp = r.json()["id"]
        groups = {g["name"]: g["account_ids"] for g in client.get(GROUPS).json()}
        assert groups == {"Quick": [cash, sipp], "Retirement": [sipp]}

        assert client.put(f"{ACCOUNTS}{sipp}", json={"name": "SIPP pot"}).json()["group_ids"] == [g1, g2]  # kept
        assert client.put(f"{ACCOUNTS}{sipp}", json={"group_ids": [g1]}).json()["group_ids"] == [g1]
        assert {g["name"]: g["account_ids"] for g in client.get(GROUPS).json()}["Quick"] == [cash]
        summary = {a["id"]: a for a in client.get(SUMMARY).json()["accounts"]}
        assert summary[sipp]["group_ids"] == [g1]

    def test_unknown_group_rejected(self, client):
        r = client.post(ACCOUNTS, json={"name": "SIPP", "group_ids": [999]})
        assert r.status_code == 400 and "999" in r.json()["detail"]
        assert client.get(ACCOUNTS).json() == []

class TestCategories:
    def test_suggested_from_names_and_savings_bucket(self, client, savings_tree):
        data = client.get(SUMMARY).json()
        assert data["categories_suggested"] is True
        assert [c["name"] for c in data["investment_categories"]] == ["Investments"]
        assert [c["name"] for c in data["savings_categories"]] == ["Emergency Fund"]

    def test_chosen_categories_replace_suggestions(self, client, savings_tree):
        r = client.put(INCOME, json={
            "investment_category_ids": [savings_tree["invest"].id],
            "savings_category_ids": [],
        })
        assert r.status_code == status.HTTP_200_OK
        assert r.json()["savings_category_ids"] == []
        data = client.get(SUMMARY).json()
        assert data["categories_suggested"] is False
        assert data["savings_categories"] == []

    def test_unknown_category_rejected(self, client, savings_tree):
        r = client.put(INCOME, json={"savings_category_ids": [9999]})
        assert r.status_code == status.HTTP_400_BAD_REQUEST

    def test_savings_interest_setting(self, client):
        assert client.get(INCOME).json()["savings_interest_pct"] == 0.0
        assert client.put(INCOME, json={"savings_interest_pct": 3.5}).json()["savings_interest_pct"] == 3.5
        assert client.put(INCOME, json={"savings_interest_pct": 30}).status_code == status.HTTP_422_UNPROCESSABLE_ENTITY


class TestContributions:
    def test_no_transactions(self, client, savings_tree):
        c = client.get(SUMMARY).json()["contributions"]
        assert c["monthly_investing"] == 0 and c["monthly_saving"] == 0
        assert c["by_month"] == []

    def test_average_over_months_ending_with_latest_transaction(self, client, savings_tree, add_tx, other_bank_account):
        t = savings_tree
        add_tx(date(2026, 3, 30), 999, t["invest"])          # before the 6-month window
        for m in (4, 5, 6, 7, 8, 9):
            add_tx(date(2026, m, 28), 300, t["invest"])
            add_tx(date(2026, m, 15), 500, t["emergency"])
            add_tx(date(2026, m, 15), 500, t["emergency"], is_income=True,
                   account_id=other_bank_account.id)  # other side of the transfer: counted once
        add_tx(date(2026, 9, 30), 80, t["groceries"])
        c = client.get(SUMMARY, params={"months": 6}).json()["contributions"]
        assert (c["start_month"], c["end_month"]) == ("2026-04", "2026-09")
        assert c["monthly_investing"] == 300.0
        assert c["monthly_saving"] == 500.0
        assert c["by_month"][0] == {"month": "2026-04", "investing": 300.0, "saving": 500.0}

    def test_money_taken_back_out_comes_off_the_average(self, client, savings_tree, add_tx):
        t = savings_tree
        add_tx(date(2026, 8, 15), 500, t["emergency"])
        add_tx(date(2026, 9, 15), 500, t["emergency"])
        add_tx(date(2026, 9, 20), 200, t["emergency"], is_income=True)  # a real withdrawal
        c = client.get(SUMMARY, params={"months": 2}).json()["contributions"]
        assert c["monthly_saving"] == 400.0
        assert c["by_month"] == [{"month": "2026-08", "investing": 0.0, "saving": 500.0},
                                 {"month": "2026-09", "investing": 0.0, "saving": 300.0}]

    def test_months_with_nothing_count_towards_average(self, client, savings_tree, add_tx):
        add_tx(date(2026, 9, 1), 600, savings_tree["invest"])
        c = client.get(SUMMARY, params={"months": 3}).json()["contributions"]
        assert [m["month"] for m in c["by_month"]] == ["2026-07", "2026-08", "2026-09"]
        assert c["monthly_investing"] == 200.0

    def test_parent_category_includes_subcategories_and_overlap_counts_once(self, client, savings_tree, add_tx):
        t = savings_tree
        client.put(INCOME, json={"investment_category_ids": [t["invest"].id], "savings_category_ids": [t["parent"].id]})
        add_tx(date(2026, 9, 1), 300, t["invest"])
        add_tx(date(2026, 9, 2), 500, t["emergency"])
        c = client.get(SUMMARY, params={"months": 1}).json()["contributions"]
        assert c["monthly_investing"] == 300.0
        assert c["monthly_saving"] == 500.0

    def test_months_out_of_range(self, client):
        assert client.get(SUMMARY, params={"months": 0}).status_code == status.HTTP_422_UNPROCESSABLE_ENTITY
        assert client.get(SUMMARY, params={"months": 25}).status_code == status.HTTP_422_UNPROCESSABLE_ENTITY


class TestTransactions:
    def test_lists_investing_and_saving_both_ways_newest_first(self, client, savings_tree, add_tx):
        t = savings_tree
        add_tx(date(2026, 8, 28), 300, t["invest"])
        add_tx(date(2026, 9, 15), 500, t["emergency"])
        add_tx(date(2026, 9, 20), 200, t["emergency"], is_income=True)  # taken back out
        add_tx(date(2026, 9, 21), 80, t["groceries"])                   # not counted
        data = client.get(TRANSACTIONS).json()
        assert [(x["date"], x["kind"], x["is_income"]) for x in data["transactions"]] == [
            ("2026-09-20", "saving", True), ("2026-09-15", "saving", False), ("2026-08-28", "investing", False),
        ]
        first = data["transactions"][0]
        assert first["category_name"] == "Emergency Fund"
        assert first["account_name"] == "Test Checking"
        assert (data["deposits"], data["withdrawals"], data["count"]) == (800.0, 200.0, 3)

    @pytest.fixture
    def savings_account(self, db_session):
        acct = BankAccount(account_name="Savings Account", bank_name="Test Bank", mappings={})
        db_session.add(acct)
        db_session.flush()
        return acct

    def test_transfer_between_own_accounts_counted_once(self, client, savings_tree, add_tx, savings_account):
        fund = savings_tree["emergency"]
        add_tx(date(2026, 9, 14), 500, fund)                                          # out of current
        add_tx(date(2026, 9, 15), 500, fund, is_income=True, account_id=savings_account.id)  # into savings
        add_tx(date(2026, 9, 25), 120, fund, is_income=True, account_id=savings_account.id)  # real withdrawal: no match
        data = client.get(TRANSACTIONS).json()
        assert [(x["date"], x["is_income"], x["transfer_to"]) for x in data["transactions"]] == [
            ("2026-09-25", True, None), ("2026-09-14", False, "Savings Account"),
        ]
        assert (data["deposits"], data["withdrawals"], data["count"], data["transfers"]) == (500.0, 120.0, 2, 1)

    def test_transfer_not_paired_when_far_apart_same_account_or_different_amount(
            self, client, savings_tree, add_tx, savings_account, test_bank_account):
        fund = savings_tree["emergency"]
        add_tx(date(2026, 9, 1), 500, fund)
        add_tx(date(2026, 9, 20), 500, fund, is_income=True, account_id=savings_account.id)   # too late
        add_tx(date(2026, 9, 2), 500, fund, is_income=True)                                   # same account
        add_tx(date(2026, 9, 2), 499, fund, is_income=True, account_id=savings_account.id)   # different amount
        data = client.get(TRANSACTIONS).json()
        assert data["transfers"] == 0 and data["count"] == 4

    def test_each_deposit_pairs_once_and_across_the_range_edge(self, client, savings_tree, add_tx, savings_account):
        fund = savings_tree["emergency"]
        add_tx(date(2026, 8, 31), 500, fund)
        add_tx(date(2026, 9, 1), 500, fund, is_income=True, account_id=savings_account.id)
        add_tx(date(2026, 9, 2), 500, fund, is_income=True, account_id=savings_account.id)
        data = client.get(TRANSACTIONS, params={"start_date": "2026-09-01"}).json()
        # The 1 Sept arrival is the 31 Aug transfer, which is before the range; the 2 Sept one is a withdrawal.
        assert [(x["date"], x["is_income"]) for x in data["transactions"]] == [("2026-09-02", True)]
        assert data["withdrawals"] == 500.0

    def test_date_range(self, client, savings_tree, add_tx):
        add_tx(date(2026, 8, 28), 300, savings_tree["invest"])
        add_tx(date(2026, 9, 28), 300, savings_tree["invest"])
        data = client.get(TRANSACTIONS, params={"start_date": "2026-09-01", "end_date": "2026-09-30"}).json()
        assert [x["date"] for x in data["transactions"]] == ["2026-09-28"]

    def test_follows_chosen_categories(self, client, savings_tree, add_tx):
        add_tx(date(2026, 9, 1), 300, savings_tree["invest"])
        client.put(INCOME, json={"investment_category_ids": [], "savings_category_ids": []})
        assert client.get(TRANSACTIONS).json() == {
            "transactions": [], "deposits": 0.0, "withdrawals": 0.0, "count": 0, "transfers": 0, "unlinked": 0}

    @pytest.mark.parametrize("params", [{"start_date": "soon"}, {"start_date": "2026-09-30", "end_date": "2026-09-01"}])
    def test_bad_dates_rejected(self, client, params):
        assert client.get(TRANSACTIONS, params=params).status_code == status.HTTP_400_BAD_REQUEST


class TestLinking:
    def make(self, client, name, terms, kind="investments"):
        r = client.post(ACCOUNTS, json={"name": name, "kind": kind, "match_terms": terms})
        assert r.status_code == 201, r.text
        return r.json()["id"]

    def test_words_are_tidied_and_saved(self, client):
        r = client.post(ACCOUNTS, json={"name": "ISA", "match_terms": ["  Vanguard ", "VANGUARD", "", "vg   isa"]})
        assert r.json()["match_terms"] == ["Vanguard", "vg isa"]
        r = client.put(f"{ACCOUNTS}{r.json()['id']}", json={"match_terms": ["AJ Bell"]})
        assert r.json()["match_terms"] == ["AJ Bell"]

    @pytest.mark.parametrize("terms", [["ab"], [f"word {i}" for i in range(21)]])
    def test_short_or_too_many_words_rejected(self, client, terms):
        assert client.post(ACCOUNTS, json={"name": "ISA", "match_terms": terms}).status_code == 422

    def test_transactions_link_to_accounts_longest_word_first(self, client, savings_tree, add_tx):
        isa = self.make(client, "ISA", ["vanguard"])
        sipp = self.make(client, "SIPP", ["VANGUARD SIPP"])
        add_tx(date(2026, 9, 1), 300, savings_tree["invest"], description="VANGUARD ISA DD")
        add_tx(date(2026, 9, 2), 100, savings_tree["invest"], description="Vanguard SIPP contribution")
        add_tx(date(2026, 9, 3), 50, savings_tree["invest"], description="Freetrade")
        add_tx(date(2026, 9, 4), 80, savings_tree["groceries"], description="VANGUARD café")  # not a saving category
        data = client.get(TRANSACTIONS).json()
        assert [(t["description"], t["linked_account_id"], t["linked_account_name"]) for t in data["transactions"]] == [
            ("Freetrade", None, None),
            ("Vanguard SIPP contribution", sipp, "SIPP"),
            ("VANGUARD ISA DD", isa, "ISA"),
        ]
        assert data["unlinked"] == 1

    def test_transfer_links_by_where_it_arrived(self, client, db_session, savings_tree, add_tx):
        from app.models.bank_account import BankAccount
        savings_bank = BankAccount(account_name="Savings Account", bank_name="Test Bank", mappings={})
        db_session.add(savings_bank)
        db_session.flush()
        pot = self.make(client, "Pot", ["from current"], kind="savings")
        add_tx(date(2026, 9, 14), 500, savings_tree["emergency"], description="Transfer to savings")
        add_tx(date(2026, 9, 15), 500, savings_tree["emergency"], is_income=True,
               account_id=savings_bank.id, description="Transfer from current")
        [t] = client.get(TRANSACTIONS).json()["transactions"]
        assert (t["description"], t["linked_account_id"]) == ("Transfer to savings", pot)

    def test_preview_counts_what_the_words_would_link(self, client, savings_tree, add_tx):
        isa = self.make(client, "ISA", ["vanguard"])
        add_tx(date(2026, 9, 1), 300, savings_tree["invest"], description="VANGUARD ISA")
        add_tx(date(2026, 9, 2), 100, savings_tree["invest"], description="VANGUARD SIPP")
        add_tx(date(2026, 9, 3), 100, savings_tree["groceries"], description="VANGUARD café")
        r = client.get(PREVIEW, params={"terms": ["vanguard sipp"]}).json()
        assert (r["count"], r["taken"], [e["description"] for e in r["examples"]]) == (1, 0, ["VANGUARD SIPP"])
        # Shorter than the ISA's own word, on another account: the ISA keeps both.
        r = client.get(PREVIEW, params={"terms": ["vanguard"]}).json()
        assert (r["count"], r["taken"]) == (2, 0)
        r = client.get(PREVIEW, params={"terms": ["vang"]}).json()
        assert (r["count"], r["taken"], r["taken_by"]) == (0, 2, ["ISA"])
        # Editing the ISA itself: its own words are left out.
        r = client.get(PREVIEW, params={"terms": ["vang"], "account_id": isa}).json()
        assert (r["count"], r["taken"]) == (2, 0)
        assert client.get(PREVIEW, params={"terms": ["ab"]}).status_code == 400

    def test_history_splits_money_put_in_by_account(self, client, savings_tree, add_tx):
        isa = self.make(client, "ISA", ["vanguard"])
        pot = self.make(client, "Pot", ["savings"], kind="savings")
        client.put(BALANCES + "2026-08-31", json={"balances": [{"account_id": isa, "balance": 1000}, {"account_id": pot, "balance": 500}]})
        client.put(BALANCES + "2026-09-30", json={"balances": [{"account_id": isa, "balance": 1350}, {"account_id": pot, "balance": 650}]})
        add_tx(date(2026, 8, 31), 999, savings_tree["invest"], description="VANGUARD")   # on the first date: before
        add_tx(date(2026, 9, 5), 300, savings_tree["invest"], description="VANGUARD")
        add_tx(date(2026, 9, 6), 200, savings_tree["emergency"], description="To savings")
        add_tx(date(2026, 9, 20), 60, savings_tree["emergency"], is_income=True, description="From savings")
        add_tx(date(2026, 9, 21), 40, savings_tree["invest"], description="Somewhere else")
        first, second = client.get(SUMMARY).json()["history"]
        assert first["contributed_by_account"] == {}
        assert second["contributed_by_account"] == {str(isa): 300.0, str(pot): 140.0}


class TestHistory:
    def test_totals_carry_each_account_forward_and_split_growth(self, client, savings_tree, add_tx, accounts):
        t = savings_tree
        isa, pension, cash = (str(accounts[k]["id"]) for k in ("isa", "pension", "cash"))
        put_balances(client, "2026-06-30", **{isa: 12000, pension: 8000, cash: 8000})
        put_balances(client, "2026-07-31", **{isa: 12600})              # others not checked
        put_balances(client, "2026-08-31", **{isa: 12700, pension: 8300, cash: 9100})
        add_tx(date(2026, 6, 30), 999, t["invest"])  # on the first date's day: already in it
        add_tx(date(2026, 7, 10), 300, t["invest"])
        add_tx(date(2026, 8, 10), 300, t["invest"])
        add_tx(date(2026, 8, 12), 1000, t["emergency"])

        h = client.get(SUMMARY).json()["history"]
        assert [p["date"] for p in h] == ["2026-06-30", "2026-07-31", "2026-08-31"]
        assert (h[0]["investments"], h[0]["savings"], h[0]["total"]) == (20000.0, 8000.0, 28000.0)
        assert h[0]["change"] is None
        assert h[1]["entered"] == {isa: 12600.0}
        assert h[1]["by_account"] == {isa: 12600.0, pension: 8000.0, cash: 8000.0}
        assert (h[1]["total"], h[1]["change"], h[1]["contributed"], h[1]["growth"]) == (28600.0, 600.0, 300.0, 300.0)
        assert (h[2]["change"], h[2]["contributed"], h[2]["growth"]) == (1500.0, 1300.0, 200.0)

    def test_account_added_later_counts_from_its_first_balance(self, client, accounts):
        isa, cash = str(accounts["isa"]["id"]), str(accounts["cash"]["id"])
        put_balances(client, "2026-06-30", **{isa: 1000})
        put_balances(client, "2026-07-31", **{cash: 500})
        h = client.get(SUMMARY).json()["history"]
        assert [p["total"] for p in h] == [1000.0, 1500.0]
        # What it already held is neither money put in nor growth.
        assert (h[1]["change"], h[1]["contributed"], h[1]["added"], h[1]["growth"]) == (500.0, 0.0, 500.0, 0.0)
        assert h[1]["added_by_account"] == {cash: 500.0}

    @pytest.mark.parametrize("words", [["to pot"], []])
    def test_money_that_opened_an_account_is_put_in_once(self, client, savings_tree, add_tx, accounts, words):
        isa, cash = str(accounts["isa"]["id"]), str(accounts["cash"]["id"])
        client.put(f"{ACCOUNTS}{cash}", json={"match_terms": words})
        put_balances(client, "2026-06-30", **{isa: 1000})
        put_balances(client, "2026-07-31", **{cash: 505})
        add_tx(date(2026, 7, 5), 500, savings_tree["emergency"], description="To pot")
        h = client.get(SUMMARY).json()["history"][1]
        assert (h["change"], h["contributed"], h["added"], h["growth"]) == (505.0, 500.0, 5.0, 0.0)

    def test_withdrawals_come_off_money_put_in_not_growth(self, client, savings_tree, add_tx, other_bank_account, accounts):
        cash, t = str(accounts["cash"]["id"]), savings_tree
        put_balances(client, "2026-08-31", **{cash: 5000})
        put_balances(client, "2026-09-30", **{cash: 4310})
        add_tx(date(2026, 9, 10), 1000, t["emergency"], is_income=True)
        # A transfer between two of your own bank accounts counts once, as a deposit.
        add_tx(date(2026, 9, 12), 300, t["emergency"])
        add_tx(date(2026, 9, 13), 300, t["emergency"], is_income=True, account_id=other_bank_account.id)
        h = client.get(SUMMARY).json()["history"][1]
        assert (h["change"], h["contributed"], h["growth"]) == (-690.0, -700.0, 10.0)

    def test_accounts_show_latest_balance_and_change(self, client, accounts):
        isa = str(accounts["isa"]["id"])
        put_balances(client, "2026-06-30", **{isa: 1000})
        put_balances(client, "2026-07-31", **{isa: 1100})
        listed = {a["name"]: a for a in client.get(SUMMARY).json()["accounts"]}
        assert listed["ISA"]["balance"] == 1100.0
        assert listed["ISA"]["balance_date"] == "2026-07-31"
        assert (listed["ISA"]["change"], listed["ISA"]["change_since"]) == (100.0, "2026-06-30")
        assert listed["Pension"]["balance"] is None

    def test_empty_without_balances(self, client):
        data = client.get(SUMMARY).json()
        assert data["history"] == [] and data["accounts"] == []


class TestSuggestCategories:
    def test_pension_and_isa_count_as_investing(self):
        cats = [
            Category(id=1, name="Pension", bucket=None),
            Category(id=2, name="Stocks & Shares ISA", bucket="20_savings"),
            Category(id=3, name="Rainy day", bucket="20_savings"),
            Category(id=4, name="Rent", bucket="50_needs"),
        ]
        assert InvestmentService.suggest_categories(cats) == ([1, 2], [3])

    def test_whole_words_only(self):
        cats = [
            Category(id=1, name="Netflix", bucket="30_wants"),
            Category(id=2, name="Visa fees", bucket=None),
            Category(id=3, name="Index funds", bucket=None),
            Category(id=4, name="Investing", bucket=None),
        ]
        assert InvestmentService.suggest_categories(cats) == ([3, 4], [])
