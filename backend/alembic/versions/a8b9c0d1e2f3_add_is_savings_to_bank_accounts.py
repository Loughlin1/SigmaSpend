"""add is_savings to bank accounts

bank_accounts.is_savings marks a savings account, so money leaving it counts as taken out
of savings rather than put in. Existing accounts start unmarked.

Revision ID: a8b9c0d1e2f3
Revises: f7a8b9c0d1e2
Create Date: 2026-12-26 23:00:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = 'a8b9c0d1e2f3'
down_revision: Union[str, Sequence[str], None] = 'f7a8b9c0d1e2'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def _columns() -> set:
    return {c['name'] for c in sa.inspect(op.get_bind()).get_columns('bank_accounts')}


def upgrade() -> None:
    # A plain ADD COLUMN: the table isn't rebuilt, so transactions pointing at it are untouched.
    if 'is_savings' not in _columns():
        op.add_column('bank_accounts', sa.Column('is_savings', sa.Boolean(), nullable=False, server_default='0'))


def downgrade() -> None:
    if 'is_savings' in _columns():
        op.drop_column('bank_accounts', 'is_savings')
