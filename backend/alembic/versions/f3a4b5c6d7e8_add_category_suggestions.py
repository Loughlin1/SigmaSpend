"""add category_suggestions

Holds the classifier's suggested categories and whether each was accepted. A new table
only: nothing existing changes.

Revision ID: f3a4b5c6d7e8
Revises: e2f3a4b5c6d7
Create Date: 2026-12-29 18:00:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = 'f3a4b5c6d7e8'
down_revision: Union[str, Sequence[str], None] = 'e2f3a4b5c6d7'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def _exists() -> bool:
    return 'category_suggestions' in sa.inspect(op.get_bind()).get_table_names()


def upgrade() -> None:
    # The app creates missing tables on startup, so it may already be there.
    if _exists():
        return
    op.create_table(
        'category_suggestions',
        sa.Column('id', sa.Integer(), primary_key=True),
        sa.Column('expense_id', sa.Integer(), sa.ForeignKey('expenses.id', ondelete='CASCADE'), nullable=False),
        sa.Column('category_id', sa.Integer(), sa.ForeignKey('categories.id', ondelete='CASCADE'), nullable=False),
        sa.Column('confidence', sa.Float(), nullable=False),
        sa.Column('status', sa.String(), nullable=False),
        sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.func.now()),
        sa.UniqueConstraint('expense_id', 'category_id', name='uq_suggestion_expense_category'),
    )
    op.create_index('ix_category_suggestions_id', 'category_suggestions', ['id'])
    op.create_index('ix_category_suggestions_expense_id', 'category_suggestions', ['expense_id'])
    op.create_index('ix_category_suggestions_status', 'category_suggestions', ['status'])


def downgrade() -> None:
    if _exists():
        op.drop_table('category_suggestions')
