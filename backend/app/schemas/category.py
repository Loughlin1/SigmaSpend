# app/schemas/category.py
from datetime import date
from pydantic import BaseModel, Field
from typing import List, Optional, Literal

BUCKET_VALUES = Literal['50_needs', '30_wants', '20_savings']

class CategoryBase(BaseModel):
    name: str
    icon: Optional[str] = None
    parent_id: Optional[int] = None

class CategoryCreate(CategoryBase):
    pass

class CategoryUpdate(BaseModel):
    """All three are saved as sent: leaving out `icon` or `parent_id` clears it."""
    name: str = Field(max_length=80)
    icon: Optional[str] = Field(default=None, max_length=16)
    parent_id: Optional[int] = None

class CategoryUsage(BaseModel):
    """What deleting a category would affect, its subcategories included."""
    transactions: int
    rules: int
    budgets: int
    subcategories: int
    # Settings that count this category: any of 'pay', 'investing', 'saving', 'interest'
    counted_as: List[str] = []

class CategoryTransaction(BaseModel):
    """A transaction filed in a category or its subcategories."""
    id: int
    date: date
    description: str
    amount: float  # only the parts filed here, when it's split
    is_income: bool
    is_part: bool  # a split transaction, of which `amount` is this category's share
    category_name: str

class CategoryBucketUpdate(BaseModel):
    bucket: Optional[BUCKET_VALUES] = None

# Forward reference declaration for nesting subcategories
class CategoryResponse(CategoryBase):
    id: int
    bucket: Optional[str] = None
    subcategories: List['CategoryResponse'] = []

    class Config:
        from_attributes = True
