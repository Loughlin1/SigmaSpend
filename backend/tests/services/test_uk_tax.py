"""UK tax sums, against examples worked out by hand from the GOV.UK rates. All figures are made up
or are GOV.UK's own examples."""
from decimal import Decimal as D

import pytest

from app.services.uk_tax import YearIncome, after_allowance, estimate


def tax(year, **income):
    paid = income.pop("tax_paid", 0)
    lists = {k: [D(str(g)) for g in income.pop(k, [])] for k in ("gains", "early_gains")}
    return estimate(year, YearIncome(tax_paid=D(str(paid)), **lists, **{k: D(str(v)) for k, v in income.items()}))


class TestIncomeTax:
    @pytest.mark.parametrize("year, pay, expected", [
        (2026, 12_570, "0.00"), (2026, 50_270, "7540.00"), (2026, 60_000, "11432.00"),
        (2026, 110_000, "33432.00"),  # the allowance is down to 7,570
        (2025, 150_000, "53703.00"),  # no allowance; 45% above 125,140
        (2022, 160_000, "56960.00"),  # 45% only started at 150,000 then
    ])
    def test_on_pay(self, year, pay, expected):
        assert tax(year, pay=pay)["income_tax"] == D(expected)

    def test_owed_is_what_paye_did_not_collect(self):
        # Interest takes this into the higher rate: £500 tax-free, then £700 at 40%.
        r = tax(2026, pay=50_000, interest=1_200, tax_paid=7_486)
        assert (r["income_tax"], r["owed"]) == (D("7766.00"), D("280.00"))
        assert tax(2026, pay=50_000, tax_paid=7_600)["owed"] == D("-114.00")

    def test_years_without_known_rates(self):
        assert tax(2020, pay=50_000) is None
        assert tax(2030, pay=50_000) is None


class TestInterestAndDividends:
    def test_starting_rate_from_gov_uk(self):
        # £16,000 of wages leaves £1,570 of the starting rate, plus the £1,000 allowance.
        assert tax(2026, pay=16_000, interest=2_570)["income_tax"] == D("686.00")
        assert tax(2026, pay=16_000, interest=2_670)["income_tax"] == D("706.00")

    def test_additional_rate_has_no_savings_allowance(self):
        assert tax(2025, pay=150_000, interest=100)["income_tax"] == D("53748.00")

    def test_dividend_example_from_gov_uk(self):
        assert tax(2026, pay=29_570, dividends=3_000)["income_tax"] == D("3668.75")

    def test_dividend_rates_by_year(self):
        assert tax(2021, pay=30_000, dividends=3_000)["income_tax"] == D("3561.00")
        assert tax(2023, pay=30_000, dividends=3_000)["income_tax"] == D("3661.00")

    def test_personal_allowance_goes_where_it_saves_most(self):
        # £12,000 of it on interest, leaving £6,000 at 0%, and the other £570 on dividends.
        assert tax(2026, interest=18_000, dividends=10_000)["income_tax"] == D("959.98")


def test_trading_and_property_allowance():
    assert after_allowance(D(900), D(0)) == 0
    assert after_allowance(D(1500), D(0)) == 500
    assert after_allowance(D(1500), D(1200)) == 300
    assert after_allowance(D(1500), D(2000)) == 0
    r = tax(2026, pay=30_000, self_employment=1_500, rental=3_000, rental_expenses=1_400)
    assert r["total_income"] == 32_100


class TestCapitalGains:
    def test_exempt_amount_and_rates(self):
        assert tax(2026, pay=60_000, gains=[3_000])["gains_tax"] == 0
        assert tax(2026, pay=60_000, gains=[5_000])["gains_tax"] == D("480.00")
        # £1,000 of the basic rate band is left: that much at 18%, the other £1,000 at 24%.
        assert tax(2026, pay=49_270, gains=[5_000])["gains_tax"] == D("420.00")
        assert tax(2023, pay=60_000, gains=[8_000])["gains_tax"] == D("400.00")

    def test_losses_come_off_first(self):
        assert tax(2026, pay=60_000, gains=[8_000, -3_000])["gains_tax"] == D("480.00")
        assert tax(2026, pay=60_000, gains=[-3_000])["gains_tax"] == 0

    def test_two_rates_in_2024(self):
        # The exempt amount and losses come off the later, higher-taxed gains.
        r = tax(2024, pay=60_000, gains=[10_000], early_gains=[10_000, -2_000])
        assert r["gains_tax"] == D("3200.00")
        r = tax(2024, pay=12_570, gains=[10_000], early_gains=[10_000])
        assert r["gains_tax"] == D("2260.00")
