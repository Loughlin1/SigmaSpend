from sqlalchemy import Column, Float, ForeignKey, Integer
from sqlalchemy.orm import relationship

from app.database.session import Base


class ExpenseSplit(Base):
    """One part of a transaction that is split across categories, or that pays back an
    earlier purchase. A transaction has either no parts (its own category applies) or parts
    that add up to its amount.

    A part with `repays_id` is a payback: it counts on that purchase's date. While the
    purchase isn't split itself, the part also follows the purchase's category and holiday,
    so its own copies are only used once the purchase is split.
    """
    __tablename__ = "expense_splits"

    id = Column(Integer, primary_key=True, index=True)
    expense_id = Column(Integer, ForeignKey("expenses.id", ondelete="CASCADE"), nullable=False, index=True)
    position = Column(Integer, nullable=False, default=0)
    amount = Column(Float, nullable=False)
    category_id = Column(Integer, ForeignKey("categories.id", ondelete="SET NULL"), nullable=True)
    holiday_id = Column(Integer, ForeignKey("holidays.id", ondelete="SET NULL"), nullable=True)
    repays_id = Column(Integer, ForeignKey("expenses.id", ondelete="SET NULL"), nullable=True, index=True)

    expense = relationship("Expense", foreign_keys=[expense_id], back_populates="splits")
    repays = relationship("Expense", foreign_keys=[repays_id], viewonly=True)
    category_rel = relationship("Category", uselist=False)
    holiday_rel = relationship("Holiday", uselist=False)

    @property
    def _source(self):
        """Where the category and holiday come from: the purchase paid back, or this part."""
        return self.repays if self.repays is not None and not self.repays.splits else self

    @property
    def effective_category(self):
        return self._source.category_rel

    @property
    def effective_category_id(self):
        return self._source.category_id

    @property
    def effective_holiday_id(self):
        return self._source.holiday_id

    @property
    def holiday_name(self):
        holiday = self._source.holiday_rel
        return holiday.name if holiday else None

    @property
    def category_path(self):
        cat = self.effective_category
        if cat is None:
            return "Uncategorized"
        return f"{cat.parent.name} > {cat.name}" if cat.parent else cat.name
