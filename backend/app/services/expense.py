# app/services/expense.py
import hashlib
import logging
from typing import Optional, List, Tuple
from sqlalchemy import case, func, or_, select
from sqlalchemy.orm import Session, joinedload, selectinload

from app.models.expense import CATEGORY_FROM_RULE, CATEGORY_FROM_USER, Expense as ExpenseModel
from app.models.category import Category as CategoryModel
from app.models.category_rules import CategoryRule as CategoryRuleModel
from app.schemas.expense import ExpenseCreate, ExpenseUpdate
from app.services.payslip import PayslipService
from app.services.split import SplitService, lines, load_options
from app.services.suggestion import SuggestionService
from app.services.check import CheckService
from app.services.transfer import TransferService, id_in
from app.services.utilities import parse_uk_date
from app.exceptions import BadRequestError, ExpenseNotFoundError

logger = logging.getLogger("sigmaspend")


class ExpenseService:
    @staticmethod
    def get_filtered_expenses(
        db: Session,
        skip: int = 0,
        limit: int = 100,
        category: Optional[str] = None,
        account_id: Optional[int] = None,
        is_income: Optional[bool] = None,
        start_date: Optional[str] = None,
        end_date: Optional[str] = None,
        q: Optional[str] = None,
    ) -> List[ExpenseModel]:
        items, _ = ExpenseService.get_filtered_expenses_with_count(
            db, skip, limit, category, account_id, is_income, start_date, end_date, q
        )
        return items

    @staticmethod
    def _line_filters(db: Session, line, category: Optional[str], holiday_id: Optional[int]) -> list:
        """The category and holiday filters, as conditions on `lines()`."""
        filters = []
        if category:
            allowed_ids = set()
            include_uncategorized = False
            for cat_value in (c.strip() for c in category.split(',') if c.strip()):
                if cat_value.lower() == "uncategorized":
                    include_uncategorized = True
                    continue
                direct_only = cat_value.endswith('::direct')
                cat_name = cat_value[:-8] if direct_only else cat_value
                matched_cat = db.query(CategoryModel).filter(CategoryModel.name == cat_name).first()
                if matched_cat:
                    allowed_ids.add(matched_cat.id)
                    if not direct_only:
                        allowed_ids.update(sub.id for sub in matched_cat.subcategories)
            matches = line.c.category_id.in_(allowed_ids)
            filters.append(or_(matches, line.c.category_id.is_(None)) if include_uncategorized else matches)
        if holiday_id is not None:
            filters.append(line.c.holiday_id.is_(None) if holiday_id == -1 else line.c.holiday_id == holiday_id)
        return filters

    @staticmethod
    def _filtered_query(
        db: Session,
        category: Optional[str] = None,
        account_id: Optional[int] = None,
        is_income: Optional[bool] = None,
        start_date: Optional[str] = None,
        end_date: Optional[str] = None,
        q: Optional[str] = None,
        min_amount: Optional[float] = None,
        max_amount: Optional[float] = None,
        holiday_id: Optional[int] = None,
        import_batch: Optional[str] = None,
        suggested: bool = False,
        flagged: bool = False,
        unmatched_transfers: bool = False,
    ):
        """The expenses matching the ledger's filters, as an unordered query. Shared by the
        paged list and the totals so both always describe the same set of rows."""
        query = db.query(ExpenseModel)

        # A split transaction is listed if any of its parts is in the category and holiday.
        line = lines()
        line_filters = ExpenseService._line_filters(db, line, category, holiday_id)
        if line_filters:
            query = query.filter(ExpenseModel.id.in_(select(line.c.expense_id).where(*line_filters)))

        if account_id:
            query = query.filter(ExpenseModel.account_id == account_id)
        if is_income is not None:
            query = query.filter(ExpenseModel.is_income == is_income)
        if start_date:
            query = query.filter(ExpenseModel.date >= parse_uk_date(start_date, logger))
        if end_date:
            query = query.filter(ExpenseModel.date <= parse_uk_date(end_date, logger))
        if q:
            search_term = f"%{q.strip().lower()}%"
            query = query.filter(
                (ExpenseModel.description.ilike(search_term)) |
                (ExpenseModel.notes.ilike(search_term))
            )
        if min_amount is not None:
            query = query.filter(ExpenseModel.amount >= min_amount)
        if max_amount is not None:
            query = query.filter(ExpenseModel.amount <= max_amount)
        if import_batch:
            query = query.filter(ExpenseModel.import_batch == import_batch)
        if suggested:
            query = query.filter(*SuggestionService.open_filter())
        if flagged:
            query = query.filter(*CheckService.flagged_filter())
        if unmatched_transfers:
            query = query.filter(id_in(ExpenseModel.id, TransferService.load(db).unmatched))

        return query

    @staticmethod
    def get_filtered_totals(
        db: Session,
        category: Optional[str] = None,
        account_id: Optional[int] = None,
        is_income: Optional[bool] = None,
        start_date: Optional[str] = None,
        end_date: Optional[str] = None,
        q: Optional[str] = None,
        min_amount: Optional[float] = None,
        max_amount: Optional[float] = None,
        holiday_id: Optional[int] = None,
        import_batch: Optional[str] = None,
        suggested: bool = False,
        flagged: bool = False,
        unmatched_transfers: bool = False,
    ) -> dict:
        """Money in and out across every row matching the filters (not just one page). With a
        category or holiday filter, only the matching parts of a split transaction count. Matched
        transfers between your accounts are left out, and counted separately."""
        matching = ExpenseService._filtered_query(
            db, category, account_id, is_income, start_date, end_date,
            q, min_amount, max_amount, holiday_id, import_batch, suggested, flagged, unmatched_transfers,
        ).with_entities(ExpenseModel.id)
        pairs = TransferService.load(db).pairs
        shown = {id_ for (id_,) in matching.filter(id_in(ExpenseModel.id, pairs))} if pairs else set()
        # Count each transfer once, whether one or both of its sides match the filters.
        once = {min(id_, pairs[id_]) for id_ in shown}
        moved = db.query(func.sum(ExpenseModel.amount)).filter(id_in(ExpenseModel.id, once)).scalar() if once else 0

        line = lines()
        income, expenses = db.query(
            func.coalesce(func.sum(case((line.c.is_income.is_(True), line.c.amount), else_=0.0)), 0.0),
            func.coalesce(func.sum(case((line.c.is_income.is_(True), 0.0), else_=line.c.amount)), 0.0),
        ).filter(
            line.c.expense_id.in_(matching.scalar_subquery()),
            ~id_in(line.c.expense_id, shown),
            *ExpenseService._line_filters(db, line, category, holiday_id),
        ).one()
        return {
            "total_income": round(float(income), 2), "total_expenses": round(float(expenses), 2),
            "transfers_left_out": len(once), "transfers_amount": round(float(moved or 0), 2),
        }

    @staticmethod
    def get_filtered_expenses_with_count(
        db: Session,
        skip: int = 0,
        limit: int = 100,
        category: Optional[str] = None,
        account_id: Optional[int] = None,
        is_income: Optional[bool] = None,
        start_date: Optional[str] = None,
        end_date: Optional[str] = None,
        q: Optional[str] = None,
        min_amount: Optional[float] = None,
        max_amount: Optional[float] = None,
        sort_date: Optional[str] = "desc",
        holiday_id: Optional[int] = None,
        import_batch: Optional[str] = None,
        suggested: bool = False,
        flagged: bool = False,
        unmatched_transfers: bool = False,
    ) -> Tuple[List[ExpenseModel], int]:
        query = ExpenseService._filtered_query(
            db, category, account_id, is_income, start_date, end_date,
            q, min_amount, max_amount, holiday_id, import_batch, suggested, flagged, unmatched_transfers,
        )
        total_count = query.count()
        query = query.options(
            joinedload(ExpenseModel.category_rel).joinedload(CategoryModel.parent),
            joinedload(ExpenseModel.holiday_rel),
            joinedload(ExpenseModel.pending_suggestion),
            selectinload(ExpenseModel.open_flags),
            *load_options(),
        )
        date_order = ExpenseModel.date.asc() if sort_date == "asc" else ExpenseModel.date.desc()
        items = query.order_by(date_order).offset(skip).limit(limit).all()
        return items, total_count

    @staticmethod
    def get_by_id(db: Session, expense_id: int) -> ExpenseModel:
        expense = db.query(ExpenseModel).options(
            joinedload(ExpenseModel.category_rel).joinedload(CategoryModel.parent),
            joinedload(ExpenseModel.holiday_rel),
            joinedload(ExpenseModel.pending_suggestion),
            selectinload(ExpenseModel.open_flags),
            *load_options(),
        ).filter(ExpenseModel.id == expense_id).first()
        if not expense:
            raise ExpenseNotFoundError(f"Expense '{expense_id}' not found")
        return expense

    @staticmethod
    def create_manual_expense(db: Session, expense_in: ExpenseCreate) -> ExpenseModel:
        expense_data = expense_in.dict(exclude={"splits"})
        expense_data["date"] = parse_uk_date(expense_data["date"], logger)

        fallback_seed = f"manual-{expense_in.account_id}-{expense_data['date']}-{expense_in.amount}-{expense_in.description}"
        generated_hash = hashlib.sha256(fallback_seed.encode("utf-8")).hexdigest()
        expense_data["transaction_hash"] = generated_hash

        db_obj = ExpenseModel(**expense_data)
        if expense_in.splits:
            SplitService.set_parts(db, db_obj, expense_in.splits)
        db_obj.category_source = CATEGORY_FROM_USER if db_obj.category_id else None
        db.add(db_obj)
        db.commit()
        db.refresh(db_obj)
        return db_obj

    @staticmethod
    def update(db: Session, expense_id: int, expense_in: ExpenseUpdate) -> ExpenseModel:
        expense = ExpenseService.get_by_id(db, expense_id)
        update_data = expense_in.dict(exclude_unset=True, exclude={"splits"})
        new_parts = expense_in.splits or [] if "splits" in expense_in.model_fields_set else None
        if expense.splits and new_parts is None:
            # The parts hold these, so changing them on the whole transaction does nothing.
            update_data.pop("category_id", None)
            update_data.pop("holiday_id", None)
        if "date" in update_data and update_data["date"] is not None:
            update_data["date"] = parse_uk_date(update_data["date"], logger)

        old_category_id = expense.category_id
        for field, value in update_data.items():
            setattr(expense, field, value)

        try:
            SplitService.check_paybacks(db, expense)
            if new_parts is not None:
                SplitService.set_parts(db, expense, new_parts)
            else:
                SplitService.refit_parts(db, expense)
        except BadRequestError:
            db.expunge_all()  # drop the half-made edit
            raise

        # The form sends the category on every save, so only a change counts as choosing it.
        if expense.category_id != old_category_id:
            expense.category_source = CATEGORY_FROM_USER if expense.category_id else None

        db.add(expense)
        db.commit()
        db.refresh(expense)
        logger.info(f"Updated fields {list(update_data.keys())} for expense ID {expense_id}")
        return ExpenseService.get_by_id(db, expense_id)

    @staticmethod
    def delete(db: Session, expense_id: int) -> None:
        expense = ExpenseService.get_by_id(db, expense_id)
        SplitService.before_delete(db, [expense_id])
        PayslipService.before_transactions_deleted(db, [expense_id])
        SuggestionService.before_transactions_deleted(db, [expense_id])
        CheckService.before_transactions_deleted(db, [expense_id])
        db.delete(expense)
        db.commit()
        logger.info(f"Permanently deleted expense ID {expense_id}")

    @staticmethod
    def get_distinct_years(db: Session, account_id: Optional[int] = None) -> List[int]:
        year_col = func.strftime("%Y", ExpenseModel.date)
        query = db.query(year_col.label("year"))
        if account_id:
            query = query.filter(ExpenseModel.account_id == account_id)
        rows = query.group_by(year_col).order_by(year_col.desc()).all()
        return [int(r.year) for r in rows if r.year]

    @staticmethod
    def bulk_classify(db: Session, expense_ids: List[int], category_id: int) -> dict:
        """Set the category of each transaction, leaving split and linked ones alone: their
        categories belong to their parts."""
        split = SplitService.split_ids(db, expense_ids)
        whole = [i for i in expense_ids if i not in split]
        updated = db.query(ExpenseModel).filter(ExpenseModel.id.in_(whole)).update(
            {
                ExpenseModel.category_id: category_id,
                ExpenseModel.category_source: CATEGORY_FROM_USER if category_id else None,
            },
            synchronize_session=False,
        )
        db.commit()
        return {"updated": updated, "split_skipped": len(split)}

    @staticmethod
    def bulk_delete(db: Session, expense_ids: List[int]) -> int:
        SplitService.before_delete(db, expense_ids)
        PayslipService.before_transactions_deleted(db, expense_ids)
        SuggestionService.before_transactions_deleted(db, expense_ids)
        CheckService.before_transactions_deleted(db, expense_ids)
        deleted = db.query(ExpenseModel).filter(ExpenseModel.id.in_(expense_ids)).delete(
            synchronize_session=False
        )
        db.commit()
        return deleted

    @staticmethod
    def bulk_update_type(db: Session, expense_ids: List[int], is_income: bool) -> int:
        linked = SplitService.linked_ids(db, expense_ids)
        changing = db.query(ExpenseModel).filter(
            ExpenseModel.id.in_(linked), ExpenseModel.is_income != is_income).count() if linked else 0
        if changing:
            raise BadRequestError(
                f"{changing} of these {'is' if changing == 1 else 'are'} part of a payback link. "
                "Unlink the payback before changing between income and spending.")
        db.query(ExpenseModel).filter(ExpenseModel.id.in_(expense_ids)).update(
            {ExpenseModel.is_income: is_income}, synchronize_session=False
        )
        db.commit()
        return len(expense_ids)

    @staticmethod
    def bulk_assign_holiday(db: Session, expense_ids: List[int], holiday_id: Optional[int]) -> dict:
        """Set the holiday of each transaction, leaving split and linked ones alone."""
        split = SplitService.split_ids(db, expense_ids)
        whole = [i for i in expense_ids if i not in split]
        updated = db.query(ExpenseModel).filter(ExpenseModel.id.in_(whole)).update(
            {ExpenseModel.holiday_id: holiday_id}, synchronize_session=False
        )
        db.commit()
        return {"updated": updated, "split_skipped": len(split)}

    @staticmethod
    def bulk_reclassify(db: Session, expense_ids: List[int]) -> dict:
        """Re-run automation rules on the uncategorised expenses among those given.

        Expenses that already have a category are never touched: it may have been set by
        hand, and re-running rules must not overwrite it. Uncategorised expenses get the
        category of the first matching rule, or stay uncategorised if none matches.

        Returns counts: ``updated`` (uncategorised, now categorised by a rule),
        ``no_match`` (uncategorised, no rule matched), ``skipped`` (already categorised,
        left alone).
        """
        from app.services.ingestion.parser import StatementParserService
        expenses = db.query(ExpenseModel).filter(ExpenseModel.id.in_(expense_ids)).all()

        counts = {"updated": 0, "no_match": 0, "skipped": 0}
        split = SplitService.split_ids(db, expense_ids)
        uncategorised = [e for e in expenses if e.category_id is None and e.id not in split]
        counts["skipped"] = len(expenses) - len(uncategorised)
        if not uncategorised:
            return counts

        all_rules = db.query(CategoryRuleModel).all()
        _, category_map = StatementParserService._get_category_cache(db)

        for expense in uncategorised:
            matched_category_id = StatementParserService._assign_category(expense, all_rules, category_map)
            if matched_category_id is None:
                counts["no_match"] += 1
            else:
                expense.category_id = matched_category_id
                expense.category_source = CATEGORY_FROM_RULE
                counts["updated"] += 1

        db.commit()
        return counts
