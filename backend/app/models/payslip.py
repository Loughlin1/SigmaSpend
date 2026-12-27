from sqlalchemy import Boolean, Column, Date, DateTime, ForeignKey, Integer, Numeric, String
from sqlalchemy.orm import relationship
from sqlalchemy.sql import func

from app.database.session import Base


class Payslip(Base):
    """The figures from one payslip. The PDF itself is never stored, only a fingerprint of it
    (`file_hash`) so the same file isn't added twice. A figure left empty wasn't on the payslip."""
    __tablename__ = "payslips"

    id = Column(Integer, primary_key=True, index=True)
    employer = Column(String, nullable=False)
    pay_date = Column(Date, nullable=False, index=True)
    period = Column(String, nullable=True)  # as printed, e.g. "September 2026" or "Month 6"
    gross_pay = Column(Numeric(12, 2), nullable=False)
    taxable_pay = Column(Numeric(12, 2), nullable=True)  # the pay income tax is worked out on
    income_tax = Column(Numeric(12, 2), nullable=True)
    national_insurance = Column(Numeric(12, 2), nullable=True)
    pension_employee = Column(Numeric(12, 2), nullable=True)
    pension_employer = Column(Numeric(12, 2), nullable=True)
    net_pay = Column(Numeric(12, 2), nullable=False)
    tax_code = Column(String, nullable=True)  # e.g. "1257L"
    ni_code = Column(String, nullable=True)  # National Insurance category letter, e.g. "A"
    # Salary sacrifice where the gross pay shown is already less the pension.
    pension_before_gross = Column(Boolean, nullable=False, default=False, server_default="0")
    # The investment account the pension contributions go into, if they should count there.
    pension_account_id = Column(Integer, ForeignKey("investment_accounts.id", ondelete="SET NULL"), nullable=True)
    # The bank transaction the user picked. Empty = found automatically each time.
    transaction_id = Column(Integer, ForeignKey("expenses.id", ondelete="SET NULL"), nullable=True)
    file_hash = Column(String, nullable=True, unique=True)
    created_at = Column(DateTime(timezone=True), server_default=func.now())
    updated_at = Column(DateTime(timezone=True), server_default=func.now(), onupdate=func.now())

    deductions = relationship(
        "PayslipDeduction", back_populates="payslip", cascade="all, delete-orphan", order_by="PayslipDeduction.id",
    )


class PayslipDeduction(Base):
    """Any other deduction on a payslip, e.g. a student loan. Negative for a refund."""
    __tablename__ = "payslip_deductions"

    id = Column(Integer, primary_key=True, index=True)
    payslip_id = Column(Integer, ForeignKey("payslips.id", ondelete="CASCADE"), nullable=False, index=True)
    name = Column(String, nullable=False)
    amount = Column(Numeric(12, 2), nullable=False)

    payslip = relationship("Payslip", back_populates="deductions")
