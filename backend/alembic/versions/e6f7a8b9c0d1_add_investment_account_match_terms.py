"""add match terms to investment accounts

investment_accounts.match_terms holds words that appear in the descriptions of an
account's transactions (e.g. "VANGUARD", "VG ISA"). Transactions in the investing and
saving categories that mention one are linked to that account.

Revision ID: e6f7a8b9c0d1
Revises: d5e6f7a8b9c0
Create Date: 2026-12-17 21:00:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = 'e6f7a8b9c0d1'
down_revision: Union[str, Sequence[str], None] = 'd5e6f7a8b9c0'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def _columns() -> set:
    return {c['name'] for c in sa.inspect(op.get_bind()).get_columns('investment_accounts')}


def upgrade() -> None:
    # A plain ADD COLUMN: the table isn't rebuilt, so balances and group memberships
    # pointing at it are untouched.
    if 'match_terms' not in _columns():
        op.add_column('investment_accounts', sa.Column('match_terms', sa.JSON(), nullable=True))


def downgrade() -> None:
    if 'match_terms' in _columns():
        with op.batch_alter_table('investment_accounts') as batch:
            batch.drop_column('match_terms')
