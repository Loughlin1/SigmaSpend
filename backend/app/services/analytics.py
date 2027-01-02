# backend/app/services/analytics.py
from typing import List, Optional
from sqlalchemy.orm import Session, aliased
from sqlalchemy import func, case, literal_column, text, union_all, select
import logging
from collections import defaultdict
from datetime import datetime

from app.models.category import Category as CategoryModel
from app.services.savings import SAVINGS_BUCKET, movements
from app.services.split import lines
from app.services.transfer import TransferService, id_in


class ExpenseAnalyticsService:
    @staticmethod
    def _saved(db: Session, date_format: str, account_id=None, holiday_id=None, start=None, end=None) -> dict:
        """What was put in to Savings-bucket categories, less what was taken out:
        {(period, row type, category name): amount}, matching the summary's rows."""
        categories = {
            c.id: c for c in db.query(CategoryModel.id, CategoryModel.name, CategoryModel.bucket, CategoryModel.parent_id)
        }
        ids = [c.id for c in categories.values() if c.bucket == SAVINGS_BUCKET]
        saved = defaultdict(float)
        for m in movements(db, ids, start, end):
            if (account_id and m.account_id != account_id) or (holiday_id is not None and m.holiday_id != holiday_id):
                continue
            period = m.counts_on.strftime(date_format)
            category = categories[m.category_id]
            parent = categories.get(category.parent_id)
            saved[(period, "total", None)] += m.put_in
            saved[(period, "category", (parent or category).name)] += m.put_in
            if parent:
                saved[(period, "subcategory", category.name)] += m.put_in
        return saved

    @staticmethod
    def get_multi_tier_summary(
        db: Session,
        logger: logging.Logger,
        account_id: Optional[int] = None,
        start_date: Optional[str] = None,
        end_date: Optional[str] = None,
        group_by: str = "month",
        holiday_id: Optional[int] = None,
    ) -> List[dict]:
        
        # Splits count in each part's category, and paybacks on the date of their purchase.
        line = lines().c

        # 1. Timeline resolution
        if group_by == "day":
            date_format = "%Y-%m-%d"
        elif group_by == "year":
            date_format = "%Y"
        else:
            date_format = "%Y-%m"

        period_field = func.strftime(date_format, line.date).label("period")
        income_sum = func.sum(case((line.is_income == True, line.amount), else_=0.0))
        expense_sum = func.sum(case((line.is_income == False, line.amount), else_=0.0))

        # A matched transfer between your accounts is neither income nor spending.
        base_filters = [~id_in(line.expense_id, TransferService.load(db).pairs)]
        start_dt = end_dt = None
        if account_id:
            base_filters.append(line.account_id == account_id)
        if holiday_id is not None:
            base_filters.append(line.holiday_id == holiday_id)

        if start_date:
            try:
                start_dt = datetime.strptime(start_date.strip(), "%Y-%m-%d").date()
                base_filters.append(line.date >= start_dt)
            except ValueError:
                logger.error(f"Analytics unexpected start_date format received: {start_date}")

        if end_date:
            try:
                end_dt = datetime.strptime(end_date.strip(), "%Y-%m-%d").date()
                base_filters.append(line.date <= end_dt)
            except ValueError:
                logger.error(f"Analytics unexpected end_date format received: {end_date}")

        # 2. Re-write blocks using modern select() instead of db.query()
        # --- LEVEL A: GRAND TOTALS ---
        total_query = select(
            period_field,
            literal_column("'total'").label("type"),
            literal_column("NULL").label("category_name"),
            literal_column("NULL").label("parent_name"),
            literal_column("NULL").label("bucket"),
            func.coalesce(income_sum, 0.0).label("total_income"),
            func.coalesce(expense_sum, 0.0).label("total_expenses")
        ).filter(*base_filters).group_by(period_field)

        # --- LEVEL B: PARENT CATEGORIES ---
        parent_cat_alias = aliased(CategoryModel)
        category_query = select(
            period_field,
            literal_column("'category'").label("type"),
            func.coalesce(parent_cat_alias.name, literal_column("'Uncategorized'")).label("category_name"),
            literal_column("NULL").label("parent_name"),
            # The category's own bucket, so savings can be told apart from spending.
            func.max(parent_cat_alias.bucket).label("bucket"),
            func.coalesce(income_sum, 0.0).label("total_income"),
            func.coalesce(expense_sum, 0.0).label("total_expenses")
        ).outerjoin(CategoryModel, line.category_id == CategoryModel.id)\
         .outerjoin(parent_cat_alias, case((CategoryModel.parent_id.isnot(None), CategoryModel.parent_id), else_=CategoryModel.id) == parent_cat_alias.id)\
         .filter(*base_filters)\
         .group_by(period_field, text("category_name"))

        # --- LEVEL C: SUBCATEGORIES ---
        subcategory_query = select(
            period_field,
            literal_column("'subcategory'").label("type"),
            CategoryModel.name.label("category_name"),
            parent_cat_alias.name.label("parent_name"),
            func.max(CategoryModel.bucket).label("bucket"),
            func.coalesce(income_sum, 0.0).label("total_income"),
            func.coalesce(expense_sum, 0.0).label("total_expenses")
        ).join(CategoryModel, line.category_id == CategoryModel.id)\
         .join(parent_cat_alias, CategoryModel.parent_id == parent_cat_alias.id)\
         .filter(*base_filters)\
         .group_by(period_field, text("category_name"), text("parent_name"))

        # 3. Combine flat select criteria using standalone union_all
        combined = union_all(total_query, category_query, subcategory_query)
        
        # 4. Execute the statement with clean sorting properties
        raw_results = db.execute(combined.order_by(period_field, text("type"))).mappings().all()

        saved = ExpenseAnalyticsService._saved(db, date_format, account_id, holiday_id, start_dt, end_dt)
        results = []
        for row in raw_results:
            d = dict(row)
            d["net"] = round(float(d.get("total_income", 0)) - float(d.get("total_expenses", 0)), 2)
            d["total_saved"] = round(saved.get((d["period"], d["type"], d["category_name"]), 0.0), 2)
            results.append(d)
        return results