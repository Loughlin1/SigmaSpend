from typing import List, Optional
from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.api import deps
from app.schemas.category import (
    CategoryCreate, CategoryUpdate, CategoryUsage, CategoryTransaction, CategoryResponse, CategoryBucketUpdate,
)
from app.services.category import CategoryService

import logging
logger = logging.getLogger("sigmaspend")

router = APIRouter()


@router.get("/", response_model=List[CategoryResponse])
def read_categories(db: Session = Depends(deps.get_db)):
    logger.info("Fetching all root categories")
    return CategoryService.list_root(db)


@router.post("/", response_model=CategoryResponse, status_code=201)
def create_category(category_in: CategoryCreate, db: Session = Depends(deps.get_db)):
    normalized_name = category_in.name.strip().title()
    return CategoryService.create(db, normalized_name, category_in.parent_id)


@router.patch("/{category_id}/bucket", response_model=CategoryResponse)
def update_bucket(category_id: int, payload: CategoryBucketUpdate, db: Session = Depends(deps.get_db)):
    return CategoryService.update_bucket(db, category_id, payload.bucket)


@router.put("/{category_id}", response_model=CategoryResponse)
def update_category(category_id: int, category_in: CategoryUpdate, db: Session = Depends(deps.get_db)):
    # Kept as typed, unlike a new category's name, so "GP Visit" doesn't become "Gp Visit"
    return CategoryService.update(db, category_id, category_in.name.strip(), category_in.icon, category_in.parent_id)


@router.get("/{category_id}/usage", response_model=CategoryUsage)
def read_category_usage(category_id: int, db: Session = Depends(deps.get_db)):
    """What deleting this category would affect."""
    return CategoryService.usage(db, category_id)


@router.get("/{category_id}/transactions", response_model=List[CategoryTransaction])
def read_category_transactions(category_id: int, db: Session = Depends(deps.get_db)):
    """Every transaction filed in this category or its subcategories, newest first."""
    return CategoryService.transactions(db, category_id)


@router.delete("/{category_id}", status_code=204)
def delete_category(
    category_id: int,
    move_to: Optional[int] = Query(None, description="Category to move its transactions and rules to"),
    db: Session = Depends(deps.get_db),
):
    CategoryService.delete(db, category_id, move_to)
    return None
