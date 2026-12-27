"""Nothing private that is sent to the API may end up in the log file. All data here is made up."""
import logging

import pytest

from app.core.logging_config import JsonFormatter
from app.models.category import Category
from app.models.category_rules import CategoryRule
from app.services.ingestion.parser import StatementParserService
from tests.payslip_pdfs import make_pdf

UPLOAD = "/api/v1/upload/statement"
ACCOUNTS = "/api/v1/accounts/"

CSV = b"""Date,Description,Amount
2024-01-01,ZEBRACORP LTD,-731.19
2024-01-02,QUOKKA CAFE,-8264.55
notadate-Q,WOMBAT TRAVEL,-55.77
2024-01-04,NARWHAL BOOKS,55x77
"""
PRIVATE = ("zebracorp", "quokka", "wombat", "narwhal", "731.19", "8264.55", "notadate", "55.77", "55x77")


@pytest.fixture
def logged(caplog):
    """Everything logged so far, exactly as the log file would hold it."""
    caplog.set_level(logging.DEBUG)
    formatter = JsonFormatter()
    return lambda: "\n".join(formatter.format(rec) for rec in caplog.records)


def upload(client, account, content, name="statement.csv", mime="text/csv"):
    return client.post(f"{UPLOAD}?account_id={account['id']}", files=[("files", (name, content, mime))])


def assert_private(text, words=PRIVATE):
    assert "/upload/statement" in text  # the request itself is still logged
    assert [w for w in words if w in text.lower()] == []


@pytest.fixture
def quokka_rule(db_session):
    category = Category(name="Eating Out", icon="🍔")
    db_session.add(category)
    db_session.flush()
    db_session.add(CategoryRule(keyword="quokka", match_field="description", category_id=category.id))
    db_session.flush()


class TestStatementUploads:
    def test_csv(self, client, test_bank_account, quokka_rule, logged):
        r = upload(client, test_bank_account, CSV)
        assert r.json()["summary"]["added"] == 2
        assert r.json()["summary"]["categorized"] == 1
        assert_private(logged())

    def test_csv_over_the_size_limit(self, client, test_bank_account, logged):
        rows = b"2024-01-05,QUOKKA CAFE,-8264.55\n" * 400
        assert upload(client, test_bank_account, CSV + rows).status_code == 201
        assert_private(logged())

    def test_csv_without_headings(self, client, test_bank_account, logged):
        """The first transaction sits where the headings should be."""
        upload(client, test_bank_account, CSV.split(b"\n", 1)[1])
        assert_private(logged())

    def test_wrong_file_type(self, client, test_bank_account, logged):
        assert upload(client, test_bank_account, CSV, name="statement.txt").status_code == 400
        assert_private(logged())

    def test_wrong_form_field(self, client, test_bank_account, logged):
        r = client.post(f"{UPLOAD}?account_id={test_bank_account['id']}", data={"files": CSV.decode()})
        assert r.status_code == 422
        assert_private(logged())

    def test_crash_part_way(self, client, test_bank_account, logged, monkeypatch):
        """Database errors quote the rows they failed on."""
        def fail(*args, **kwargs):
            raise RuntimeError("INSERT failed [parameters: ('ZEBRACORP LTD', 731.19)]")
        monkeypatch.setattr(StatementParserService, "process_csv", fail)
        with pytest.raises(RuntimeError):
            upload(client, test_bank_account, CSV)
        assert "RuntimeError" in logged()
        assert_private(logged())

    def test_pdf(self, client, logged):
        account = client.post(ACCOUNTS, json={
            "account_name": "Card", "bank_name": "Made Up Bank", "amount_style": "single_column",
            "invert_amounts": False,
            "mappings": {
                "date_column": "Date", "description_column": "Description", "amount_column": "Amount",
                "pdf_regex": r"^(\d{2} \w+)\s{2,}(.+?)\s{2,}(\S+)$",
            },
        }).json()
        pdf = make_pdf([
            (40, 60, "Statement 2024"),
            (40, 100, "01 January"), (150, 100, "ZEBRACORP LTD"), (400, 100, "731.19"),
            (150, 115, "WOMBAT TRAVEL"),
            (40, 130, "02 January"), (150, 130, "QUOKKA CAFE"), (400, 130, "8264.55CR"),
            (40, 145, "03 January"), (150, 145, "NARWHAL BOOKS"), (400, 145, "55x77"),
        ])
        r = upload(client, account, pdf, name="statement.pdf", mime="application/pdf")
        assert r.json()["summary"]["added"] == 2
        assert_private(logged())


class TestOtherBodies:
    @pytest.mark.parametrize("mime", ["text/plain", "text/csv", "application/octet-stream", None])
    def test_only_json_is_logged(self, client, logged, mime):
        client.post(ACCOUNTS, content=b'"ZEBRACORP 731.19"', headers={"Content-Type": mime} if mime else {})
        assert ACCOUNTS in logged()
        assert "ZEBRACORP" not in logged()

    def test_broken_json(self, client, logged):
        client.post(ACCOUNTS, content=b'{"description": "ZEBRACORP', headers={"Content-Type": "application/json"})
        assert ACCOUNTS in logged()
        assert "ZEBRACORP" not in logged()

    def test_oversized_json(self, client, logged):
        client.post(ACCOUNTS, json={"description": "ZEBRACORP", "padding": "x" * 9000})
        assert "original_bytes" in logged()
        assert "ZEBRACORP" not in logged()

    def test_sensitive_fields_inside_lists(self, client, logged):
        client.post(ACCOUNTS, json={
            "account_name": "Visible",
            "rows": [{"description": "ZEBRACORP", "amount": 731.19}, [{"balance": 8264.55}]],
        })
        text = logged()
        assert "Visible" in text
        assert not any(w in text for w in ("ZEBRACORP", "731.19", "8264.55"))

    def test_sensitive_fields_nested_very_deep(self, client, logged):
        body = {"amount": 731.19}
        for _ in range(20):
            body = {"inner": [body]}
        client.post(ACCOUNTS, json=body)
        assert "731.19" not in logged()

    def test_rejected_value_in_the_error_reply(self, client, sample_expense_data, logged):
        """A 422 reply lists each bad field with the value that was sent."""
        r = client.post("/api/v1/expenses/", json={**sample_expense_data, "amount": "731.19x"})
        assert r.status_code == 422
        assert "731.19x" not in logged()

    def test_ordinary_json_is_still_logged(self, client, test_bank_account, logged):
        client.put(f"{ACCOUNTS}{test_bank_account['id']}", json={"account_name": "Renamed"})
        assert "Renamed" in logged()
