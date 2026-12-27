"""The sample payslips add up, match the sample salary, and pay into the sample pension."""
from app.database.dev_seeder import seed_dev_data
from app.services.investment import InvestmentService
from app.services.payslip import PayslipService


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
