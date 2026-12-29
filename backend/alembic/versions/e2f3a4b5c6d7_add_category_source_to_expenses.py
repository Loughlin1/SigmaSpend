"""add category_source to expenses

Records whether a rule or the user chose each category. Existing rows stay NULL
(not recorded): nothing existing changes.

Revision ID: e2f3a4b5c6d7
Revises: d1e2f3a4b5c6
Create Date: 2026-12-29 12:00:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = 'e2f3a4b5c6d7'
down_revision: Union[str, Sequence[str], None] = 'd1e2f3a4b5c6'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column('expenses', sa.Column('category_source', sa.String(), nullable=True))


def downgrade() -> None:
    with op.batch_alter_table('expenses') as batch_op:
        batch_op.drop_column('category_source')
