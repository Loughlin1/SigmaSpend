# app/schemas/expense.py
import datetime
from typing import Optional, Dict, Any, List
from pydantic import BaseModel, ConfigDict, field_serializer, Field, model_validator

from app.schemas.check import FlagOut
from app.schemas.suggestion import SuggestionOut


class SplitIn(BaseModel):
    """One part of a transaction. `repays_id` is the purchase this part pays back."""
    model_config = ConfigDict(from_attributes=True)

    amount: float
    category_id: Optional[int] = None
    holiday_id: Optional[int] = None
    repays_id: Optional[int] = None


class LinkedExpense(BaseModel):
    """Enough of a transaction to name it at the other end of a payback link."""
    model_config = ConfigDict(from_attributes=True)

    id: int
    date: datetime.date
    description: str
    amount: float

    @field_serializer('date')
    def serialize_date(self, dt: datetime.date, _info) -> str:
        return dt.strftime("%d/%m/%Y")


class SplitResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    amount: float
    # A payback of an unsplit purchase follows that purchase's category and holiday.
    category_id: Optional[int] = Field(default=None, validation_alias="effective_category_id")
    category_path: str = "Uncategorized"
    holiday_id: Optional[int] = Field(default=None, validation_alias="effective_holiday_id")
    holiday_name: Optional[str] = None
    repays: Optional[LinkedExpense] = None


class PaybackResponse(BaseModel):
    """A part of another transaction that pays this one back."""
    model_config = ConfigDict(from_attributes=True)

    amount: float
    expense: LinkedExpense

class ExpenseBase(BaseModel):
    account_id: int
    date: datetime.date
    amount: float
    is_income: bool = False
    description: str
    notes: Optional[str] = None
    category_id: Optional[int] = None
    holiday_id: Optional[int] = None

    # Converts Python date objects directly to UK format strings for JSON payloads
    @field_serializer('date')
    def serialize_date(self, dt: datetime.date, _info) -> str:
        return dt.strftime("%d/%m/%Y")  # Outputs: "04/06/2026"

# Properties received via API on manual creation
class ExpenseCreate(ExpenseBase):
    # Parts that add up to the amount; they replace category_id and holiday_id.
    splits: Optional[List[SplitIn]] = None

class ExpenseUpdate(ExpenseBase):
    # Left out: the parts stay as they are. An empty list: no longer split.
    splits: Optional[List[SplitIn]] = None


# Properties returned to the React frontend client
class ExpenseResponse(ExpenseBase):
    id: int
    transaction_hash: str
    holiday_name: Optional[str] = None
    splits: List[SplitResponse] = []
    paid_back_by: List[PaybackResponse] = []
    flags: List[FlagOut] = []  # what the checks found worth a look
    suggestion: Optional[SuggestionOut] = None  # a category suggested for it, while it has none
    category_metadata: Dict[str, Any] = Field(
        default={
            "name": "Uncategorized",
            "is_subcategory": False,
            "parent_name": "Uncategorized",
            "full_path": "Uncategorized"
        }
    )

    class Config:
        from_attributes = True  # Allows Pydantic to read SQLAlchemy models natively
    
    @model_validator(mode="before")
    @classmethod
    def compute_category_metadata(cls, data: Any) -> Any:
        """
        Intercepts incoming SQLAlchemy model structures before validation 
        to compile nested category relationship hierarchies into flat dictionary items.
        """
        # 1. Standardize access because 'before' can receive an object or a dict
        category_rel = getattr(data, "category_rel", None)
        splits = getattr(data, "splits", None) or []
        if len(splits) == 1 and hasattr(splits[0], "effective_category"):
            category_rel = splits[0].effective_category  # a payback shows its purchase's category
        
        # 2. Establish fallback dictionary layout
        metadata = {
            "name": "Uncategorized",
            "is_subcategory": False,
            "parent_name": "Uncategorized",
            "full_path": "Uncategorized"
        }

        # 3. Traverse the self-referential tree if the database relationship exists
        if category_rel:
            if getattr(category_rel, "parent_id", None) is not None and getattr(category_rel, "parent", None):
                # Target is an active Subcategory
                metadata["name"] = category_rel.name
                metadata["is_subcategory"] = True
                metadata["parent_name"] = category_rel.parent.name
                metadata["full_path"] = f"{category_rel.parent.name} > {category_rel.name}"
            else:
                # Target is a standalone Parent Category
                metadata["name"] = category_rel.name
                metadata["is_subcategory"] = False
                metadata["parent_name"] = category_rel.name
                metadata["full_path"] = category_rel.name

        # 4. Bind metadata safely onto the object structure
        if hasattr(data, "__dict__"):
            data.__dict__["category_metadata"] = metadata
            holiday_rel = getattr(data, "holiday_rel", None)
            data.__dict__["holiday_name"] = holiday_rel.name if holiday_rel else None
        elif isinstance(data, dict):
            data["category_metadata"] = metadata

        return data

class PaginatedExpenseResponse(BaseModel):
    items: List[ExpenseResponse]
    total_count: int
    page: int
    limit: int
    # Money in and out across every row matching the filters, not just this page.
    total_income: float = 0.0
    total_expenses: float = 0.0
    # Matched transfers between your accounts, which those totals leave out.
    transfers_left_out: int = 0
    transfers_amount: float = 0.0

    class Config:
        from_attributes = True


class AnalyticalBreakdownResponse(BaseModel):
    period: str              # e.g., "2026-01" or "2026-Year"
    type: str                # "total", "category", or "subcategory"
    category_name: Optional[str] = None  # Name of the category/subcategory (None for type="total")
    parent_name: Optional[str] = None    # Direct bridge link for subcategories to group on the UI
    bucket: Optional[str] = None         # The category's own bucket (None for type="total")
    total_income: float
    total_expenses: float
    net: float
    total_saved: float = 0.0  # Put in to Savings-bucket categories, less what was taken out


class BulkCategoryUpdate(BaseModel):
    expense_ids: List[int]
    category_id: Optional[int] = None  # None/null means "Uncategorized"


class BulkDeleteRequest(BaseModel):
    expense_ids: List[int]


class BulkTypeUpdate(BaseModel):
    expense_ids: List[int]
    is_income: bool


class BulkReclassifyRequest(BaseModel):
    expense_ids: List[int]


class BulkHolidayAssign(BaseModel):
    expense_ids: List[int]
    holiday_id: Optional[int] = None  # None = unlink