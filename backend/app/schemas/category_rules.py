# app/schemas/category_rules.py
from pydantic import BaseModel, Field
from typing import Optional, List

class CategoryMinResponse(BaseModel):
    id: int
    name: str
    icon: Optional[str] = "📁"

    class Config:
        from_attributes = True


class CategoryRuleBase(BaseModel):
    keyword: str = Field(..., description="The substring search keyword, e.g., 'Starbucks'")
    match_field: str = Field("description", description="Must be either 'description' or 'notes'")


class CategoryRuleCreate(BaseModel):
    keyword: str
    match_field: str
    category_id: int
    # Also file existing uncategorised transactions the rule matches. Categorised ones
    # are never changed: they may have been sorted by hand.
    apply_to_uncategorised: bool = False


class CategoryRuleUpdate(BaseModel):
    keyword: str
    match_field: str
    category_id: int


class CategoryRuleResponse(CategoryRuleBase):
    id: int
    category_id: int
    
    category: Optional[CategoryMinResponse] = None
    applied_count: int = 0

    class Config:
        from_attributes = True


class RulePreviewExample(BaseModel):
    id: int
    date: str
    description: str
    category_name: Optional[str] = None


class RulePreviewResponse(BaseModel):
    keyword: str
    match_count: int
    uncategorised_count: int
    same_category_count: int
    other_category_count: int
    duplicate: bool
    examples: List[RulePreviewExample]


class PaginatedCategoryRuleResponse(BaseModel):
    items: List[CategoryRuleResponse]
    total: int
    page: int
    page_size: int
    pages: int