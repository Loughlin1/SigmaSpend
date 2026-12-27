"""Tests for the payslips API: reading, saving, checking, matching to the bank, totals, privacy.
Every payslip here is made up."""
import json
import logging
from datetime import date

import pytest

from app.models.category import Category
from app.models.expense import Expense
from app.services.payslip import tax_year
from tests.payslip_pdfs import make_pdf, rows, side_by_side

URL = "/api/v1/payslips/"
SUMMARY = "/api/v1/investments/summary"


def payslip(**changes):
    return {
        "employer": "Made Up Widgets Ltd", "pay_date": "2026-08-28", "period": "Period 5", "gross_pay": 3600,
        "income_tax": 458.40, "national_insurance": 204.16, "pension_employee": 180, "pension_employer": 108,
        "net_pay": 2652.40, "deductions": [{"name": "Student Loan", "amount": 105.04}], **changes,
    }


def read(client, pdf=None, name="payslip.pdf", **data):
    return client.post(f"{URL}read", files={"file": (name, pdf or make_pdf(side_by_side()), "application/pdf")}, data=data)


def add(client, **changes):
    r = client.post(URL, json=payslip(**changes))
    assert r.status_code == 201, r.text
    return r.json()


def listed(client):
    return client.get(URL).json()


@pytest.fixture
def pay_category(client, db_session):
    cat = Category(name="Salary")
    db_session.add(cat)
    db_session.flush()
    client.put("/api/v1/income/", json={"pay_category_ids": [cat.id]})
    return cat


@pytest.fixture
def money_in(db_session, test_bank_account):
    def make(day, amount, category=None, is_income=True):
        n = db_session.query(Expense).count()
        e = Expense(date=day, amount=amount, is_income=is_income, description=f"PAY {n}", transaction_hash=f"h{n}",
                    account_id=test_bank_account["id"], category_id=category.id if category else None)
        db_session.add(e)
        db_session.flush()
        return e
    return make


class TestReading:
    def test_unclear_figures_come_with_the_amounts_they_could_be(self, client):
        body = read(client, make_pdf(rows(40, (300, 450), 60, [
            ("PAYE Tax", "458.40", "2,292.00"), ("Student Loan", "10.00", "60.00")]))).json()
        assert body["fields"]["income_tax"] == {"value": None, "status": "unclear", "options": [
            {"value": 458.4, "label": "PAYE Tax", "to_date": False}, {"value": 2292.0, "label": "PAYE Tax", "to_date": False}]}
        assert [o["value"] for o in body["deductions"][0]["options"]] == [10.0, 60.0]

    def test_reads_without_saving(self, client):
        r = read(client)
        assert r.status_code == 200
        body = r.json()
        assert body["fields"]["net_pay"] == {"value": 2652.4, "status": "read", "options": []}
        assert body["fields"]["pay_date"]["value"] == "2026-08-28"
        assert body["deductions"] == [{"name": "Student Loan Plan 2", "amount": 105.04, "options": []}]
        assert len(body["file_hash"]) == 64
        assert listed(client)["payslips"] == []

    def test_same_file_twice_is_refused(self, client):
        add(client, file_hash=read(client).json()["file_hash"])
        assert read(client).status_code == 409
        assert len(listed(client)["payslips"]) == 1

    def test_locked_pdf_asks_for_the_password(self, client):
        pdf = make_pdf(side_by_side(), password="made-up")
        assert read(client, pdf).json()["needs_password"] is True
        assert read(client, pdf, password="made-up").json()["fields"]["net_pay"]["value"] == 2652.4

    def test_only_pdfs(self, client):
        assert read(client, name="payslip.csv").status_code == 400
        assert read(client, b"not a pdf").status_code == 400

    def test_remembers_the_employers_pension_account(self, client):
        account = client.post("/api/v1/investments/accounts/", json={"name": "Pension", "kind": "investments"}).json()
        assert read(client).json()["pension_account_id"] is None
        add(client, pension_account_id=account["id"], employer="MADE UP WIDGETS LTD")
        assert read(client).json()["pension_account_id"] == account["id"]

    def test_nothing_from_a_payslip_reaches_the_log(self, client, caplog):
        with caplog.at_level(logging.DEBUG):
            read(client, password="made-up-secret")
            saved = add(client)
            client.put(f"{URL}{saved['id']}", json=payslip(net_pay=2650))
            client.post(URL, json=payslip(net_pay=2650))      # duplicate
            client.post(URL, json=payslip(employer="", net_pay="x"))  # invalid
        assert any("/payslips" in rec.getMessage() for rec in caplog.records)
        logged = " ".join(rec.getMessage() + json.dumps(getattr(rec, "payload", None), default=str)
                          for rec in caplog.records if rec.name.startswith(("sigmaspend", "pdf")))
        for private in ("Widgets", "2652", "2650", "458.4", "made-up-secret", "%PDF", "payslip.pdf"):
            assert private not in logged


