"""Transactions split into parts, and paybacks linked to earlier purchases."""
import pytest

from app.models.category import Category
from app.models.expense import Expense
from app.models.expense_split import ExpenseSplit

API = "/api/v1"


@pytest.fixture
def cats(db_session):
    out = {}
    for name in ("Eating Out", "Travel", "Groceries", "Savings"):
        cat = Category(name=name)
        db_session.add(cat)
        db_session.flush()
        out[name] = cat.id
    sub = Category(name="Restaurants", parent_id=out["Eating Out"])
    db_session.add(sub)
    db_session.flush()
    out["Restaurants"] = sub.id
    db_session.commit()
    return out


@pytest.fixture
def add(client, test_bank_account):
    def _add(description, amount, date, is_income=False, status=201, **extra):
        res = client.post(f"{API}/expenses/", json={
            "account_id": test_bank_account["id"], "description": description, "amount": amount,
            "date": date, "is_income": is_income, **extra,
        })
        assert res.status_code == status, res.text
        return res.json()
    return _add


@pytest.fixture
def edit(client):
    def _edit(expense, status=200, **changes):
        day, month, year = expense["date"].split("/")
        body = {k: expense[k] for k in ("account_id", "description", "amount", "is_income")}
        res = client.put(f"{API}/expenses/{expense['id']}",
                         json={**body, "date": f"{year}-{month}-{day}", **changes})
        assert res.status_code == status, res.text
        return res.json()
    return _edit


@pytest.fixture
def spending(client):
    """{(period, category): (out, in)} from the summary the Overview and Budget use."""
    def _spending(kind="category", **params):
        rows = client.get(f"{API}/expenses/analytics/summary", params=params).json()
        return {(r["period"], r["category_name"]): (r["total_expenses"], r["total_income"])
                for r in rows if r["type"] == kind}
    return _spending


@pytest.fixture
def get(client):
    return lambda expense: client.get(f"{API}/expenses/{expense['id']}").json()


def part(amount, category_id=None, **extra):
    return {"amount": amount, "category_id": category_id, **extra}


