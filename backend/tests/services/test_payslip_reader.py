"""Reading payslip PDFs. Every payslip here is made up (see tests/payslip_pdfs.py)."""
from datetime import date
from decimal import Decimal as D

import pytest

from app.exceptions import BadRequestError
from app.services.payslip_reader import FIELDS, PasswordNeeded, read_payslip
from tests.payslip_pdfs import (
    make_pdf, period_and_ytd_columns, right, rows, side_by_side, values_under_labels,
)


def values(reading):
    return {k: f["value"] for k, f in reading.fields.items()}


def test_payments_and_deductions_side_by_side():
    r = read_payslip(make_pdf(side_by_side()))
    assert values(r) == {
        "employer": "Made Up Widgets Ltd", "pay_date": date(2026, 8, 28), "period": "Period 5",
        "gross_pay": D("3600.00"), "income_tax": D("458.40"), "national_insurance": D("204.16"),
        "pension_employee": D("180.00"), "pension_employer": D("108.00"), "net_pay": D("2652.40"),
        "taxable_pay": D("3420.00"), "tax_code": "1257L", "ni_code": None,
    }
    assert {k for k, f in r.fields.items() if f["status"] != "read"} == {"ni_code"}
    assert r.deductions == [{"name": "Student Loan Plan 2", "amount": D("105.04")}]
    assert r.pension_before_gross is False


def test_this_period_and_year_to_date_columns():
    r = read_payslip(make_pdf(period_and_ytd_columns()))
    assert values(r) == {
        "employer": "Imaginary Foods PLC", "pay_date": date(2026, 9, 30), "period": "September 2026",
        "gross_pay": D("3800.00"), "income_tax": D("550.10"), "national_insurance": D("220.12"),
        "pension_employee": D("200.00"), "pension_employer": D("240.00"), "net_pay": D("2989.78"),
        "taxable_pay": None, "tax_code": None, "ni_code": None,
    }
    assert r.deductions == [{"name": "Cycle to work", "amount": D("40.00")}]
    assert r.pension_before_gross is True  # gross is already less the pension


def test_amounts_under_their_labels():
    r = read_payslip(make_pdf(values_under_labels()))
    v = values(r)
    assert (v["employer"], v["pay_date"]) == ("Pretend Partners LLP", date(2026, 7, 31))
    assert (v["gross_pay"], v["income_tax"], v["national_insurance"], v["net_pay"]) == (
        D("2000.00"), D("190.50"), D("76.10"), D("1733.40"))
    assert r.fields["pension_employee"] == {"value": None, "status": "missing"}


def test_two_amounts_with_no_headings_is_unclear_not_guessed():
    r = read_payslip(make_pdf(rows(40, (300, 450), 60, [("PAYE Tax", "450.00", "2,700.00"), ("Net Pay", "2,000.00")])))
    assert r.fields["income_tax"] == {"value": None, "status": "unclear", "options": [
        {"value": D("450.00"), "label": "PAYE Tax", "to_date": False},
        {"value": D("2700.00"), "label": "PAYE Tax", "to_date": False}]}
    assert r.fields["net_pay"]["value"] == D("2000.00")


def test_only_a_year_to_date_amount_is_unclear():
    items = [(40, 50, "Description"), right(300, 50, "This period"), right(450, 50, "YTD"),
             (40, 66, "Pension"), right(450, 66, "900.00")]
    assert read_payslip(make_pdf(items)).fields["pension_employee"] == {"value": None, "status": "unclear", "options": [
        {"value": D("900.00"), "label": "Pension", "to_date": True}]}


def test_unclear_options_name_their_labels_and_mark_year_to_date():
    items = [(40, 50, "Description"), right(300, 50, "This period"), right(450, 50, "YTD"),
             *rows(40, (300, 450), 66, [("PAYE Tax", "-450.00", "-2,700.00"), ("Tax adjustment", "-20.00", ""),
                                        ("NIC", "-200.00", "-1,200.00")])]
    r = read_payslip(make_pdf(items))
    # Every deduction is printed as a minus here, so the choices are turned round too.
    assert [(o["value"], o["label"], o["to_date"]) for o in r.fields["income_tax"]["options"]] == [
        (D("450.00"), "PAYE Tax", False), (D("20.00"), "Tax adjustment", False), (D("2700.00"), "PAYE Tax", True)]
    assert r.fields["national_insurance"] == {"value": D("200.00"), "status": "read"}


def test_different_amounts_for_one_figure_are_unclear():
    r = read_payslip(make_pdf(rows(40, (300,), 60, [("Pension", "100.00"), ("AVC", "50.00")])))
    assert r.fields["pension_employee"]["status"] == "unclear"


def test_unclear_deduction_keeps_its_name_without_an_amount():
    r = read_payslip(make_pdf(rows(40, (300, 450), 60, [("Student Loan", "10.00", "60.00")])))
    assert r.deductions[0]["name"] == "Student Loan" and r.deductions[0]["amount"] is None
    assert [o["value"] for o in r.deductions[0]["options"]] == [D("10.00"), D("60.00")]


def test_deductions_printed_as_minuses():
    r = read_payslip(make_pdf([(40, 50, "Deductions"), *rows(40, (300,), 66, [
        ("Tax", "-100.00"), ("NI", "(50.00)"), ("Pension", "-20.00"), ("Union subs", "5.00-")])]))
    v = values(r)
    assert (v["income_tax"], v["national_insurance"], v["pension_employee"]) == (D("100"), D("50"), D("20"))
    assert r.deductions == [{"name": "Union subs", "amount": D("5.00")}]


