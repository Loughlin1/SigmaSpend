from datetime import date, datetime
from typing import List, Optional

from pydantic import BaseModel, Field, condecimal, field_validator


class IncomeSettingsUpdate(BaseModel):
    """Partial update: only the fields sent are changed."""
    annual_return_pct: Optional[condecimal(max_digits=5, decimal_places=2, ge=-50, le=50)] = None
    birth_date: Optional[date] = None
    retirement_age: Optional[int] = Field(default=None, ge=16, le=100)
    pay_category_ids: Optional[List[int]] = Field(default=None, max_length=50)
    investment_category_ids: Optional[List[int]] = Field(default=None, max_length=50)
    savings_category_ids: Optional[List[int]] = Field(default=None, max_length=50)
    interest_category_ids: Optional[List[int]] = Field(default=None, max_length=50)
    savings_interest_pct: Optional[condecimal(max_digits=5, decimal_places=2, ge=0, le=25)] = None


class IncomeSettingsResponse(BaseModel):
    id: int
    annual_return_pct: float = 7.0
    birth_date: Optional[date] = None
    retirement_age: int = 67
    pay_category_ids: List[int] = []
    # None means never chosen (the Investments page then suggests categories).
    investment_category_ids: Optional[List[int]] = None
    savings_category_ids: Optional[List[int]] = None
    interest_category_ids: Optional[List[int]] = None
    savings_interest_pct: float = 0.0
    updated_at: Optional[datetime] = None

    @field_validator("pay_category_ids", mode="before")
    @classmethod
    def _none_is_empty(cls, v):
        return v or []

    model_config = {"from_attributes": True}