class TestSplitting:
    def test_each_part_counts_in_its_own_category(self, add, cats, spending):
        tx = add("Paid Sam back", 100, "2026-09-05",
                 splits=[part(80, cats["Restaurants"]), part(20, cats["Travel"])])
        assert [(s["amount"], s["category_path"]) for s in tx["splits"]] == [
            (80, "Eating Out > Restaurants"), (20, "Travel")]
        assert spending() == {("2026-09", "Eating Out"): (80, 0), ("2026-09", "Travel"): (20, 0)}
        assert spending("subcategory") == {("2026-09", "Restaurants"): (80, 0)}
        assert spending("total") == {("2026-09", None): (100, 0)}

    def test_parts_must_add_up(self, add, cats):
        res = add("Shop", 100, "2026-09-05", status=400, splits=[part(80, cats["Travel"]), part(10)])
        assert res["detail"] == "The parts add up to £90.00, but the transaction is £100.00."

    def test_pennies_add_up_without_rounding_errors(self, add, cats):
        assert len(add("Shop", 0.3, "2026-09-05", splits=[part(0.1), part(0.2)])["splits"]) == 2

    @pytest.mark.parametrize("amounts", [(100, 0), (110, -10)])
    def test_parts_must_be_above_zero(self, add, amounts):
        add("Shop", 100, "2026-09-05", status=400, splits=[part(a) for a in amounts])

    def test_unknown_category_is_refused(self, add):
        add("Shop", 100, "2026-09-05", status=400, splits=[part(50, 9999), part(50)])

    def test_one_plain_part_is_an_ordinary_transaction(self, add, edit, cats):
        tx = add("Shop", 100, "2026-09-05", splits=[part(60, cats["Travel"]), part(40)])
        tx = edit(tx, splits=[part(100, cats["Groceries"])])
        assert tx["splits"] == [] and tx["category_id"] == cats["Groceries"]

    def test_an_empty_list_stops_splitting(self, add, edit, cats, db_session):
        tx = add("Shop", 100, "2026-09-05", splits=[part(60, cats["Travel"]), part(40)])
        tx = edit(tx, splits=[], category_id=cats["Travel"])
        assert tx["splits"] == [] and tx["category_id"] == cats["Travel"]
        assert db_session.query(ExpenseSplit).count() == 0

    def test_other_edits_keep_the_parts(self, add, edit, cats):
        tx = add("Shop", 100, "2026-09-05", splits=[part(60, cats["Travel"]), part(40, cats["Groceries"])])
        tx = edit(tx, notes="Hello", category_id=cats["Savings"])
        assert len(tx["splits"]) == 2 and tx["category_id"] == cats["Travel"] and tx["notes"] == "Hello"

    def test_the_amount_cannot_leave_the_parts_behind(self, add, edit, get, cats):
        tx = add("Shop", 100, "2026-09-05", splits=[part(60, cats["Travel"]), part(40)])
        edit(tx, amount=120, status=400)
        assert get(tx)["amount"] == 100

    def test_category_filter_finds_parts_and_totals_only_them(self, client, add, cats):
        add("Paid Sam back", 100, "2026-09-05", splits=[part(80, cats["Restaurants"]), part(20, cats["Travel"])])
        add("Train", 40, "2026-09-06", category_id=cats["Travel"])
        res = client.get(f"{API}/expenses/", params={"category": "Travel"}).json()
        assert (res["total_count"], res["total_expenses"]) == (2, 60)
        assert client.get(f"{API}/expenses/", params={"category": "Eating Out"}).json()["total_expenses"] == 80
        assert client.get(f"{API}/expenses/", params={"category": "Eating Out::direct"}).json()["total_count"] == 0
        assert client.get(f"{API}/expenses/").json()["total_expenses"] == 140

    def test_uncategorised_filter_finds_an_uncategorised_part(self, client, add, cats):
        add("Shop", 100, "2026-09-05", splits=[part(80, cats["Travel"]), part(20)])
        res = client.get(f"{API}/expenses/", params={"category": "Uncategorized"}).json()
        assert (res["total_count"], res["total_expenses"]) == (1, 20)


