from sqlalchemy import Column, Integer, Numeric, DateTime, Date, JSON
from sqlalchemy.sql import func
from app.database.session import Base


class IncomeSettings(Base):
    """Single-row table of settings for the Purchase check, Pay, Investments and Tax pages.

    Pay itself changes over time, so it lives in pay_periods (see PayPeriod).
    """
    __tablename__ = "income_settings"

    id = Column(Integer, primary_key=True, index=True)
    annual_return_pct = Column(Numeric(5, 2), nullable=False, default=7, server_default="7")
    birth_date = Column(Date, nullable=True)
    retirement_age = Column(Integer, nullable=False, default=67, server_default="67")
    # Categories / subcategories whose money in counts as pay on the Pay page.
    pay_category_ids = Column(JSON, nullable=True)
    # Categories / subcategories whose money out counts as investing or saving on the
    # Investments page. None = never chosen, so the page suggests some.
    investment_category_ids = Column(JSON, nullable=True)
    savings_category_ids = Column(JSON, nullable=True)
    # Categories / subcategories whose money in is interest on the Tax page. None = never chosen.
    interest_category_ids = Column(JSON, nullable=True)
    # Yearly interest assumed on cash savings in projections, in %.
    savings_interest_pct = Column(Numeric(5, 2), nullable=False, default=0, server_default="0")
    updated_at = Column(DateTime(timezone=True), server_default=func.now(), onupdate=func.now())
