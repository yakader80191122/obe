"""add rubric evaluation engine fields

Revision ID: 3e4b7c891f20
Revises: 6f1fa792ab3e
Create Date: 2026-09-16 11:30:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = '3e4b7c891f20'
down_revision: Union[str, Sequence[str], None] = '6f1fa792ab3e'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column('rubrics', sa.Column('component_type', sa.String(length=50), nullable=True))
    op.add_column('rubric_criteria', sa.Column('performance_levels', sa.JSON(), nullable=True))
    op.add_column('assessments', sa.Column('component_type', sa.String(length=50), nullable=True))


def downgrade() -> None:
    op.drop_column('assessments', 'component_type')
    op.drop_column('rubric_criteria', 'performance_levels')
    op.drop_column('rubrics', 'component_type')