class TestPaybacks:
    def test_counts_against_each_purchase_in_its_own_month(self, add, get, cats, spending):
        dinner = add("Dinner", 120, "2026-09-05", category_id=cats["Restaurants"])
        train = add("Train", 40, "2026-08-10", category_id=cats["Travel"])
        payback = add("Sam", 100, "2026-10-02", True,
                      splits=[part(80, repays_id=dinner["id"]), part(20, repays_id=train["id"])])
        assert spending() == {("2026-09", "Eating Out"): (120, 80), ("2026-08", "Travel"): (40, 20)}
        assert [s["repays"]["description"] for s in payback["splits"]] == ["Dinner", "Train"]
        assert payback["date"] == "02/10/2026"
        back = get(dinner)["paid_back_by"]
        assert [(b["amount"], b["expense"]["description"]) for b in back] == [(80, "Sam")]

    def test_the_date_range_uses_the_purchase_date(self, add, cats, spending):
        dinner = add("Dinner", 120, "2026-09-05", category_id=cats["Travel"])
        add("Sam", 80, "2026-10-02", True, splits=[part(80, repays_id=dinner["id"])])
        assert spending(start_date="2026-10-01") == {}
        assert spending(end_date="2026-09-30") == {("2026-09", "Travel"): (120, 80)}

    def test_follows_the_purchase_when_it_is_recategorised(self, client, add, get, cats, spending):
        dinner = add("Dinner", 120, "2026-09-05")
        payback = add("Sam", 80, "2026-10-02", True, splits=[part(80, repays_id=dinner["id"])])
        client.post(f"{API}/expenses/bulk-classify",
                    json={"expense_ids": [dinner["id"]], "category_id": cats["Travel"]})
        assert spending() == {("2026-09", "Travel"): (120, 80)}
        assert get(payback)["category_metadata"]["name"] == "Travel"

    def test_cannot_pay_back_more_than_it_cost(self, add, cats):
        dinner = add("Dinner", 120, "2026-09-05")
        add("Sam", 80, "2026-10-02", True, splits=[part(80, repays_id=dinner["id"])])
        res = add("Alex", 50, "2026-10-03", True, status=400, splits=[part(50, repays_id=dinner["id"])])
        assert res["detail"] == "Only £40.00 of “Dinner” is left to pay back."
        add("Alex", 50, "2026-10-03", True, splits=[part(40, repays_id=dinner["id"]), part(10)])

    def test_resaving_a_payback_does_not_count_it_twice(self, add, edit):
        dinner = add("Dinner", 120, "2026-09-05")
        payback = add("Sam", 120, "2026-10-02", True, splits=[part(120, repays_id=dinner["id"])])
        assert len(edit(payback, splits=[part(120, repays_id=dinner["id"])])["splits"]) == 1

    def test_only_income_pays_back_and_only_spending_is_paid_back(self, add):
        dinner = add("Dinner", 120, "2026-09-05")
        salary = add("Salary", 3000, "2026-09-01", True)
        add("Sam", 20, "2026-10-02", False, status=400, splits=[part(20, repays_id=dinner["id"])])
        add("Sam", 20, "2026-10-02", True, status=400, splits=[part(20, repays_id=salary["id"])])
        add("Sam", 20, "2026-10-02", True, status=400, splits=[part(20, repays_id=9999)])

    def test_the_link_survives_neither_type_change_nor_a_smaller_purchase(self, client, add, edit, get):
        dinner = add("Dinner", 120, "2026-09-05")
        payback = add("Sam", 80, "2026-10-02", True, splits=[part(80, repays_id=dinner["id"])])
        edit(dinner, amount=50, status=400)
        edit(dinner, is_income=True, status=400)
        edit(payback, is_income=False, status=400)
        for tx, is_income in ((dinner, True), (payback, False)):
            res = client.post(f"{API}/expenses/bulk-update-type",
                              json={"expense_ids": [tx["id"]], "is_income": is_income})
            assert res.status_code == 400 and "payback link" in res.json()["detail"]
        assert get(dinner)["amount"] == 120 and get(payback)["is_income"] is True

    def test_a_whole_payback_follows_its_own_amount(self, add, edit):
        dinner = add("Dinner", 120, "2026-09-05")
        payback = add("Sam", 80, "2026-10-02", True, splits=[part(80, repays_id=dinner["id"])])
        assert edit(payback, amount=90)["splits"][0]["amount"] == 90

    def test_splitting_a_paid_back_purchase_keeps_the_payback_on_it(self, add, edit, cats, spending):
        shop = add("Shop", 100, "2026-09-05", category_id=cats["Travel"])
        add("Sam", 30, "2026-10-02", True, splits=[part(30, repays_id=shop["id"])])
        edit(shop, splits=[part(60, cats["Groceries"]), part(40, cats["Travel"])])
        assert spending() == {("2026-09", "Groceries"): (60, 0), ("2026-09", "Travel"): (40, 30)}
        edit(shop, splits=[part(60, cats["Groceries"]), part(40, cats["Savings"])])
        assert spending() == {("2026-09", "Groceries"): (60, 30), ("2026-09", "Savings"): (40, 0)}

    @pytest.mark.parametrize("bulk", [False, True])
    def test_deleting_the_purchase_leaves_ordinary_income(self, client, add, get, cats, db_session, spending, bulk):
        dinner = add("Dinner", 120, "2026-09-05", category_id=cats["Travel"])
        payback = add("Sam", 80, "2026-10-02", True, splits=[part(80, repays_id=dinner["id"])])
        if bulk:
            client.post(f"{API}/expenses/bulk-delete", json={"expense_ids": [dinner["id"]]})
        else:
            assert client.delete(f"{API}/expenses/{dinner['id']}").status_code == 204
        after = get(payback)
        assert after["splits"] == [] and after["category_id"] == cats["Travel"]
        assert spending() == {("2026-10", "Travel"): (0, 80)}
        assert db_session.query(ExpenseSplit).count() == 0

    def test_deleting_the_payback_restores_the_purchase(self, client, add, get, db_session):
        dinner = add("Dinner", 120, "2026-09-05")
        payback = add("Sam", 80, "2026-10-02", True, splits=[part(80, repays_id=dinner["id"])])
        assert client.delete(f"{API}/expenses/{payback['id']}").status_code == 204
        assert get(dinner)["paid_back_by"] == []
        assert db_session.query(ExpenseSplit).count() == 0


