from datetime import date, datetime
from typing import Optional

from pydantic import BaseModel, computed_field, condecimal


class PayPeriodUpdate(BaseModel):
    """Pay from a month onward. Fields left out are kept (or, for a new period,
    carried over from the pay in effect before it)."""
    monthly_net_income: Optional[condecimal(max_digits=10, decimal_places=2, ge=0)] = None
    monthly_gross_income: Optional[condecimal(max_digits=10, decimal_places=2, ge=0)] = None
    monthly_hours: Optional[condecimal(max_digits=6, decimal_places=2, gt=0, le=744)] = None


class PayPeriodResponse(BaseModel):
    id: int
    effective_from: date
    monthly_net_income: float
    monthly_gross_income: Optional[float] = None
    monthly_hours: Optional[float] = None
    updated_at: Optional[datetime] = None

    @computed_field
    @property
    def month(self) -> str:
        """The first month this pay applies to, as YYYY-MM."""
        return self.effective_from.strftime("%Y-%m")

    model_config = {"from_attributes": True}
