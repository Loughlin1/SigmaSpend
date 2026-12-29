from typing import List, Optional

from pydantic import BaseModel, ConfigDict, Field


class FlagOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    kind: str  # "duplicate", "amount" or "category"
    reason: str
    other_id: Optional[int] = None
    suggested_category_id: Optional[int] = None


class CheckSummary(BaseModel):
    flagged: int  # transactions with something worth checking


class CheckResult(CheckSummary):
    categories_checked: bool  # false when there's too little to learn from


class FlagIds(BaseModel):
    flag_ids: List[int] = Field(min_length=1, max_length=500)


class FlagsChanged(BaseModel):
    updated: int
