"""add property_plans

Holds what's typed in on the Property page. A new table only: nothing existing changes.

Revision ID: d1e2f3a4b5c6
Revises: c0d1e2f3a4b5
Create Date: 2026-12-28 12:00:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = 'd1e2f3a4b5c6'
down_revision: Union[str, Sequence[str], None] = 'c0d1e2f3a4b5'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def _exists() -> bool:
    return 'property_plans' in sa.inspect(op.get_bind()).get_table_names()


def upgrade() -> None:
    # The app creates missing tables on startup, so it may already be there.
    if _exists():
        return
    op.create_table(
        'property_plans',
        sa.Column('id', sa.Integer(), primary_key=True),
        sa.Column('choices', sa.JSON(), nullable=False),
        sa.Column('updated_at', sa.DateTime(timezone=True), server_default=sa.func.now()),
    )
    op.create_index('ix_property_plans_id', 'property_plans', ['id'])


def downgrade() -> None:
    if _exists():
        op.drop_table('property_plans')
