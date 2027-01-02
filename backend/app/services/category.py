import logging
from typing import List, Optional
from sqlalchemy import func, or_
from sqlalchemy.orm import Session, selectinload

from app.models.budget import Budget
from app.models.category import Category as CategoryModel
from app.models.category_rules import CategoryRule
from app.models.expense import Expense
from app.models.expense_split import ExpenseSplit
from app.models.income_settings import IncomeSettings
from app.exceptions import BadRequestError, CategoryNotFoundError, DuplicateCategoryError
from app.services.check import CheckService
from app.services.suggestion import SuggestionService

logger = logging.getLogger("sigmaspend")

# Settings that hold lists of category ids, and what being in each one means
SETTINGS_LISTS = {
    "pay_category_ids": "pay",
    "investment_category_ids": "investing",
    "savings_category_ids": "saving",
    "interest_category_ids": "interest",
}


class CategoryService:
    @staticmethod
    def list_root(db: Session) -> List[CategoryModel]:
        return (
            db.query(CategoryModel)
            .filter(CategoryModel.parent_id == None)
            .order_by(CategoryModel.name.asc())
            .all()
        )

    @staticmethod
    def get_by_id(db: Session, category_id: int) -> CategoryModel:
        cat = db.query(CategoryModel).filter(CategoryModel.id == category_id).first()
        if not cat:
            raise CategoryNotFoundError(f"Category '{category_id}' not found")
        return cat

    @staticmethod
    def _name_taken(db: Session, name: str, except_id: Optional[int] = None) -> bool:
        query = db.query(CategoryModel.id).filter(func.lower(CategoryModel.name) == func.lower(name))
        if except_id is not None:
            query = query.filter(CategoryModel.id != except_id)
        return query.first() is not None

    @staticmethod
    def create(db: Session, name: str, parent_id: Optional[int] = None) -> CategoryModel:
        if CategoryService._name_taken(db, name):
            raise DuplicateCategoryError("This category or subcategory already exists here.")
        db_obj = CategoryModel(name=name, parent_id=parent_id)
        db.add(db_obj)
        db.commit()
        db.refresh(db_obj)
        logger.info(f"Successfully created category '{db_obj.name}' with ID {db_obj.id}")
        return db_obj

    @staticmethod
    def update_bucket(db: Session, category_id: int, bucket: str) -> CategoryModel:
        cat = CategoryService.get_by_id(db, category_id)
        cat.bucket = bucket
        db.commit()
        db.refresh(cat)
        logger.info(
            f"Set bucket='{bucket}' on category '{cat.name}' (id={category_id})",
            extra={"payload": {"category_id": category_id, "category_name": cat.name, "bucket": bucket}},
        )
        return cat

    @staticmethod
    def update(db: Session, category_id: int, name: str, icon: Optional[str], parent_id: Optional[int]) -> CategoryModel:
        """Rename a category, change its icon, or move it. Its transactions, rules and budget stay with it."""
        cat = CategoryService.get_by_id(db, category_id)
        if not name:
            raise BadRequestError("A category needs a name.")
        if CategoryService._name_taken(db, name, except_id=category_id):
            raise DuplicateCategoryError("A category or subcategory with this name already exists.")
        if parent_id is not None and parent_id != cat.parent_id:
            if parent_id == category_id:
                raise BadRequestError("A category can't sit under itself.")
            if CategoryService.get_by_id(db, parent_id).parent_id is not None:
                raise BadRequestError("A category can only sit under a main category.")
            if cat.subcategories:
                raise BadRequestError("Move or delete its subcategories before making this a subcategory.")

        cat.name = name
        cat.icon = (icon or "").strip() or None
        cat.parent_id = parent_id
        db.commit()
        db.refresh(cat)
        logger.info(f"Updated category '{cat.name}' (id={category_id})")
        return cat

    @staticmethod
    def _tree_ids(cat: CategoryModel) -> List[int]:
        return [cat.id, *(sub.id for sub in cat.subcategories)]

    @staticmethod
    def _filed_under(db: Session, ids: List[int]):
        return db.query(Expense).filter(
            or_(Expense.category_id.in_(ids), Expense.splits.any(ExpenseSplit.category_id.in_(ids)))
        )

    @staticmethod
    def transactions(db: Session, category_id: int) -> List[dict]:
        """Every transaction filed in a category or its subcategories, newest first. A split
        one is listed once, with only the amount filed here."""
        cat = CategoryService.get_by_id(db, category_id)
        names = {cat.id: cat.name, **{sub.id: sub.name for sub in cat.subcategories}}
        rows = (
            CategoryService._filed_under(db, list(names))
            .options(selectinload(Expense.splits))
            .order_by(Expense.date.desc(), Expense.id.desc())
        )
        out = []
        for expense in rows:
            parts = [p for p in expense.splits if p.category_id in names]
            filed = [p.category_id for p in parts] or [expense.category_id]
            out.append({
                "id": expense.id,
                "date": expense.date,
                "description": expense.description,
                "amount": round(sum(p.amount for p in parts), 2) if parts else expense.amount,
                "is_income": expense.is_income,
                "is_part": len(expense.splits) > len(parts) > 0,
                "category_name": ", ".join(dict.fromkeys(names[i] for i in filed if i in names)),
            })
        return out

    @staticmethod
    def usage(db: Session, category_id: int) -> dict:
        """What deleting a category would affect, its subcategories included."""
        cat = CategoryService.get_by_id(db, category_id)
        ids = CategoryService._tree_ids(cat)
        settings = db.query(IncomeSettings).first()
        return {
            # A split transaction counts once, however many of its parts are filed here
            "transactions": CategoryService._filed_under(db, ids).count(),
            "rules": db.query(CategoryRule).filter(CategoryRule.category_id.in_(ids)).count(),
            "budgets": db.query(Budget).filter(Budget.category_id.in_(ids)).count(),
            "subcategories": len(ids) - 1,
            "counted_as": [
                label for field, label in SETTINGS_LISTS.items()
                if settings and set(getattr(settings, field) or []) & set(ids)
            ],
        }

    @staticmethod
    def delete(db: Session, category_id: int, move_to: Optional[int] = None) -> None:
        """Delete a category and its subcategories.

        Their transactions and rules move to `move_to`. Without it the transactions become
        uncategorised and the rules are deleted. Their budgets always go.

        SQLite isn't enforcing foreign keys here and can give a deleted id to the next new
        category, so everything that points at these ids is cleared by hand.
        """
        cat = CategoryService.get_by_id(db, category_id)
        name = cat.name
        ids = CategoryService._tree_ids(cat)
        if move_to is not None:
            if move_to in ids:
                raise BadRequestError("Choose a category that isn't being deleted.")
            CategoryService.get_by_id(db, move_to)

        split_ids = [e.id for e in db.query(Expense.id).filter(Expense.splits.any(ExpenseSplit.category_id.in_(ids)))]
        for model in (Expense, ExpenseSplit):
            db.query(model).filter(model.category_id.in_(ids)).update(
                {model.category_id: move_to}, synchronize_session=False
            )
        if move_to is None:
            db.query(Expense).filter(Expense.category_id.is_(None), Expense.category_source.isnot(None)).update(
                {Expense.category_source: None}, synchronize_session=False
            )
        rules = db.query(CategoryRule).filter(CategoryRule.category_id.in_(ids))
        if move_to is None:
            rules.delete(synchronize_session=False)
        else:
            rules.update({CategoryRule.category_id: move_to}, synchronize_session=False)
        db.query(Budget).filter(Budget.category_id.in_(ids)).delete(synchronize_session=False)
        SuggestionService.before_categories_deleted(db, ids)
        CheckService.before_categories_deleted(db, ids)

        settings = db.query(IncomeSettings).first()
        for field in SETTINGS_LISTS:
            chosen = getattr(settings, field) if settings else None
            if chosen and set(chosen) & set(ids):
                setattr(settings, field, [i for i in chosen if i not in ids])
        db.flush()

        # The bulk changes above bypass loaded objects; reload so the cascade sees them
        db.expire_all()
        # A split transaction's own category is its biggest categorised part's (see SplitService)
        for expense_id in split_ids:
            expense = db.get(Expense, expense_id)
            biggest = sorted(expense.splits, key=lambda p: -p.amount)
            expense.category_id = next((p.category_id for p in biggest if p.category_id), None)
        db.delete(cat)
        db.commit()
        logger.info(f"Deleted category '{name}' (id={category_id}) and {len(ids) - 1} subcategories")