class TestElsewhere:
    def test_bulk_actions_leave_split_transactions_alone(self, client, add, get, cats):
        split = add("Shop", 100, "2026-09-05", splits=[part(60, cats["Travel"]), part(40)])
        plain = add("Train", 40, "2026-09-06")
        ids = [split["id"], plain["id"]]
        res = client.post(f"{API}/expenses/bulk-classify", json={"expense_ids": ids, "category_id": cats["Savings"]}).json()
        assert (res["updated"], res["split_skipped"]) == (1, 1)
        trip = client.post(f"{API}/holidays/", json={"name": "Rome"}).json()
        res = client.post(f"{API}/expenses/bulk-assign-holiday", json={"expense_ids": ids, "holiday_id": trip["id"]}).json()
        assert res == {"updated": 1, "split_skipped": 1}
        assert get(split)["splits"] == split["splits"] and get(split)["holiday_id"] is None

    def test_rules_leave_uncategorised_splits_alone(self, client, add, get, cats):
        tx = add("Tesco", 100, "2026-09-05", splits=[part(60), part(40)])
        rule = client.post(f"{API}/rules/", json={"keyword": "tesco", "match_field": "description", "category_id": cats["Groceries"],
                                                 "apply_to_uncategorised": True}).json()
        assert rule["applied_count"] == 0
        res = client.post(f"{API}/expenses/bulk-reclassify", json={"expense_ids": [tx["id"]]}).json()
        assert res == {"updated": 0, "no_match": 0, "skipped": 1}
        assert get(tx)["category_id"] is None

    def test_trips_count_their_parts_and_paybacks(self, client, add, cats):
        trip = client.post(f"{API}/holidays/", json={"name": "Rome"}).json()
        add("Airport shop", 50, "2026-09-05",
            splits=[part(20, cats["Travel"], holiday_id=trip["id"]), part(10, cats["Groceries"], holiday_id=trip["id"]),
                    part(20, cats["Groceries"])])
        hotel = add("Hotel", 200, "2026-09-06", holiday_id=trip["id"], category_id=cats["Travel"])
        add("Sam", 100, "2026-10-02", True, splits=[part(100, repays_id=hotel["id"])])
        rome = client.get(f"{API}/holidays/").json()[0]
        assert (rome["expense_count"], rome["total_spend"]) == (2, 130)
        listed = client.get(f"{API}/expenses/", params={"holiday_id": trip["id"]}).json()
        assert (listed["total_count"], listed["total_expenses"], listed["total_income"]) == (3, 230, 100)

    def test_deleting_a_trip_unlinks_parts(self, client, add, get, cats):
        trip = client.post(f"{API}/holidays/", json={"name": "Rome"}).json()
        tx = add("Shop", 50, "2026-09-05", splits=[part(20, holiday_id=trip["id"]), part(30)])
        assert client.delete(f"{API}/holidays/{trip['id']}").status_code == 204
        assert [s["holiday_id"] for s in get(tx)["splits"]] == [None, None]

    def test_investments_count_only_the_saving_parts(self, client, add, cats):
        client.patch(f"{API}/categories/{cats['Savings']}/bucket", json={"bucket": "20_savings"})
        add("Standing order", 100, "2026-09-05", splits=[part(70, cats["Savings"]), part(30, cats["Travel"])])
        res = client.get(f"{API}/investments/transactions").json()
        assert (res["count"], res["deposits"]) == (1, 70)
        assert res["transactions"][0]["category_name"] == "Savings"
