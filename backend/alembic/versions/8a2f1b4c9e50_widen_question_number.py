"""widen question number column

Revision ID: 8a2f1b4c9e50
Revises: 3e4b7c891f20
Create Date: 2026-09-16 16:35:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = '8a2f1b4c9e50'
down_revision: Union[str, Sequence[str], None] = '3e4b7c891f20'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.alter_column('questions', 'number',
               existing_type=sa.VARCHAR(length=20),
               type_=sa.String(length=120),
               existing_nullable=False)


def downgrade() -> None:
    op.alter_column('questions', 'number',
               existing_type=sa.String(length=120),
               type_=sa.VARCHAR(length=20),
               existing_nullable=False)
