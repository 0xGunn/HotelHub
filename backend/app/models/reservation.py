"""Reservations — the heart of the booking engine."""

from __future__ import annotations

from datetime import date, datetime
from typing import TYPE_CHECKING

from sqlalchemy import (
    CheckConstraint,
    Date,
    DateTime,
    ForeignKey,
    Index,
    Integer,
    String,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.database import Base
from app.core.time import utc_now
from app.models.enums import ReservationStatus, sql_in_list

if TYPE_CHECKING:
    from app.models.guest import Guest
    from app.models.payment import Payment
    from app.models.room import Room


class Reservation(Base):
    """A stay, held as the half-open day range `[check_in, check_out)`.

    Two bookings touching at a single day — one checking out on the 14th, the
    next checking in on the 14th — do **not** clash. Overlap is defined in
    `app.services.availability`.

    `nightly_rate_vnd` is snapshotted when the booking is created, so changing
    a room type's list price later never rewrites an existing folio.
    """

    __tablename__ = "reservations"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    confirmation_code: Mapped[str] = mapped_column(
        String(20), unique=True, nullable=False, index=True
    )

    guest_id: Mapped[int] = mapped_column(
        ForeignKey("guests.id", ondelete="CASCADE"), nullable=False, index=True
    )
    room_id: Mapped[int] = mapped_column(
        ForeignKey("rooms.id", ondelete="RESTRICT"), nullable=False, index=True
    )

    check_in: Mapped[date] = mapped_column(Date, nullable=False, index=True)
    check_out: Mapped[date] = mapped_column(Date, nullable=False)
    status: Mapped[str] = mapped_column(
        String(20), nullable=False, default=ReservationStatus.PENDING, index=True
    )

    #: Both amounts are whole VND. `total = nightly_rate * nights`.
    nightly_rate_vnd: Mapped[int] = mapped_column(Integer, nullable=False)
    total_amount_vnd: Mapped[int] = mapped_column(Integer, nullable=False)

    created_at: Mapped[datetime] = mapped_column(
        DateTime, nullable=False, default=utc_now, index=True
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime, nullable=False, default=utc_now, onupdate=utc_now
    )

    guest: Mapped["Guest"] = relationship(back_populates="reservations", lazy="joined")
    room: Mapped["Room"] = relationship(back_populates="reservations", lazy="joined")
    payments: Mapped[list["Payment"]] = relationship(
        back_populates="reservation", cascade="all, delete-orphan"
    )

    __table_args__ = (
        CheckConstraint(
            f"status IN ({sql_in_list(ReservationStatus.ALL)})",
            name="ck_reservations_status",
        ),
        # The database refuses a zero- or negative-length stay even if some
        # future code path forgets to validate it.
        CheckConstraint("check_out > check_in", name="ck_reservations_dates"),
        CheckConstraint("nightly_rate_vnd >= 0", name="ck_reservations_rate_non_negative"),
        CheckConstraint("total_amount_vnd >= 0", name="ck_reservations_total_non_negative"),
        # The index the overlap query runs against (GUIDE.md §6).
        Index("ix_reservations_room_dates", "room_id", "check_in", "check_out", "status"),
    )

    @property
    def nights(self) -> int:
        return (self.check_out - self.check_in).days

    def __repr__(self) -> str:  # pragma: no cover - debugging aid
        return f"<Reservation {self.confirmation_code} {self.status}>"
