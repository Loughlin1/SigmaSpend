from typing import List

from pydantic import BaseModel, ConfigDict, Field


class SuggestionOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    category_id: int
    confidence: float


class SuggestionSummary(BaseModel):
    pending: int  # uncategorised transactions with a suggestion
    confident: int  # of those, how many are at least `confident_from`
    uncategorised: int
    confident_from: float


class SuggestionPick(BaseModel):
    expense_id: int
    category_id: int  # the suggestion that was on screen


class SuggestionAccept(BaseModel):
    items: List[SuggestionPick] = Field(min_length=1, max_length=500)


class SuggestionIds(BaseModel):
    expense_ids: List[int] = Field(min_length=1, max_length=500)


class SuggestionsChanged(BaseModel):
    updated: int
