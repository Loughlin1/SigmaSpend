"""add import_batch to expenses

Tags every transaction added by one statement import with a shared id, so the
import pop-up can link straight to just those transactions.

Revision ID: b3c4d5e6f7a8
Revises: a7b8c9d0e1f2
Create Date: 2026-12-17 12:00:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = 'b3c4d5e6f7a8'
down_revision: Union[str, Sequence[str], None] = 'a7b8c9d0e1f2'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    with op.batch_alter_table('expenses') as batch_op:
        batch_op.add_column(sa.Column('import_batch', sa.String(), nullable=True))
        batch_op.create_index('ix_expenses_import_batch', ['import_batch'])


def downgrade() -> None:
    with op.batch_alter_table('expenses') as batch_op:
        batch_op.drop_index('ix_expenses_import_batch')
        batch_op.drop_column('import_batch')
