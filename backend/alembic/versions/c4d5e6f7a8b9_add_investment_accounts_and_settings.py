"""add investment accounts, their balances, and investment settings

investment_accounts holds investment and savings accounts (an ISA, a pension, a
savings pot...), apart from bank accounts. account_balances holds what each was
worth on a date, so the Investments page can total them and show them over time.
income_settings gains the categories whose money out counts as investing or saving
(null = not chosen yet, so the page suggests some) and the interest rate assumed
on cash savings.

The app creates missing tables at startup, so a database started on this code
before migrating may already have the two new tables (left alone here), or an
empty balance_snapshots table from an unreleased draft of this change (dropped).

Revision ID: c4d5e6f7a8b9
Revises: b3c4d5e6f7a8
Create Date: 2026-12-17 15:00:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = 'c4d5e6f7a8b9'
down_revision: Union[str, Sequence[str], None] = 'b3c4d5e6f7a8'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    conn = op.get_bind()
    tables = set(sa.inspect(conn).get_table_names())

    # An unreleased draft of this change had a balance_snapshots table; drop it only if empty.
    if 'balance_snapshots' in tables:
        if not conn.execute(sa.text("SELECT COUNT(*) FROM balance_snapshots")).scalar():
            op.drop_table('balance_snapshots')

    if 'investment_accounts' not in tables:
        _create_accounts_table()
    if 'account_balances' not in tables:
        _create_balances_table()

    with op.batch_alter_table('income_settings') as batch_op:
        batch_op.add_column(sa.Column('investment_category_ids', sa.JSON(), nullable=True))
        batch_op.add_column(sa.Column('savings_category_ids', sa.JSON(), nullable=True))
        batch_op.add_column(sa.Column('savings_interest_pct', sa.Numeric(precision=5, scale=2), nullable=False, server_default='0'))


def _create_accounts_table() -> None:
    op.create_table(
        'investment_accounts',
        sa.Column('id', sa.Integer(), nullable=False),
        sa.Column('name', sa.String(), nullable=False),
        sa.Column('provider', sa.String(), nullable=True),
        sa.Column('kind', sa.String(), nullable=False, server_default='investments'),
        sa.Column('is_closed', sa.Boolean(), nullable=False, server_default='0'),
        sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.func.now()),
        sa.PrimaryKeyConstraint('id'),
        sa.UniqueConstraint('name', name='uq_investment_accounts_name'),
    )
    op.create_index('ix_investment_accounts_id', 'investment_accounts', ['id'])


def _create_balances_table() -> None:
    op.create_table(
        'account_balances',
        sa.Column('id', sa.Integer(), nullable=False),
        sa.Column('account_id', sa.Integer(), nullable=False),
        sa.Column('date', sa.Date(), nullable=False),
        sa.Column('balance', sa.Numeric(precision=14, scale=2), nullable=False),
        sa.Column('updated_at', sa.DateTime(timezone=True), server_default=sa.func.now()),
        sa.ForeignKeyConstraint(['account_id'], ['investment_accounts.id'], ondelete='CASCADE'),
        sa.PrimaryKeyConstraint('id'),
        sa.UniqueConstraint('account_id', 'date', name='uq_account_balances_account_date'),
    )
    op.create_index('ix_account_balances_id', 'account_balances', ['id'])
    op.create_index('ix_account_balances_account_id', 'account_balances', ['account_id'])
    op.create_index('ix_account_balances_date', 'account_balances', ['date'])


def downgrade() -> None:
    with op.batch_alter_table('income_settings') as batch_op:
        batch_op.drop_column('savings_interest_pct')
        batch_op.drop_column('savings_category_ids')
        batch_op.drop_column('investment_category_ids')

    # IF EXISTS: tables made by the app at startup have no separately named indexes.
    for index in ('ix_account_balances_date', 'ix_account_balances_account_id', 'ix_account_balances_id',
                  'ix_investment_accounts_id'):
        op.execute(f'DROP INDEX IF EXISTS {index}')
    op.execute('DROP TABLE IF EXISTS account_balances')
    op.execute('DROP TABLE IF EXISTS investment_accounts')
