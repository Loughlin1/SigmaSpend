from sqlalchemy import JSON, Boolean, Column, Date, DateTime, ForeignKey, Integer, Numeric, String, Table, UniqueConstraint
from sqlalchemy.orm import relationship
from sqlalchemy.sql import func
from app.database.session import Base

# Which accounts are in which group. An account can be in any number of groups.
investment_group_members = Table(
    "investment_group_members",
    Base.metadata,
    Column("group_id", Integer, ForeignKey("investment_account_groups.id", ondelete="CASCADE"), primary_key=True),
    Column("account_id", Integer, ForeignKey("investment_accounts.id", ondelete="CASCADE"), primary_key=True),
)


class InvestmentAccount(Base):
    """An investment or savings account (an ISA, a pension, a savings pot...), kept apart
    from bank accounts: it has no transactions, only balances you enter from time to time."""
    __tablename__ = "investment_accounts"

    id = Column(Integer, primary_key=True, index=True)
    name = Column(String, nullable=False, unique=True)
    provider = Column(String, nullable=True)
    kind = Column(String, nullable=False, default="investments")  # 'investments' | 'savings'
    # A closed account keeps its history but isn't offered when you update balances.
    is_closed = Column(Boolean, nullable=False, default=False, server_default="0")
    # Words in the descriptions of this account's transactions (e.g. "VANGUARD"): a
    # transaction in an investing or saving category that mentions one is linked to it.
    match_terms = Column(JSON, nullable=True)
    created_at = Column(DateTime(timezone=True), server_default=func.now())

    balances = relationship(
        "AccountBalance", back_populates="account", cascade="all, delete-orphan",
    )
    groups = relationship("InvestmentAccountGroup", secondary=investment_group_members, back_populates="accounts")

    @property
    def group_ids(self):
        return sorted(g.id for g in self.groups)


class AccountBalance(Base):
    """What one account was worth on a date. It applies until the account's next balance."""
    __tablename__ = "account_balances"
    __table_args__ = (UniqueConstraint("account_id", "date", name="uq_account_balances_account_date"),)

    id = Column(Integer, primary_key=True, index=True)
    account_id = Column(Integer, ForeignKey("investment_accounts.id", ondelete="CASCADE"), nullable=False, index=True)
    date = Column(Date, nullable=False, index=True)
    balance = Column(Numeric(14, 2), nullable=False)
    updated_at = Column(DateTime(timezone=True), server_default=func.now(), onupdate=func.now())

    account = relationship("InvestmentAccount", back_populates="balances")


class InvestmentAccountGroup(Base):
    """A named set of investment accounts (e.g. "Retirement": a pension and a SIPP),
    totalled together on the Investments page. Groups may overlap."""
    __tablename__ = "investment_account_groups"

    id = Column(Integer, primary_key=True, index=True)
    name = Column(String, nullable=False, unique=True)
    created_at = Column(DateTime(timezone=True), server_default=func.now())

    accounts = relationship(
        "InvestmentAccount", secondary=investment_group_members, back_populates="groups",
        order_by="InvestmentAccount.id",
    )
