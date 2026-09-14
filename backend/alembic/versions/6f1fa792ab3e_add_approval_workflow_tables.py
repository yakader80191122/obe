"""add approval workflow tables

Revision ID: 6f1fa792ab3e
Revises: d6492dd4673c
Create Date: 2026-09-11 10:04:46.432380

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql


# revision identifiers, used by Alembic.
revision: str = '6f1fa792ab3e'
down_revision: Union[str, Sequence[str], None] = 'd6492dd4673c'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    # Safely alter role enum for Postgres
    op.execute("ALTER TYPE role ADD VALUE IF NOT EXISTS 'module_coordinator'")
    op.execute("ALTER TYPE role ADD VALUE IF NOT EXISTS 'bos'")

    # Create new enums safely if not existing
    approval_state_enum = postgresql.ENUM('DRAFT', 'SUBMITTED', 'MODULE_COORDINATOR', 'HOD_APPROVED', 'BOS_APPROVED', name='approval_state', create_type=False)
    approval_action_enum = postgresql.ENUM('SUBMIT', 'APPROVE_MC', 'APPROVE_HOD', 'APPROVE_BOS', 'REJECT', 'REQUEST_CHANGES', name='approval_action', create_type=False)
    role_enum = postgresql.ENUM('super_admin', 'iqac', 'hod', 'module_coordinator', 'bos', 'faculty', name='role', create_type=False)

    op.execute("DO $$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'approval_state') THEN CREATE TYPE approval_state AS ENUM ('DRAFT', 'SUBMITTED', 'MODULE_COORDINATOR', 'HOD_APPROVED', 'BOS_APPROVED'); END IF; END $$;")
    op.execute("DO $$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'approval_action') THEN CREATE TYPE approval_action AS ENUM ('SUBMIT', 'APPROVE_MC', 'APPROVE_HOD', 'APPROVE_BOS', 'REJECT', 'REQUEST_CHANGES'); END IF; END $$;")

    op.create_table(
        'approval_workflows',
        sa.Column('id', sa.Integer(), nullable=False),
        sa.Column('entity_type', sa.String(length=50), nullable=False),
        sa.Column('entity_id', sa.Integer(), nullable=False),
        sa.Column('current_state', approval_state_enum, nullable=False),
        sa.Column('submitted_by_id', sa.Integer(), nullable=True),
        sa.Column('tenant_id', sa.Integer(), nullable=False),
        sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
        sa.Column('updated_at', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
        sa.ForeignKeyConstraint(['submitted_by_id'], ['users.id'], ),
        sa.ForeignKeyConstraint(['tenant_id'], ['colleges.id'], ),
        sa.PrimaryKeyConstraint('id'),
        sa.UniqueConstraint('tenant_id', 'entity_type', 'entity_id', name='uq_workflow_entity')
    )
    op.create_index(op.f('ix_approval_workflows_entity_id'), 'approval_workflows', ['entity_id'], unique=False)
    op.create_index(op.f('ix_approval_workflows_entity_type'), 'approval_workflows', ['entity_type'], unique=False)
    op.create_index(op.f('ix_approval_workflows_tenant_id'), 'approval_workflows', ['tenant_id'], unique=False)

    op.create_table(
        'approval_audit_logs',
        sa.Column('id', sa.Integer(), nullable=False),
        sa.Column('workflow_id', sa.Integer(), nullable=False),
        sa.Column('from_state', approval_state_enum, nullable=False),
        sa.Column('to_state', approval_state_enum, nullable=False),
        sa.Column('action', approval_action_enum, nullable=False),
        sa.Column('performed_by_id', sa.Integer(), nullable=False),
        sa.Column('performed_by_role', role_enum, nullable=False),
        sa.Column('comments', sa.Text(), nullable=True),
        sa.Column('tenant_id', sa.Integer(), nullable=False),
        sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
        sa.Column('updated_at', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
        sa.ForeignKeyConstraint(['performed_by_id'], ['users.id'], ),
        sa.ForeignKeyConstraint(['tenant_id'], ['colleges.id'], ),
        sa.ForeignKeyConstraint(['workflow_id'], ['approval_workflows.id'], ondelete='CASCADE'),
        sa.PrimaryKeyConstraint('id')
    )
    op.create_index(op.f('ix_approval_audit_logs_tenant_id'), 'approval_audit_logs', ['tenant_id'], unique=False)
    op.create_index(op.f('ix_approval_audit_logs_workflow_id'), 'approval_audit_logs', ['workflow_id'], unique=False)


def downgrade() -> None:
    op.drop_index(op.f('ix_approval_audit_logs_workflow_id'), table_name='approval_audit_logs')
    op.drop_index(op.f('ix_approval_audit_logs_tenant_id'), table_name='approval_audit_logs')
    op.drop_table('approval_audit_logs')
    op.drop_index(op.f('ix_approval_workflows_tenant_id'), table_name='approval_workflows')
    op.drop_index(op.f('ix_approval_workflows_entity_type'), table_name='approval_workflows')
    op.drop_index(op.f('ix_approval_workflows_entity_id'), table_name='approval_workflows')
    op.drop_table('approval_workflows')
