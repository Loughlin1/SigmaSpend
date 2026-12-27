"""The sample payslips add up, match the sample salary, and pay into the sample pension;
the sample tax year has something in every table."""
from datetime import date

from app.database.dev_seeder import seed_dev_data
from app.services.investment import InvestmentService
from app.services.payslip import PayslipService
from app.services.tax import TaxService


def test_sample_payslips(db_session):
    for _ in range(2):
        seed_dev_data(db_session)
        db_session.commit()
    body = PayslipService.list_all(db_session)
    assert len(body["payslips"]) == 9
    assert {p["unexplained"] for p in body["payslips"]} == {0}
    assert {p["pay_date"].month: p["bank"]["status"] for p in body["payslips"]} == {
        **{m: "matched" for m in range(1, 10)}, 6: "differs"}
    assert [y["tax_year"] for y in body["tax_years"]] == ["2026/27", "2025/26"]


def test_pension_growth_leaves_out_contributions(db_session):
    seed_dev_data(db_session)
    db_session.commit()
    accounts = InvestmentService.list_accounts(db_session)
    pension = next(a.id for a in accounts if a.name == "Workplace pension")
    history = InvestmentService.history(db_session, accounts)
    put_in = sum(p["contributed_by_account"].get(pension, 0) for p in history[1:])
    assert put_in == 6 * 432 + 3 * 472
    change = history[-1]["by_account"][pension] - history[0]["by_account"][pension]
    assert 0 < change - put_in < 1000


def test_sample_tax_year(db_session):
    for _ in range(2):
        seed_dev_data(db_session)
        db_session.commit()
    body = TaxService.year(db_session, 2026, today=date(2026, 9, 30))
    assert len(body["pay"]) == 5 and not any(p["taxable_worked_out"] for p in body["pay"])
    assert [float(r["amount"]) for r in body["interest"]] == [27.3, 310]
    assert len(body["entries"]) == 2 and len(body["gains"]) == 1
    assert body["estimate"]["gains_tax"] == 0  # made in an ISA
