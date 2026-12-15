"""add pay_periods (pay history) and purchase check settings

Pay moves out of the single-row income_settings table into pay_periods, so each
month can be looked at with the pay that applied then. The existing take-home pay
becomes the first period, starting in the month of the earliest transaction (or
this month if there are none), so past months keep the pay they showed before.

income_settings keeps only planning settings: expected return, date of birth and
retirement age.

Revision ID: f1a2b3c4d5e6
Revises: dc179d43ecd1
Create Date: 2026-12-15

"""
from datetime import date
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa

revision: str = 'f1a2b3c4d5e6'
down_revision: Union[str, Sequence[str], None] = 'dc179d43ecd1'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        'pay_periods',
        sa.Column('id', sa.Integer(), nullable=False),
        sa.Column('effective_from', sa.Date(), nullable=False),
        sa.Column('monthly_net_income', sa.Numeric(precision=10, scale=2), nullable=False, server_default='0'),
        sa.Column('monthly_gross_income', sa.Numeric(precision=10, scale=2), nullable=True),
        sa.Column('monthly_hours', sa.Numeric(precision=6, scale=2), nullable=True),
        sa.Column('updated_at', sa.DateTime(timezone=True), server_default=sa.func.now()),
        sa.PrimaryKeyConstraint('id'),
    )
    op.create_index('ix_pay_periods_id', 'pay_periods', ['id'])
    op.create_index('ix_pay_periods_effective_from', 'pay_periods', ['effective_from'], unique=True)

    conn = op.get_bind()
    net = conn.execute(sa.text("SELECT monthly_net_income FROM income_settings ORDER BY id LIMIT 1")).scalar()
    if net is not None and float(net) > 0:
        first = conn.execute(sa.text("SELECT MIN(date) FROM expenses")).scalar()
        if first:
            start = date.fromisoformat(str(first)[:10]).replace(day=1)
        else:
            start = date.today().replace(day=1)
        conn.execute(
            sa.text("INSERT INTO pay_periods (effective_from, monthly_net_income) VALUES (:start, :net)"),
            {"start": start.isoformat(), "net": net},
        )

    with op.batch_alter_table('income_settings') as batch_op:
        batch_op.add_column(sa.Column('annual_return_pct', sa.Numeric(precision=5, scale=2), nullable=False, server_default='7'))
        batch_op.add_column(sa.Column('birth_date', sa.Date(), nullable=True))
        batch_op.add_column(sa.Column('retirement_age', sa.Integer(), nullable=False, server_default='67'))
        batch_op.drop_column('monthly_net_income')


def downgrade() -> None:
    with op.batch_alter_table('income_settings') as batch_op:
        batch_op.add_column(sa.Column('monthly_net_income', sa.Numeric(precision=10, scale=2), nullable=False, server_default='0'))
        batch_op.drop_column('retirement_age')
        batch_op.drop_column('birth_date')
        batch_op.drop_column('annual_return_pct')

    # Keep the latest pay as the single take-home figure.
    conn = op.get_bind()
    net = conn.execute(sa.text(
        "SELECT monthly_net_income FROM pay_periods ORDER BY effective_from DESC LIMIT 1"
    )).scalar()
    if net is not None:
        conn.execute(sa.text("UPDATE income_settings SET monthly_net_income = :net"), {"net": net})

    op.drop_index('ix_pay_periods_effective_from', table_name='pay_periods')
    op.drop_index('ix_pay_periods_id', table_name='pay_periods')
    op.drop_table('pay_periods')
