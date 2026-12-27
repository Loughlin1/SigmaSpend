"""The Tax page's API: pay, interest, other income, gains, the estimate, and privacy. All made up."""
import logging
from datetime import date

import pytest

from app.models.bank_account import BankAccount
from app.models.category import Category
from app.models.expense import Expense
from app.models.investment_account import InvestmentAccount
from app.services.tax import TaxService

URL = "/api/v1/tax/"


def payslip(client, pay_date, **changes):
    body = {"employer": "Made Up Widgets Ltd", "pay_date": pay_date, "gross_pay": 5000, "taxable_pay": 4750,
            "income_tax": 850, "national_insurance": 230, "pension_employee": 250, "net_pay": 3670,
            "tax_code": "1257l", "ni_code": "a", **changes}
    r = client.post("/api/v1/payslips/", json=body)
    assert r.status_code == 201, r.text
    return r.json()


def year(client, start=2025):
    r = client.get(URL, params={"start_year": start})
    assert r.status_code == 200, r.text
    return r.json()


def add(client, start=2025, **entry):
    return client.post(f"{URL}{start}/entries", json=entry)


@pytest.fixture
def bank(db_session, test_bank_account):
    parent = Category(name="Income")
    db_session.add(parent)
    db_session.flush()
    interest = Category(name="Bank Interest", parent_id=parent.id)
    db_session.add_all([interest, Category(name="Interesting things")])
    db_session.flush()

    def pay_in(day, amount, category=interest, is_income=True, account=test_bank_account["id"]):
        n = db_session.query(Expense).count()
        db_session.add(Expense(date=day, amount=amount, is_income=is_income, description=f"INT {n}", account_id=account,
                               transaction_hash=f"t{n}", category_id=category.id if category else None))
        db_session.flush()
    pay_in.parent = parent
    pay_in.account = test_bank_account["id"]
    return pay_in


@pytest.fixture
def isa(db_session):
    row = InvestmentAccount(name="Trading account", kind="investments")
    db_session.add(row)
    db_session.flush()
    return row


class TestPay:
    def test_months_in_order_with_totals(self, client):
        payslip(client, "2025-06-28")
        payslip(client, "2025-05-28", taxable_pay=None)
        payslip(client, "2025-04-05")  # the year before
        body = year(client)
        assert [r["pay_date"] for r in body["pay"]] == ["2025-05-28", "2025-06-28"]
        assert [(r["taxable_pay"], r["taxable_worked_out"]) for r in body["pay"]] == [(4750, True), (4750, False)]
        assert (body["pay"][0]["tax_code"], body["pay"][0]["ni_code"]) == ("1257L", "A")
        assert body["pay_totals"] == {"gross_pay": 10000, "taxable_pay": 9500, "income_tax": 1700,
                                      "national_insurance": 460, "pension_employee": 500, "net_pay": 7340}
        assert body["tax_year"] == "2025/26" and body["file_by"] == "2027-01-31"
        assert 2024 in body["years"] and 2025 in body["years"]

    def test_opens_on_the_last_finished_year_with_anything_in_it(self, client, db_session):
        today = date(2026, 12, 27)
        assert TaxService.year(db_session, today=today)["start_year"] == 2026
        payslip(client, "2025-05-28")
        body = TaxService.year(db_session, today=today)
        assert body["start_year"] == 2025 and body["is_over"] is True
        assert body["years"] == [2026, 2025, 2024, 2023, 2022, 2021]

    def test_salary_sacrifice_is_not_taken_off_twice(self, client):
        payslip(client, "2025-05-28", taxable_pay=None, pension_before_gross=True)
        assert year(client)["pay"][0]["taxable_pay"] == 5000

    def test_months_without_a_payslip(self, client, db_session):
        assert year(client)["months_without_payslip"] == []
        payslip(client, "2025-04-28")
        payslip(client, "2025-06-28")
        body = TaxService.year(db_session, 2025, today=date(2025, 8, 10))
        assert body["months_without_payslip"] == [date(2025, 5, 6), date(2025, 7, 6)]
        assert body["is_over"] is False


