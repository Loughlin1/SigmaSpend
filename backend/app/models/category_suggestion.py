from sqlalchemy import Column, DateTime, Float, ForeignKey, Integer, String, UniqueConstraint
from sqlalchemy.orm import relationship
from sqlalchemy.sql import func

from app.database.session import Base

PENDING = "pending"
ACCEPTED = "accepted"
REJECTED = "rejected"


class CategorySuggestion(Base):
    """A category the classifier suggested for a transaction, and what became of it.

    A transaction has at most one pending suggestion. Decided ones are kept, so the same
    category isn't suggested for it again. A pending one only counts while the transaction
    has no category (see Expense.suggestion).
    """
    __tablename__ = "category_suggestions"

    id = Column(Integer, primary_key=True, index=True)
    expense_id = Column(Integer, ForeignKey("expenses.id", ondelete="CASCADE"), nullable=False, index=True)
    category_id = Column(Integer, ForeignKey("categories.id", ondelete="CASCADE"), nullable=False)
    confidence = Column(Float, nullable=False)  # the chance it's right, 0 to 1
    status = Column(String, nullable=False, default=PENDING, index=True)
    created_at = Column(DateTime(timezone=True), server_default=func.now())

    expense = relationship("Expense", viewonly=True)

    __table_args__ = (UniqueConstraint("expense_id", "category_id", name="uq_suggestion_expense_category"),)
