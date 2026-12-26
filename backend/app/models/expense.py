# app/models/expense.py
from typing import Optional
from sqlalchemy import Column, Integer, Float, String, Boolean, Date, ForeignKey
from sqlalchemy.orm import relationship
from app.database.session import Base
from app.models import expense_split  # noqa: F401  (registers ExpenseSplit for the relationships below)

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

    # Shared by every row added in one statement import, so the import can be reviewed as a set
    import_batch = Column(String, nullable=True, index=True)

    # Enforces database-level structural constraint to guarantee no duplicates
    transaction_hash = Column(String, unique=True, index=True, nullable=False)