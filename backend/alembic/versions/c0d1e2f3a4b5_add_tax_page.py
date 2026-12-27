"""add what the Tax page needs

tax_entries holds income, interest and gains typed in for a tax year. Payslips gain taxable
pay, tax code and NI code; bank accounts gain whether their interest is tax-free; and the
income settings gain which categories count as interest. Existing rows keep their values.

Revision ID: c0d1e2f3a4b5
Revises: b9c0d1e2f3a4
Create Date: 2026-12-27 12:00:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = 'c0d1e2f3a4b5'
down_revision: Union[str, Sequence[str], None] = 'b9c0d1e2f3a4'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def _new_columns() -> list:
    return [
        ('payslips', sa.Column('taxable_pay', sa.Numeric(12, 2), nullable=True)),
        ('payslips', sa.Column('tax_code', sa.String(), nullable=True)),
        ('payslips', sa.Column('ni_code', sa.String(), nullable=True)),
        ('bank_accounts', sa.Column('interest_tax_free', sa.Boolean(), nullable=False, server_default='0')),
        ('income_settings', sa.Column('interest_category_ids', sa.JSON(), nullable=True)),
    ]


def _columns(table: str) -> set:
    return {c['name'] for c in sa.inspect(op.get_bind()).get_columns(table)}


def upgrade() -> None:
    for table, column in _new_columns():
        if column.name not in _columns(table):
            op.add_column(table, column)
    # The app creates missing tables on startup, so it may already be there.
    if 'tax_entries' not in sa.inspect(op.get_bind()).get_table_names():
        op.create_table(
            'tax_entries',
            sa.Column('id', sa.Integer(), primary_key=True),
            sa.Column('start_year', sa.Integer(), nullable=False),
            sa.Column('kind', sa.String(), nullable=False),
            sa.Column('name', sa.String(), nullable=False),
            sa.Column('account_id', sa.Integer(),
                      sa.ForeignKey('investment_accounts.id', ondelete='SET NULL'), nullable=True),
            sa.Column('amount', sa.Numeric(12, 2), nullable=False),
            sa.Column('expenses', sa.Numeric(12, 2), nullable=True),
            sa.Column('tax_free', sa.Boolean(), nullable=False, server_default='0'),
            sa.Column('before_rate_change', sa.Boolean(), nullable=False, server_default='0'),
            sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.func.now()),
            sa.Column('updated_at', sa.DateTime(timezone=True), server_default=sa.func.now()),
        )
        op.create_index('ix_tax_entries_id', 'tax_entries', ['id'])
        op.create_index('ix_tax_entries_start_year', 'tax_entries', ['start_year'])


def downgrade() -> None:
    if 'tax_entries' in sa.inspect(op.get_bind()).get_table_names():
        op.drop_table('tax_entries')
    for table, column in reversed(_new_columns()):
        if column.name in _columns(table):
            with op.batch_alter_table(table) as batch:
                batch.drop_column(column.name)
