from sqlalchemy import Column, Integer, Numeric, DateTime, Date, JSON
from sqlalchemy.sql import func
from app.database.session import Base


class IncomeSettings(Base):
    """Single-row table of settings for the Purchase check and Pay pages.

    Pay itself changes over time, so it lives in pay_periods (see PayPeriod).
    """
    __tablename__ = "income_settings"

    id = Column(Integer, primary_key=True, index=True)
    annual_return_pct = Column(Numeric(5, 2), nullable=False, default=7, server_default="7")
    birth_date = Column(Date, nullable=True)
    retirement_age = Column(Integer, nullable=False, default=67, server_default="67")
    # Categories / subcategories whose money in counts as pay on the Pay page.
    pay_category_ids = Column(JSON, nullable=True)
    updated_at = Column(DateTime(timezone=True), server_default=func.now(), onupdate=func.now())
