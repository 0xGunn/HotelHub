"""Housekeeping turnover tasks."""

from __future__ import annotations

from datetime import datetime
from typing import TYPE_CHECKING

from sqlalchemy import CheckConstraint, DateTime, ForeignKey, Integer, String
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.database import Base
from app.core.time import utc_now
from app.models.enums import TaskStatus, sql_in_list

if TYPE_CHECKING:
    from app.models.room import Room


class HousekeepingTask(Base):
    """One turnover job for a room.

    The room's own `housekeeping_status` is the authoritative state the rest of
    the system reads; a task records who is doing the work and when.
    """

    __tablename__ = "housekeeping_tasks"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    room_id: Mapped[int] = mapped_column(
        ForeignKey("rooms.id", ondelete="CASCADE"), nullable=False, index=True
    )

    status: Mapped[str] = mapped_column(String(20), nullable=False, default=TaskStatus.TODO)
    assigned_to: Mapped[str | None] = mapped_column(String(80), nullable=True)

    scheduled_at: Mapped[datetime] = mapped_column(
        DateTime, nullable=False, default=utc_now
    )
    completed_at: Mapped[datetime | None] = mapped_column(DateTime, nullable=True)

    room: Mapped["Room"] = relationship(back_populates="housekeeping_tasks", lazy="joined")

    __table_args__ = (
        CheckConstraint(f"status IN ({sql_in_list(TaskStatus.ALL)})", name="ck_tasks_status"),
    )

    def __repr__(self) -> str:  # pragma: no cover - debugging aid
        return f"<HousekeepingTask room={self.room_id} {self.status}>"
