# app/services/progress.py
"""How far a statement import has got, so the import pop-up can show a bar for each stage.

Kept in memory and only while the import runs. It holds stage names and percentages, nothing
from the statement. Slow steps take a `report` function and call it with how much is done, 0 to 1."""
from contextlib import contextmanager
from typing import Callable, Dict, Iterator, List, Optional

Report = Callable[[float], None]

READ, SUGGEST, CHECK = "read", "suggest", "check"
STAGES = (READ, SUGGEST, CHECK)

WAITING, RUNNING, DONE, SKIPPED = "waiting", "running", "done", "skipped"


def no_report(done: float) -> None:
    """For callers that don't show progress."""


def part_of(report: Report, start: float, end: float) -> Report:
    """Report one step of a longer job, which takes it from `start` to `end`."""
    return lambda done: report(start + (end - start) * done)


class ImportProgress:
    def __init__(self) -> None:
        self._stages = {key: {"status": WAITING, "percent": 0} for key in STAGES}

    @contextmanager
    def stage(self, key: str) -> Iterator[Report]:
        """Run a stage, giving it the function to report with."""
        stage = self._stages[key]

        def report(done: float) -> None:
            # Never goes backwards, and only finishing makes it 100.
            stage["percent"] = max(stage["percent"], min(int(done * 100), 99))

        stage["status"] = RUNNING
        yield report
        stage.update(status=DONE, percent=100)

    def skip(self, key: str) -> None:
        self._stages[key]["status"] = SKIPPED

    def snapshot(self) -> List[dict]:
        return [{"key": key, **stage} for key, stage in self._stages.items()]


_running: Dict[str, ImportProgress] = {}


@contextmanager
def track_import(progress_id: Optional[str]) -> Iterator[ImportProgress]:
    """Progress for one import, which `import_stages` can look up by its id until it ends."""
    progress = ImportProgress()
    if progress_id:
        _running[progress_id] = progress
    try:
        yield progress
    finally:
        if progress_id:
            _running.pop(progress_id, None)


def import_stages(progress_id: str) -> List[dict]:
    """Empty when no import with this id is running: it hasn't started, or has just finished."""
    progress = _running.get(progress_id)
    return progress.snapshot() if progress else []
