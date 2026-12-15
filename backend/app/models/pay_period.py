from sqlalchemy import Column, Integer, Numeric, DateTime, Date
from sqlalchemy.sql import func
from app.database.session import Base


class PayPeriod(Base):
    """The user's pay from `effective_from` (the 1st of a month) until the next period starts.

    Looking back at a month uses the period in effect then, so a pay rise doesn't
    rewrite older months.
    """
    __tablename__ = "pay_periods"

    id = Column(Integer, primary_key=True, index=True)
    effective_from = Column(Date, nullable=False, unique=True, index=True)
    monthly_net_income = Column(Numeric(10, 2), nullable=False, default=0)
    monthly_gross_income = Column(Numeric(10, 2), nullable=True)
    monthly_hours = Column(Numeric(6, 2), nullable=True)
    updated_at = Column(DateTime(timezone=True), server_default=func.now(), onupdate=func.now())
