"""add investment account groups

investment_account_groups holds named sets of investment accounts (e.g.
"Retirement"), totalled together on the Investments page; investment_group_members
says which accounts are in which group. An account can be in several groups.

The app creates missing tables at startup, so either table may already exist on a
database started on this code before migrating; existing tables are left alone.

Revision ID: d5e6f7a8b9c0
Revises: c4d5e6f7a8b9
Create Date: 2026-12-17 18:00:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = 'd5e6f7a8b9c0'
down_revision: Union[str, Sequence[str], None] = 'c4d5e6f7a8b9'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    tables = set(sa.inspect(op.get_bind()).get_table_names())
    if 'investment_account_groups' not in tables:
        op.create_table(
            'investment_account_groups',
            sa.Column('id', sa.Integer(), nullable=False),
            sa.Column('name', sa.String(), nullable=False),
            sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.func.now()),
            sa.PrimaryKeyConstraint('id'),
            sa.UniqueConstraint('name', name='uq_investment_account_groups_name'),
        )
        op.create_index('ix_investment_account_groups_id', 'investment_account_groups', ['id'])
    if 'investment_group_members' not in tables:
        op.create_table(
            'investment_group_members',
            sa.Column('group_id', sa.Integer(), nullable=False),
            sa.Column('account_id', sa.Integer(), nullable=False),
            sa.ForeignKeyConstraint(['group_id'], ['investment_account_groups.id'], ondelete='CASCADE'),
            sa.ForeignKeyConstraint(['account_id'], ['investment_accounts.id'], ondelete='CASCADE'),
            sa.PrimaryKeyConstraint('group_id', 'account_id'),
        )


def downgrade() -> None:
    op.execute('DROP TABLE IF EXISTS investment_group_members')
    op.execute('DROP INDEX IF EXISTS ix_investment_account_groups_id')
    op.execute('DROP TABLE IF EXISTS investment_account_groups')