class TestSaving:
    def test_edit_and_delete(self, client):
        saved = add(client)
        r = client.put(f"{URL}{saved['id']}", json=payslip(income_tax=None, deductions=[]))
        assert (r.json()["income_tax"], r.json()["deductions"]) == (None, [])
        assert client.delete(f"{URL}{saved['id']}").status_code == 204
        assert client.delete(f"{URL}{saved['id']}").status_code == 404

    def test_same_employer_date_and_net_pay_is_a_duplicate(self, client):
        add(client)
        assert client.post(URL, json=payslip(employer="made up widgets ltd", gross_pay=1)).status_code == 409
        other = add(client, net_pay=100)  # e.g. a separate bonus payslip
        assert client.put(f"{URL}{other['id']}", json=payslip()).status_code == 409

    def test_unknown_pension_account(self, client):
        assert client.post(URL, json=payslip(pension_account_id=99)).status_code == 400


class TestAddsUp:
    @pytest.mark.parametrize("changes, off", [
        ({}, 0),
        ({"net_pay": 2650}, -2.40),
        ({"gross_pay": 3420, "pension_before_gross": True}, 0),
        ({"income_tax": None}, -458.40),
    ])
    def test_gross_less_deductions_is_net(self, client, changes, off):
        assert add(client, **changes)["unexplained"] == pytest.approx(off)


class TestBankMatch:
    def test_no_transaction(self, client, money_in, pay_category):
        money_in(date(2026, 8, 20), 2652.40, pay_category)            # too early
        money_in(date(2026, 8, 28), 2652.40, is_income=False)         # money out
        money_in(date(2026, 8, 28), 900)                              # not pay
        assert add(client)["bank"] == {"status": "none", "difference": None, "transaction": None, "chosen": False}

    def test_exact_amount_matches_even_uncategorised(self, client, money_in, pay_category):
        money_in(date(2026, 8, 28), 2600, pay_category)
        right = money_in(date(2026, 8, 31), 2652.40)
        bank = add(client)["bank"]
        assert (bank["status"], bank["transaction"]["id"], bank["difference"]) == ("matched", right.id, 0)

    def test_amount_differs(self, client, money_in, pay_category):
        money_in(date(2026, 8, 27), 900, pay_category)
        money_in(date(2026, 8, 28), 2600, pay_category)
        bank = add(client)["bank"]
        assert (bank["status"], bank["difference"]) == ("differs", -52.40)

    def test_statement_imported_later_matches(self, client, money_in):
        assert add(client)["bank"]["status"] == "none"
        money_in(date(2026, 8, 28), 2652.40)
        assert listed(client)["payslips"][0]["bank"]["status"] == "matched"

    def test_each_transaction_pays_one_payslip(self, client, money_in, pay_category):
        first = money_in(date(2026, 8, 7), 500, pay_category)
        second = money_in(date(2026, 8, 11), 500, pay_category)
        add(client, pay_date="2026-08-07", net_pay=500)
        add(client, pay_date="2026-08-10", net_pay=500)
        add(client, pay_date="2026-08-09", net_pay=510)
        got = {p["pay_date"]: (p["bank"]["transaction"] or {}).get("id") for p in listed(client)["payslips"]}
        assert got == {"2026-08-07": first.id, "2026-08-10": second.id, "2026-08-09": None}

    def test_picking_a_transaction(self, client, money_in):
        saved = add(client)
        far = money_in(date(2026, 9, 14), 2600)
        out = money_in(date(2026, 8, 28), 50, is_income=False)
        assert [t["id"] for t in client.get(f"{URL}{saved['id']}/transactions").json()] == [far.id]
        pick = f"{URL}{saved['id']}/transaction"
        bank = client.put(pick, json={"transaction_id": far.id}).json()["bank"]
        assert (bank["status"], bank["chosen"]) == ("differs", True)
        assert client.put(pick, json={"transaction_id": out.id}).status_code == 400
        assert client.put(pick, json={"transaction_id": 999}).status_code == 404
        other = add(client, net_pay=1)
        assert client.put(f"{URL}{other['id']}/transaction", json={"transaction_id": far.id}).status_code == 409
        assert client.put(pick, json={"transaction_id": None}).json()["bank"]["status"] == "none"

    @pytest.mark.parametrize("bulk", [True, False])
    def test_deleting_the_picked_transaction_clears_it(self, client, db_session, money_in, bulk):
        saved = add(client)
        e = money_in(date(2026, 8, 28), 2600)
        client.put(f"{URL}{saved['id']}/transaction", json={"transaction_id": e.id})
        if bulk:
            r = client.post("/api/v1/expenses/bulk-delete", json={"expense_ids": [e.id]})
        else:
            r = client.delete(f"/api/v1/expenses/{e.id}")
        assert r.status_code < 300
        db_session.expire_all()
        money_in(date(2026, 1, 1), 5)  # may reuse the id
        assert listed(client)["payslips"][0]["bank"]["status"] == "none"


