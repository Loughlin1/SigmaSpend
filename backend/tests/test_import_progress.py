"""How far each stage of an import has got, as the import pop-up asks for it."""
import asyncio

import httpx
import pytest

from app.core.config import settings
from app.main import app
from app.services import progress as progress_module
from app.services.check import CheckService
from app.services.ingestion.parser import StatementParserService
from app.services.progress import CHECK, READ, SUGGEST, ImportProgress, import_stages, part_of, track_import
from app.services.suggestion import SuggestionService

UPLOAD = "/api/v1/upload/statement"
PROGRESS = "/api/v1/upload/progress"
ID = "import-12345"
CSV = b"Date,Description,Amount\n2024-01-01,Shop,-5.00\n2024-01-02,Cafe,-3.00\n"


def stages(progress_id=ID):
    return {s["key"]: (s["status"], s["percent"]) for s in import_stages(progress_id)}


def upload(client, account, content=CSV, progress_id=ID):
    return client.post(f"{UPLOAD}?account_id={account['id']}&progress_id={progress_id}",
                       files=[("files", ("s.csv", content, "text/csv"))])


class TestImportProgress:
    def test_a_stage_runs_from_waiting_to_done(self):
        p = ImportProgress()
        assert [s["status"] for s in p.snapshot()] == ["waiting"] * 3
        with p.stage(READ) as report:
            part_of(report, 0.5, 1)(0.5)
            assert p.snapshot()[0] == {"key": READ, "status": "running", "percent": 75}
            report(0.2)  # never goes backwards
            assert p.snapshot()[0]["percent"] == 75
            report(3)  # only finishing makes it 100
            assert p.snapshot()[0]["percent"] == 99
        assert p.snapshot()[0] == {"key": READ, "status": "done", "percent": 100}

    def test_forgotten_when_the_import_fails(self):
        with pytest.raises(RuntimeError):
            with track_import(ID):
                assert stages()
                raise RuntimeError
        assert import_stages(ID) == []


class TestUpload:
    def test_each_stage_in_turn(self, client, test_bank_account, monkeypatch):
        seen = {}

        def during(name, result):
            def run(*args):
                args[-1](0.5)
                seen[name] = stages()
                return result
            return staticmethod(run)
        monkeypatch.setattr(SuggestionService, "after_import", during(SUGGEST, 2))
        monkeypatch.setattr(CheckService, "after_import", during(CHECK, 1))

        summary = upload(client, test_bank_account).json()["summary"]
        assert (summary["added"], summary["suggested"], summary["flagged"]) == (2, 2, 1)
        assert seen[SUGGEST] == {READ: ("done", 100), SUGGEST: ("running", 50), CHECK: ("waiting", 0)}
        assert seen[CHECK] == {READ: ("done", 100), SUGGEST: ("done", 100), CHECK: ("running", 50)}
        assert progress_module._running == {}

    def test_nothing_new_skips_the_later_stages(self, client, test_bank_account, monkeypatch):
        upload(client, test_bank_account)
        skipped = []
        monkeypatch.setattr(ImportProgress, "skip", lambda self, key: skipped.append(key))
        upload(client, test_bank_account)
        assert skipped == [SUGGEST, CHECK]

    def test_works_without_an_id(self, client, test_bank_account):
        r = client.post(f"{UPLOAD}?account_id={test_bank_account['id']}",
                        files=[("files", ("s.csv", CSV, "text/csv"))])
        assert r.status_code == 201

    def test_refuses_an_odd_id(self, client, test_bank_account):
        assert upload(client, test_bank_account, progress_id="x").status_code == 422

    def test_unknown_import_has_no_stages(self, client):
        assert client.get(f"{PROGRESS}/nothing-here").json() == {"stages": []}

    def test_asking_is_not_logged(self, client, caplog):
        caplog.set_level("DEBUG", logger="sigmaspend")
        client.get(f"{PROGRESS}/{ID}")
        assert "upload/progress" not in caplog.text

    def test_answers_while_a_statement_is_being_read(self, client, test_bank_account, monkeypatch):
        """Reading must not hold up the server, or the bars would stand still until it ended."""
        import threading
        asked = threading.Event()
        read = StatementParserService.process_csv

        def slow_read(*args, report, **kwargs):
            report(0.4)
            assert asked.wait(5), "the server didn't answer while reading"
            return read(*args, report=report, **kwargs)
        monkeypatch.setattr(StatementParserService, "process_csv", slow_read)

        async def run():
            transport = httpx.ASGITransport(app=app)
            async with httpx.AsyncClient(transport=transport, base_url="http://test",
                                         headers={"X-API-Key": settings.API_KEY}) as http:
                importing = asyncio.create_task(http.post(
                    f"{UPLOAD}?account_id={test_bank_account['id']}&progress_id={ID}",
                    files=[("files", ("s.csv", CSV, "text/csv"))]))
                for _ in range(200):
                    found = (await http.get(f"{PROGRESS}/{ID}")).json()["stages"]
                    if found and found[0]["percent"] == 40:
                        break
                    await asyncio.sleep(0.01)
                asked.set()
                return found, await importing

        found, response = asyncio.run(run())
        assert found[0] == {"key": READ, "status": "running", "percent": 40}
        assert response.status_code == 201
