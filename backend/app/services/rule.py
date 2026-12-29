import logging
import re
from typing import Optional, Tuple, List
from sqlalchemy.orm import Session, joinedload

from app.models.category_rules import CategoryRule
from app.models.category import Category
from app.models.expense import CATEGORY_FROM_RULE, Expense
from app.schemas.category_rules import CategoryRuleCreate, CategoryRuleUpdate
from app.exceptions import BadRequestError, CategoryNotFoundError, DuplicateRuleError, RuleNotFoundError

MATCH_FIELDS = ("description", "notes")

logger = logging.getLogger("sigmaspend")

_CATEGORY_REL = CategoryRule.category_rel if hasattr(CategoryRule, "category_rel") else CategoryRule.category


class RuleService:
    @staticmethod
    def list_paginated(
        db: Session,
        q: Optional[str] = None,
        page: int = 1,
        page_size: int = 10,
    ) -> Tuple[List[CategoryRule], int]:
        query = db.query(CategoryRule)

        if q:
            search_term = f"%{q.strip().lower()}%"
            query = query.join(Category).filter(
                (CategoryRule.keyword.ilike(search_term)) |
                (Category.name.ilike(search_term))
            )

        total_count = query.count()
        offset = (page - 1) * page_size
        items = (
            query.options(joinedload(_CATEGORY_REL))
            .order_by(CategoryRule.keyword)
            .offset(offset)
            .limit(page_size)
            .all()
        )
        return items, total_count

    @staticmethod
    def matching_expenses(db: Session, keyword: str, match_field: str = "description") -> List[Expense]:
        """Expenses a rule with this keyword would match, newest first.

        Uses the same test as the import classifier: the keyword as a whole word or
        phrase, ignoring case. SQL narrows the candidates; the regex makes the final call.
        """
        kw = keyword.strip().lower()
        if not kw or match_field not in MATCH_FIELDS:
            return []
        column = getattr(Expense, match_field)
        like = kw.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_")
        candidates = (
            db.query(Expense)
            .filter(column.ilike(f"%{like}%", escape="\\"))
            .order_by(Expense.date.desc(), Expense.id.desc())
            .all()
        )
        pattern = re.compile(r"\b" + re.escape(kw) + r"\b", re.IGNORECASE)
        return [e for e in candidates if pattern.search(getattr(e, match_field) or "")]

    @staticmethod
    def preview(db: Session, keyword: str, match_field: str = "description",
                category_id: Optional[int] = None, example_limit: int = 5) -> dict:
        """What a new rule would match, before it is created."""
        kw = keyword.strip().lower()
        field = match_field.strip().lower()
        matches = RuleService.matching_expenses(db, kw, field)
        uncategorised = sum(1 for e in matches if e.category_id is None and not e.splits)
        same = sum(1 for e in matches if category_id is not None and e.category_id == category_id)
        duplicate = bool(kw) and db.query(CategoryRule).filter(
            CategoryRule.keyword == kw, CategoryRule.match_field == field,
        ).first() is not None

        cat_names = dict(db.query(Category.id, Category.name).all()) if matches else {}
        examples = [
            {
                "id": e.id,
                "date": e.date.strftime("%d/%m/%Y"),
                "description": e.description,
                "category_name": cat_names.get(e.category_id),
            }
            for e in matches[:example_limit]
        ]
        return {
            "keyword": kw,
            "match_count": len(matches),
            "uncategorised_count": uncategorised,
            "same_category_count": same,
            "other_category_count": len(matches) - uncategorised - same,
            "duplicate": duplicate,
            "examples": examples,
        }

    @staticmethod
    def create(db: Session, rule_in: CategoryRuleCreate) -> CategoryRule:
        normalized_keyword = rule_in.keyword.strip().lower()
        target_field = rule_in.match_field.strip().lower()

        if not db.query(Category).filter(Category.id == rule_in.category_id).first():
            raise CategoryNotFoundError(f"Target category ID {rule_in.category_id} does not exist.")

        if db.query(CategoryRule).filter(
            CategoryRule.keyword == normalized_keyword,
            CategoryRule.match_field == target_field,
        ).first():
            raise DuplicateRuleError("A rule for this keyword already exists.")

        rule_data = rule_in.dict(exclude={"apply_to_uncategorised"})
        rule_data["keyword"] = normalized_keyword
        rule_data["match_field"] = target_field

        db_obj = CategoryRule(**rule_data)
        db.add(db_obj)

        applied = 0
        if rule_in.apply_to_uncategorised:
            for expense in RuleService.matching_expenses(db, normalized_keyword, target_field):
                if expense.category_id is None and not expense.splits:
                    expense.category_id = rule_in.category_id
                    expense.category_source = CATEGORY_FROM_RULE
                    applied += 1

        db.commit()
        db.refresh(db_obj)

        logger.info(
            f"Successfully created rule ID {db_obj.id} -> '{normalized_keyword}' "
            f"({target_field}) maps to Category ID {db_obj.category_id}"
        )

        if applied:
            logger.info(f"Rule ID {db_obj.id} filed {applied} uncategorised expense(s)")

        created = db.query(CategoryRule).options(
            joinedload(_CATEGORY_REL)
        ).filter(CategoryRule.id == db_obj.id).first()
        created.applied_count = applied  # reported in the response, not stored
        return created

    @staticmethod
    def get_by_id(db: Session, rule_id: int) -> CategoryRule:
        rule = db.query(CategoryRule).filter(CategoryRule.id == rule_id).first()
        if not rule:
            raise RuleNotFoundError(f"Rule '{rule_id}' not found")
        return rule

    @staticmethod
    def update(db: Session, rule_id: int, rule_in: CategoryRuleUpdate) -> CategoryRule:
        """Change a rule's keyword, field or category. Already-filed transactions are left alone."""
        rule = RuleService.get_by_id(db, rule_id)
        normalized_keyword = rule_in.keyword.strip().lower()
        target_field = rule_in.match_field.strip().lower()

        if not normalized_keyword:
            raise BadRequestError("A rule needs a keyword.")
        if target_field not in MATCH_FIELDS:
            raise BadRequestError(f"match_field must be one of {', '.join(MATCH_FIELDS)}.")
        if not db.query(Category).filter(Category.id == rule_in.category_id).first():
            raise CategoryNotFoundError(f"Target category ID {rule_in.category_id} does not exist.")
        if db.query(CategoryRule).filter(
            CategoryRule.keyword == normalized_keyword,
            CategoryRule.match_field == target_field,
            CategoryRule.id != rule_id,
        ).first():
            raise DuplicateRuleError("A rule for this keyword already exists.")

        rule.keyword = normalized_keyword
        rule.match_field = target_field
        rule.category_id = rule_in.category_id
        db.commit()
        logger.info(
            f"Updated rule ID {rule_id} -> '{normalized_keyword}' ({target_field}) "
            f"maps to Category ID {rule_in.category_id}"
        )
        return db.query(CategoryRule).options(
            joinedload(_CATEGORY_REL)
        ).filter(CategoryRule.id == rule_id).first()

    @staticmethod
    def delete(db: Session, rule_id: int) -> None:
        rule = RuleService.get_by_id(db, rule_id)
        db.delete(rule)
        db.commit()
        logger.info(f"Permanently deleted category rule ID {rule_id}")
