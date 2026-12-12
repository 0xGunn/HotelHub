"""Operator accounts and revocable sessions."""
from alembic import op
import sqlalchemy as sa
revision = "20261210_auth"
down_revision = "fe55639588bb"
branch_labels = None
depends_on = None

def upgrade():
    op.create_table("users", sa.Column("id", sa.Integer(), primary_key=True), sa.Column("email", sa.String(160), nullable=False, unique=True), sa.Column("name", sa.String(120), nullable=False), sa.Column("password_hash", sa.String(256), nullable=False), sa.Column("failed_attempts", sa.Integer(), nullable=False), sa.Column("locked_until", sa.DateTime(), nullable=True))
    op.create_table("auth_sessions", sa.Column("token_hash", sa.String(64), primary_key=True), sa.Column("user_id", sa.Integer(), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False), sa.Column("expires_at", sa.DateTime(), nullable=False))

def downgrade():
    op.drop_table("auth_sessions")
    op.drop_table("users")
