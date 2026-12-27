from sqlalchemy import Boolean, Column, DateTime, ForeignKey, Integer, Numeric, String
from sqlalchemy.sql import func

from app.database.session import Base


class TaxEntry(Base):
    """Income, interest or a capital gain typed in on the Tax page for one tax year. Pay comes
    from payslips and bank interest from transactions, so neither is stored here."""
    __tablename__ = "tax_entries"

    id = Column(Integer, primary_key=True, index=True)
    start_year = Column(Integer, nullable=False, index=True)  # 2026 for 2026/27
    kind = Column(String, nullable=False)  # see TAX_KINDS in schemas/tax.py
    name = Column(String, nullable=False)
    # The investment account a gain was made in. Its name is kept if the account is deleted.
    account_id = Column(Integer, ForeignKey("investment_accounts.id", ondelete="SET NULL"), nullable=True)
    amount = Column(Numeric(12, 2), nullable=False)  # negative only for a capital loss
    expenses = Column(Numeric(12, 2), nullable=True)  # self-employment and rental
    tax_free = Column(Boolean, nullable=False, default=False, server_default="0")  # e.g. in an ISA
    # 2024/25 only: sold before 30 October 2024, when Capital Gains Tax rates went up.
    before_rate_change = Column(Boolean, nullable=False, default=False, server_default="0")
    created_at = Column(DateTime(timezone=True), server_default=func.now())
    updated_at = Column(DateTime(timezone=True), server_default=func.now(), onupdate=func.now())