class TestTotals:
    def test_tax_year_starts_on_6_april(self):
        assert tax_year(date(2026, 4, 5)) == "2025/26"
        assert tax_year(date(2026, 4, 6)) == "2026/27"
        assert tax_year(date(1999, 12, 31)) == "1999/00"

    def test_by_tax_year_and_overall(self, client):
        add(client, pay_date="2026-04-05")
        add(client, pay_date="2026-04-06", pension_employee=None)
        add(client, pay_date="2026-08-28")
        body = listed(client)
        assert [(y["tax_year"], y["count"], y["pension_employee"]) for y in body["tax_years"]] == [
            ("2026/27", 2, 180), ("2025/26", 1, 180)]
        total = body["total"]
        assert (total["count"], total["income_tax"], total["national_insurance"]) == (3, 1375.2, 612.48)
        assert (total["pension_employer"], total["other_deductions"]) == (324, 315.12)


class TestInvestments:
    @pytest.fixture
    def pension(self, client):
        account = client.post("/api/v1/investments/accounts/", json={"name": "Pension", "kind": "investments"}).json()
        for day, balance in (("2026-07-31", 1000), ("2026-08-31", 1300)):
            r = client.put(f"/api/v1/investments/balances/{day}",
                           json={"balances": [{"account_id": account["id"], "balance": balance}]})
            assert r.status_code < 300, r.text
        return account["id"]

    def test_pension_counts_as_money_put_in_not_growth(self, client, pension, money_in):
        money_in(date(2026, 8, 28), 2652.40)
        before = client.get(SUMMARY).json()["history"][-1]
        assert (before["contributed"], before["growth"]) == (0, 300)
        add(client, pension_account_id=pension)
        body = client.get(SUMMARY).json()
        after = body["history"][-1]
        assert (after["contributed"], after["growth"], after["total"]) == (288, 12, 1300)
        assert after["contributed_by_account"] == {str(pension): 288}
        assert body["contributions"]["by_month"][-1] == {"month": "2026-08", "investing": 288, "saving": 0}

    def test_waits_for_the_pensions_next_balance(self, client, pension):
        """Other accounts' dates in between don't show the contribution as a loss."""
        other = client.post("/api/v1/investments/accounts/", json={"name": "ISA", "kind": "investments"}).json()["id"]
        for day in ("2026-08-31", "2026-09-30", "2026-10-31"):
            balances = [{"account_id": other, "balance": 100}]
            if day == "2026-10-31":
                balances.append({"account_id": pension, "balance": 1900})
            client.put(f"/api/v1/investments/balances/{day}", json={"balances": balances})
        add(client, pay_date="2026-09-28", pension_account_id=pension)
        add(client, pay_date="2026-10-28", pension_account_id=pension)
        add(client, pay_date="2026-11-28", pension_account_id=pension)  # no balance since
        got = {p["date"]: (p["contributed"], p["growth"]) for p in client.get(SUMMARY).json()["history"]}
        assert got["2026-09-30"] == (0, 0)
        assert got["2026-10-31"] == (576, 24)

    def test_listed_with_deposits(self, client, pension):
        add(client, pension_account_id=pension)
        body = client.get("/api/v1/investments/transactions").json()
        row = body["transactions"][0]
        assert (row["source"], row["amount"], row["linked_account_id"], row["is_income"]) == ("payslip", 288, pension, False)
        assert (body["count"], body["deposits"], body["unlinked"]) == (1, 288, 0)
        assert client.get("/api/v1/investments/transactions?start_date=2026-09-01").json()["count"] == 0

    def test_not_counted_without_an_account_or_after_its_deleted(self, client, db_session, pension):
        add(client)
        assert client.get("/api/v1/investments/transactions").json()["count"] == 0
        saved = add(client, net_pay=2000, pension_account_id=pension)
        client.delete(f"/api/v1/investments/accounts/{pension}")
        db_session.expire_all()
        got = {p["id"]: p["pension_account_id"] for p in listed(client)["payslips"]}
        assert got[saved["id"]] is None

    def test_first_balance_of_a_pension_paid_from_salary(self, client, pension):
        """What payslips paid in before the first balance is money put in; the rest was there already."""
        new = client.post("/api/v1/investments/accounts/", json={"name": "New pension", "kind": "investments"}).json()["id"]
        add(client, pension_account_id=new)
        client.put("/api/v1/investments/balances/2026-08-31",
                   json={"balances": [{"account_id": new, "balance": 5000}]})
        last = client.get(SUMMARY).json()["history"][-1]
        assert (last["contributed"], last["added"], last["growth"]) == (288, 4712, 300)
