# app/services/ml/misfiled.py
"""Finds transactions the classifier is confident belong in another category. Each is judged
by a model that never saw it, so a mistake can't vouch for itself."""
import random
from dataclasses import dataclass
from typing import Dict, List, Optional, Sequence, Set

from app.services.ml.classifier import CategoryClassifier, NotEnoughDataError
from app.services.ml.dataset import Example
from app.services.progress import Report, no_report, part_of

SURE_FROM = 0.9
PARTS = 4


@dataclass(frozen=True)
class MisfiledFound:
    expense_id: int
    category_id: int
    confidence: float


def find_misfiled(examples: Sequence[Example], targets: Set[int], parents: Dict[int, Optional[int]],
                  parts: int = PARTS, report: Report = no_report) -> List[MisfiledFound]:
    """Check the examples in `targets`, `parts` groups at a time, each against a model taught
    by everything else. `parents` maps a category to its parent: filing under a parent instead of
    its subcategory (or the other way round) isn't a mistake. Raises NotEnoughDataError."""
    chosen = [e for e in examples if e.id in targets]
    if not chosen:
        raise NotEnoughDataError("There are no categorised transactions to check.")
    # Mixed up, but the same way each time: regular payments could otherwise line up with the
    # groups and hide a whole merchant from the model that judges it.
    random.Random(0).shuffle(chosen)
    found = []
    for part in range(parts):
        held_out = chosen[part::parts]
        if not held_out:
            continue
        ids = {e.id for e in held_out}
        classifier = CategoryClassifier().fit([e for e in examples if e.id not in ids],
                                              part_of(report, part / parts, (part + 1) / parts))
        if not classifier.is_calibrated:
            raise NotEnoughDataError("There's too little data to know how sure to be.")
        for e, p in zip(held_out, classifier.predict(held_out)):
            related = parents.get(p.category_id) == e.category_id or parents.get(e.category_id) == p.category_id
            if p.category_id != e.category_id and not related and p.confidence >= SURE_FROM:
                found.append(MisfiledFound(e.id, p.category_id, p.confidence))
    return found