class TestInterest:
    def test_adds_up_transactions_by_account(self, client, bank, db_session):
        other = BankAccount(account_name="Another", bank_name="B", mappings={})
        db_session.add(other)
        db_session.flush()
        bank(date(2025, 4, 6), 10.10)
        bank(date(2026, 4, 5), 20.20)
        bank(date(2026, 4, 6), 99)                       # next year
        bank(date(2025, 7, 1), 5, is_income=False)       # interest charged, not earned
        bank(date(2025, 7, 1), 7, category=None)
        bank(date(2025, 7, 1), 3, account=other.id)
        body = year(client)
        assert body["interest_categories_suggested"] is True and len(body["interest_category_ids"]) == 1
        assert [r["amount"] for r in body["interest"]] == [3, 30.30]
        assert body["interest_total"] == body["interest_taxable"] == 33.30

    def test_tax_free_accounts_and_typed_in_interest(self, client, bank):
        bank(date(2025, 7, 1), 50)
        assert client.put(f"{URL}bank-accounts/{bank.account}", json={"tax_free": True}).status_code == 204
        assert add(client, kind="interest", name="Old savings", amount=12.5).status_code == 201
        body = year(client)
        assert (body["interest_total"], body["interest_taxable"]) == (62.5, 12.5)
        assert client.put(f"{URL}bank-accounts/999", json={"tax_free": True}).status_code == 404

    def test_choosing_categories(self, client, bank):
        bank(date(2025, 7, 1), 50)
        client.put("/api/v1/income/", json={"interest_category_ids": []})
        assert year(client)["interest"] == []
        client.put("/api/v1/income/", json={"interest_category_ids": [bank.parent.id]})  # its subcategories count
        body = year(client)
        assert body["interest_total"] == 50 and body["interest_categories_suggested"] is False


class TestEntries:
    def test_add_change_and_remove(self, client):
        made = add(client, kind="self_employment", name="  Side   work ", amount=1500, expenses=200).json()
        assert made["name"] == "Side work" and made["expenses"] == 200
        assert year(client, 2024)["entries"] == []
        client.put(f"{URL}entries/{made['id']}", json={"kind": "dividends", "name": "Shares", "amount": 80, "expenses": 5})
        assert [(e["kind"], e["amount"], e["expenses"]) for e in year(client)["entries"]] == [("dividends", 80, None)]
        assert client.delete(f"{URL}entries/{made['id']}").status_code == 204
        assert client.delete(f"{URL}entries/{made['id']}").status_code == 404
        assert year(client)["entries"] == []

    @pytest.mark.parametrize("entry, status", [
        ({"kind": "dividends", "amount": 5}, 422), ({"kind": "dividends", "name": "X", "amount": -5}, 422),
        ({"kind": "capital_gains", "amount": 5}, 422), ({"kind": "lottery", "name": "X", "amount": 5}, 422),
        ({"kind": "capital_gains", "account_id": 999, "amount": 5}, 400),
    ])
    def test_refuses_incomplete_ones(self, client, entry, status):
        assert add(client, **entry).status_code == status

    def test_only_years_that_have_started(self, client):
        assert add(client, start=2090, kind="other", name="X", amount=5).status_code == 400
        assert client.get(URL, params={"start_year": 2090}).status_code == 400

    def test_gains_name_their_account_even_once_it_is_deleted(self, client, isa):
        add(client, kind="capital_gains", account_id=isa.id, amount=4000)
        add(client, kind="capital_gains", account_id=isa.id, amount=-250.5)
        client.put(f"/api/v1/investments/accounts/{isa.id}", json={"name": "Renamed"})
        body = year(client)
        assert body["gains_total"] == 3749.5 and {g["name"] for g in body["gains"]} == {"Renamed"}
        assert client.delete(f"/api/v1/investments/accounts/{isa.id}").status_code in (200, 204)
        assert {(g["name"], g["account_id"]) for g in year(client)["gains"]} == {("Renamed", None)}


class TestEstimate:
    def test_brings_everything_together(self, client, bank, isa):
        for month in range(1, 13):
            payslip(client, f"{2025 + (month < 4 or month == 4)}-{month:02d}-0{5 if month == 4 else 1}")
        bank(date(2025, 7, 1), 1200)
        add(client, kind="interest", name="ISA", amount=500, tax_free=True)
        add(client, kind="dividends", name="Shares", amount=700)
        add(client, kind="self_employment", name="Side work", amount=900)
        add(client, kind="capital_gains", account_id=isa.id, amount=5000)
        body = year(client)
        assert body["pay_totals"]["taxable_pay"] == 57000 and body["months_without_payslip"] == []
        e = body["estimate"]
        # Pay 44,430 taxed: 7,540 + 2,692. Interest: 700 at 40%. Dividends: 200 at 33.75%.
        assert (e["income_tax"], e["gains_tax"]) == (10579.5, 480)
        assert e["owed"] == round(10579.5 + 480 - 12 * 850, 2)

    def test_none_for_years_without_known_rates(self, client):
        payslip(client, "2019-05-28")
        assert year(client, 2019)["estimate"] is None and len(year(client, 2019)["pay"]) == 1


def test_nothing_is_logged(client, caplog):
    with caplog.at_level(logging.DEBUG):
        add(client, kind="dividends", name="Secret Shares", amount=4321.09)
        year(client)
    assert "Secret Shares" not in caplog.text and "4321" not in caplog.text
