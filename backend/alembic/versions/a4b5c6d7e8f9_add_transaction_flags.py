"""add transaction_flags

Holds what the checks found worth a look, and what's been dismissed. A new table only:
nothing existing changes.

Revision ID: a4b5c6d7e8f9
Revises: f3a4b5c6d7e8
Create Date: 2026-12-29 20:00:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = 'a4b5c6d7e8f9'
down_revision: Union[str, Sequence[str], None] = 'f3a4b5c6d7e8'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def _exists() -> bool:
    return 'transaction_flags' in sa.inspect(op.get_bind()).get_table_names()


def upgrade() -> None:
    # The app creates missing tables on startup, so it may already be there.
    if _exists():
        return
    op.create_table(
        'transaction_flags',
        sa.Column('id', sa.Integer(), primary_key=True),
        sa.Column('expense_id', sa.Integer(), sa.ForeignKey('expenses.id', ondelete='CASCADE'), nullable=False),
        sa.Column('kind', sa.String(), nullable=False),
        sa.Column('dismissed', sa.Boolean(), nullable=False),
        sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.func.now()),
        sa.Column('amount', sa.Float(), nullable=False),
        sa.Column('category_id', sa.Integer(), sa.ForeignKey('categories.id', ondelete='CASCADE'), nullable=True),
        sa.Column('other_id', sa.Integer(), sa.ForeignKey('expenses.id', ondelete='CASCADE'), nullable=True),
        sa.Column('typical_amount', sa.Float(), nullable=True),
        sa.Column('typical_for', sa.String(), nullable=True),
        sa.Column('suggested_category_id', sa.Integer(), sa.ForeignKey('categories.id', ondelete='CASCADE'), nullable=True),
        sa.Column('confidence', sa.Float(), nullable=True),
        sa.UniqueConstraint('expense_id', 'kind', name='uq_flag_expense_kind'),
    )
    op.create_index('ix_transaction_flags_id', 'transaction_flags', ['id'])
    op.create_index('ix_transaction_flags_expense_id', 'transaction_flags', ['expense_id'])
    op.create_index('ix_transaction_flags_other_id', 'transaction_flags', ['other_id'])


def downgrade() -> None:
    if _exists():
        op.drop_table('transaction_flags')
