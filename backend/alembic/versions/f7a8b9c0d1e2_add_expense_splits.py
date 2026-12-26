"""add expense splits

expense_splits holds the parts of a transaction that covers several categories, and the
links from a payback to the purchases it pays back. Existing transactions have no parts
and count exactly as before.

Revision ID: f7a8b9c0d1e2
Revises: e6f7a8b9c0d1
Create Date: 2026-12-26 22:00:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = 'f7a8b9c0d1e2'
down_revision: Union[str, Sequence[str], None] = 'e6f7a8b9c0d1'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def _has_table() -> bool:
    return 'expense_splits' in sa.inspect(op.get_bind()).get_table_names()


def upgrade() -> None:
    # The app creates missing tables on startup, so it may already be there.
    if _has_table():
        return
    op.create_table(
        'expense_splits',
        sa.Column('id', sa.Integer(), primary_key=True),
        sa.Column('expense_id', sa.Integer(), sa.ForeignKey('expenses.id', ondelete='CASCADE'), nullable=False),
        sa.Column('position', sa.Integer(), nullable=False),
        sa.Column('amount', sa.Float(), nullable=False),
        sa.Column('category_id', sa.Integer(), sa.ForeignKey('categories.id', ondelete='SET NULL'), nullable=True),
        sa.Column('holiday_id', sa.Integer(), sa.ForeignKey('holidays.id', ondelete='SET NULL'), nullable=True),
        sa.Column('repays_id', sa.Integer(), sa.ForeignKey('expenses.id', ondelete='SET NULL'), nullable=True),
    )
    op.create_index('ix_expense_splits_id', 'expense_splits', ['id'])
    op.create_index('ix_expense_splits_expense_id', 'expense_splits', ['expense_id'])
    op.create_index('ix_expense_splits_repays_id', 'expense_splits', ['repays_id'])


def downgrade() -> None:
    if _has_table():
        op.drop_table('expense_splits')