@pytest.mark.parametrize("field, labels", [
    ("income_tax", [
        "PAYE tax", "PAYE", "P.A.Y.E. Tax", "PAYE Income Tax", "Tax (PAYE)", "PAYE Tax - 1257L", "Total PAYE Tax",
        "Less PAYE tax", "Employee PAYE tax", "PAYE tax this period", "PAYE Tax Month 5", "Tax paid", "Tax"]),
    ("national_insurance", [
        "NIC", "NICs", "NIC's", "N.I.C.", "N.I.", "NIC A", "Employee NIC", "Employees' NIC", "EE's NIC", "NIC (EE)",
        "Class 1 NIC", "Primary NIC", "Total NIC", "NI Table A", "NIC Category A", "National Insurance Contributions",
        "Nat. Ins.", "NI Contributions"]),
])
@pytest.mark.parametrize("heading", ["Deductions", None])
def test_uk_names_for_tax_and_national_insurance(field, labels, heading):
    """PAYE tax is income tax and NIC is National Insurance, however they're printed."""
    for label in labels:
        top = [(40, 50, heading)] if heading else []
        r = read_payslip(make_pdf([*top, *rows(40, (300,), 66, [(label, "123.45")])]))
        assert (values(r)[field], r.deductions) == (D("123.45"), []), label


def test_other_labels_mentioning_tax_or_ni_are_left_alone():
    for label in ["Employer NIC", "Employers' NIC", "NIC (ER)", "Secondary NIC", "Earnings for NIC", "NICable pay",
                  "NIC-able Gross", "NIC to date", "PAYE tax YTD", "PAYE Reference", "Tax Code", "Taxable pay",
                  "Gross for PAYE tax", "PAYE & NIC", "Total Tax and NI"]:
        r = read_payslip(make_pdf([(40, 50, "Deductions"), *rows(40, (300,), 66, [(label, "123.45")])]))
        v = values(r)
        assert (v["income_tax"], v["national_insurance"], r.deductions) == (None, None, []), label


def test_employee_nic_wins_over_a_total():
    r = read_payslip(make_pdf(rows(40, (300,), 60, [
        ("Employee NIC", "200.00"), ("Employer NIC", "450.00"), ("Total NIC", "650.00")])))
    assert values(r)["national_insurance"] == D("200.00")


def test_tax_refund_stays_negative():
    r = read_payslip(make_pdf(rows(40, (300,), 60, [("Tax this period", "-80.00"), ("NI", "50.00")])))
    assert (values(r)["income_tax"], values(r)["national_insurance"]) == (D("-80.00"), D("50.00"))


@pytest.mark.parametrize("text, expected", [
    ("28/08/2026", date(2026, 8, 28)), ("28.08.26", date(2026, 8, 28)), ("2026-08-28", date(2026, 8, 28)),
    ("28th August 2026", date(2026, 8, 28)), ("28 Aug 2026", date(2026, 8, 28)), ("31/02/2026", None),
    ("August", None),
])
def test_pay_dates(text, expected):
    r = read_payslip(make_pdf([(40, 40, "Pay Date:"), (160, 40, text)]))
    assert values(r)["pay_date"] == expected


def test_locked_pdf_needs_its_password():
    pdf = make_pdf(side_by_side(), password="made-up")
    for wrong in (None, "nope"):
        with pytest.raises(PasswordNeeded):
            read_payslip(pdf, wrong)
    assert values(read_payslip(pdf, "made-up"))["net_pay"] == D("2652.40")


def test_a_scan_has_no_text_and_nothing_is_read():
    r = read_payslip(make_pdf([]))
    assert r.has_text is False
    assert r.fields == {k: {"value": None, "status": "missing"} for k in FIELDS}


def test_not_a_pdf():
    with pytest.raises(BadRequestError):
        read_payslip(b"hello")


@pytest.mark.parametrize("label", ["Taxable Pay", "Taxable Gross Pay", "Total Taxable Pay", "Gross for Tax",
                                   "PAYE Taxable Pay", "Taxable pay this period", "Pay subject to tax"])
def test_taxable_pay_labels(label):
    r = read_payslip(make_pdf(rows(40, (300,), 60, [(label, "3,420.00"), ("PAYE tax", "458.40")])))
    assert (values(r)["taxable_pay"], values(r)["income_tax"]) == (D("3420.00"), D("458.40"))


@pytest.mark.parametrize("text, tax_code, ni_code", [
    ("Tax Code: 1257L", "1257L", None), ("PAYE Tax Code 1257l M1", "1257L M1", None), ("Tax Code K475", "K475", None),
    ("Tax code: S1257L W1/M1", "S1257L W1/M1", None), ("Tax Code: BR", "BR", None), ("Tax Code: 0T", "0T", None),
    ("NI Category: A", None, "A"), ("NI Table Letter C", None, "C"), ("NI Code: M", None, "M"),
    ("Tax Code: see notes", None, None), ("NI Category: unknown", None, None), ("NI Number: QQ123456C", None, None),
])
def test_tax_and_ni_codes(text, tax_code, ni_code):
    v = values(read_payslip(make_pdf([(40, 40, text)])))
    assert (v["tax_code"], v["ni_code"]) == (tax_code, ni_code)


def test_codes_printed_under_their_labels():
    v = values(read_payslip(make_pdf([(40, 40, "Tax Code"), (200, 40, "NI Category"), (40, 54, "1257L"), (200, 54, "A")])))
    assert (v["tax_code"], v["ni_code"]) == ("1257L", "A")
