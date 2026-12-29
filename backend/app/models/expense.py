# app/models/expense.py
from typing import Optional
from sqlalchemy import Column, Integer, Float, String, Boolean, Date, ForeignKey
from sqlalchemy.orm import relationship
from app.database.session import Base
from app.models import expense_split  # noqa: F401  (registers ExpenseSplit for the relationships below)
from app.models import category_suggestion  # noqa: F401  (and CategorySuggestion)
from app.models import transaction_flag  # noqa: F401  (and TransactionFlag)

# Where a transaction's category came from (Expense.category_source)
CATEGORY_FROM_RULE = "rule"
CATEGORY_FROM_USER = "manual"
CATEGORY_FROM_SUGGESTION = "suggestion"  # suggested by the classifier, accepted by the user


class Expense(Base):
    __tablename__ = "expenses"

    id = Column(Integer, primary_key=True, index=True)
    date = Column(Date, index=True, nullable=False)
    amount = Column(Float, nullable=False)
    is_income = Column(Boolean, default=False, nullable=False)
    description = Column(String, nullable=False)
    notes = Column(String, nullable=True)
    
    category_id = Column(Integer, ForeignKey("categories.id", ondelete="SET NULL"), nullable=True)
    category_rel = relationship("Category", uselist=False)
    # How category_id was chosen: one of the CATEGORY_FROM_ values above. NULL when there
    # is no category, or when it was set before this was recorded.
    category_source = Column(String, nullable=True)

    account_id = Column(Integer, ForeignKey("bank_accounts.id"), nullable=False, index=True)
    account_rel = relationship("BankAccount", back_populates="expenses")

    holiday_id = Column(Integer, ForeignKey("holidays.id", ondelete="SET NULL"), nullable=True, index=True)
    holiday_rel = relationship("Holiday", back_populates="expenses")

    # Parts, when the transaction covers several categories or pays back a purchase
    splits = relationship(
        "ExpenseSplit", foreign_keys="ExpenseSplit.expense_id", back_populates="expense",
        cascade="all, delete-orphan", order_by="ExpenseSplit.position",
    )
    # Parts of other transactions that pay this one back
    paid_back_by = relationship("ExpenseSplit", foreign_keys="ExpenseSplit.repays_id", viewonly=True)

    suggestions = relationship("CategorySuggestion", viewonly=True)
    pending_suggestion = relationship(
        "CategorySuggestion", viewonly=True, uselist=False,
        primaryjoin="and_(Expense.id == CategorySuggestion.expense_id, CategorySuggestion.status == 'pending')",
    )

    # What the checks raised and still applies: not dismissed, and not since changed
    open_flags = relationship(
        "TransactionFlag", viewonly=True, order_by="TransactionFlag.id",
        primaryjoin="and_(Expense.id == TransactionFlag.expense_id, TransactionFlag.dismissed.is_(False), "
                    "TransactionFlag.amount == Expense.amount, "
                    "or_(TransactionFlag.kind != 'category', TransactionFlag.category_id == Expense.category_id))",
        foreign_keys="TransactionFlag.expense_id",
    )

    # Shared by every row added in one statement import, so the import can be reviewed as a set
    import_batch = Column(String, nullable=True, index=True)

    # Enforces database-level structural constraint to guarantee no duplicates
    transaction_hash = Column(String, unique=True, index=True, nullable=False)

    @property
    def suggestion(self):
        """The suggested category waiting to be accepted or rejected, if it still needs one."""
        return self.pending_suggestion if self.category_id is None and not self.splits else None

    @property
    def flags(self):
        """What's worth checking about it. A split transaction isn't checked."""
        return [] if self.splits else self.open_flags
