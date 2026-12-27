"""add payslips

payslips holds the figures read from each payslip (never the PDF), and payslip_deductions
any deductions beyond tax, National Insurance and pension. Nothing existing changes.

Revision ID: b9c0d1e2f3a4
Revises: a8b9c0d1e2f3
Create Date: 2026-12-26 23:00:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = 'b9c0d1e2f3a4'
down_revision: Union[str, Sequence[str], None] = 'a8b9c0d1e2f3'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def _tables() -> list:
    return sa.inspect(op.get_bind()).get_table_names()


def upgrade() -> None:
    # The app creates missing tables on startup, so they may already be there.
    existing = _tables()
    if 'payslips' not in existing:
        op.create_table(
            'payslips',
            sa.Column('id', sa.Integer(), primary_key=True),
            sa.Column('employer', sa.String(), nullable=False),
            sa.Column('pay_date', sa.Date(), nullable=False),
            sa.Column('period', sa.String(), nullable=True),
            sa.Column('gross_pay', sa.Numeric(12, 2), nullable=False),
            sa.Column('income_tax', sa.Numeric(12, 2), nullable=True),
            sa.Column('national_insurance', sa.Numeric(12, 2), nullable=True),
            sa.Column('pension_employee', sa.Numeric(12, 2), nullable=True),
            sa.Column('pension_employer', sa.Numeric(12, 2), nullable=True),
            sa.Column('net_pay', sa.Numeric(12, 2), nullable=False),
            sa.Column('pension_before_gross', sa.Boolean(), nullable=False, server_default='0'),
            sa.Column('pension_account_id', sa.Integer(),
                      sa.ForeignKey('investment_accounts.id', ondelete='SET NULL'), nullable=True),
            sa.Column('transaction_id', sa.Integer(),
                      sa.ForeignKey('expenses.id', ondelete='SET NULL'), nullable=True),
            sa.Column('file_hash', sa.String(), nullable=True, unique=True),
            sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.func.now()),
            sa.Column('updated_at', sa.DateTime(timezone=True), server_default=sa.func.now()),
        )
        op.create_index('ix_payslips_id', 'payslips', ['id'])
        op.create_index('ix_payslips_pay_date', 'payslips', ['pay_date'])
    if 'payslip_deductions' not in existing:
        op.create_table(
            'payslip_deductions',
            sa.Column('id', sa.Integer(), primary_key=True),
            sa.Column('payslip_id', sa.Integer(), sa.ForeignKey('payslips.id', ondelete='CASCADE'), nullable=False),
            sa.Column('name', sa.String(), nullable=False),
            sa.Column('amount', sa.Numeric(12, 2), nullable=False),
        )
        op.create_index('ix_payslip_deductions_id', 'payslip_deductions', ['id'])
        op.create_index('ix_payslip_deductions_payslip_id', 'payslip_deductions', ['payslip_id'])


def downgrade() -> None:
    existing = _tables()
    for table in ('payslip_deductions', 'payslips'):
        if table in existing:
            op.drop_table(table)
