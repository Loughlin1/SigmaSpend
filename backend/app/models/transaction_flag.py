from sqlalchemy import Boolean, Column, DateTime, Float, ForeignKey, Integer, String, UniqueConstraint
from sqlalchemy.orm import relationship
from sqlalchemy.sql import func

from app.database.session import Base

DUPLICATE = "duplicate"
AMOUNT = "amount"
CATEGORY = "category"


class TransactionFlag(Base):
    """Something about a transaction that's worth checking, and whether you said it looks fine.

    A flag describes the transaction as it was when checked (`amount`, `category_id`). Once
    that part of it is changed the flag no longer applies: see Expense.open_flags. Dismissed
    flags are kept, so the same thing isn't raised about a transaction again.
    """
    __tablename__ = "transaction_flags"

    id = Column(Integer, primary_key=True, index=True)
    expense_id = Column(Integer, ForeignKey("expenses.id", ondelete="CASCADE"), nullable=False, index=True)
    kind = Column(String, nullable=False)  # DUPLICATE, AMOUNT or CATEGORY
    dismissed = Column(Boolean, nullable=False, default=False)
    created_at = Column(DateTime(timezone=True), server_default=func.now())

    amount = Column(Float, nullable=False)
    category_id = Column(Integer, ForeignKey("categories.id", ondelete="CASCADE"), nullable=True)

    # DUPLICATE: the transaction it looks the same as
    other_id = Column(Integer, ForeignKey("expenses.id", ondelete="CASCADE"), nullable=True, index=True)
    # AMOUNT: what's usual, for this merchant or (with too little history) for its category
    typical_amount = Column(Float, nullable=True)
    typical_for = Column(String, nullable=True)  # "merchant" or "category"
    # CATEGORY: what it looks like instead, and the chance that's right
    suggested_category_id = Column(Integer, ForeignKey("categories.id", ondelete="CASCADE"), nullable=True)
    confidence = Column(Float, nullable=True)

    expense = relationship("Expense", foreign_keys=[expense_id], viewonly=True)
    other = relationship("Expense", foreign_keys=[other_id], viewonly=True)
    category = relationship("Category", foreign_keys=[category_id], viewonly=True)
    suggested_category = relationship("Category", foreign_keys=[suggested_category_id], viewonly=True)

    __table_args__ = (UniqueConstraint("expense_id", "kind", name="uq_flag_expense_kind"),)

    @property
    def reason(self) -> str:
        if self.kind == DUPLICATE and self.other:
            day = self.other.date
            return f"Looks the same as “{self.other.description}” on {day.day} {day:%b %Y}"
        if self.kind == AMOUNT:
            where = f"in {self.category.name}" if self.typical_for == "category" and self.category else "for this one"
            return f"£{self.amount:,.2f}, when about £{self.typical_amount:,.2f} is usual {where}"
        if self.kind == CATEGORY and self.category and self.suggested_category:
            return f"Filed as {self.category.name}, but looks like {self.suggested_category.name}"
        return "Worth checking"
