"""Room inventory: room types and the rooms themselves."""

from __future__ import annotations

from typing import TYPE_CHECKING

from sqlalchemy import Boolean, CheckConstraint, ForeignKey, Integer, String
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.database import Base
from app.models.enums import HousekeepingStatus, OperationalStatus, sql_in_list

if TYPE_CHECKING:
    from app.models.housekeeping import HousekeepingTask
    from app.models.reservation import Reservation


class RoomType(Base):
    """A sellable category of room, with its list price."""

    __tablename__ = "room_types"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    name: Mapped[str] = mapped_column(String(50), unique=True, nullable=False)

    #: List price per night, in whole VND. Money is never a float.
    base_price_vnd: Mapped[int] = mapped_column(Integer, nullable=False)
    capacity: Mapped[int] = mapped_column(Integer, nullable=False)

    rooms: Mapped[list["Room"]] = relationship(back_populates="room_type")

    __table_args__ = (
        CheckConstraint("base_price_vnd >= 0", name="ck_room_types_price_non_negative"),
        CheckConstraint("capacity > 0", name="ck_room_types_capacity_positive"),
    )

    def __repr__(self) -> str:  # pragma: no cover - debugging aid
        return f"<RoomType {self.name} {self.base_price_vnd} VND>"


class Room(Base):
    """A physical room.

    Rooms are never hard-deleted: a room with booking history is taken out of
    service (`is_active=False` or `operational_status='maintenance'`) so the
    history and its revenue stay intact.
    """

    __tablename__ = "rooms"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    room_number: Mapped[str] = mapped_column(String(20), unique=True, nullable=False, index=True)
    room_type_id: Mapped[int] = mapped_column(
        ForeignKey("room_types.id", ondelete="RESTRICT"), nullable=False, index=True
    )
    floor: Mapped[int] = mapped_column(Integer, nullable=False, default=1)

    #: Listed for booking at all. Unlisting removes the room from availability
    #: searches *and* from the rentable inventory used by occupancy/ADR/RevPAR.
    is_active: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)

    operational_status: Mapped[str] = mapped_column(
        String(20), nullable=False, default=OperationalStatus.AVAILABLE
    )
    housekeeping_status: Mapped[str] = mapped_column(
        String(20), nullable=False, default=HousekeepingStatus.CLEAN
    )

    room_type: Mapped[RoomType] = relationship(back_populates="rooms", lazy="joined")
    reservations: Mapped[list["Reservation"]] = relationship(back_populates="room")
    housekeeping_tasks: Mapped[list["HousekeepingTask"]] = relationship(back_populates="room")

    __table_args__ = (
        CheckConstraint(
            f"operational_status IN ({sql_in_list(OperationalStatus.ALL)})",
            name="ck_rooms_operational_status",
        ),
        CheckConstraint(
            f"housekeeping_status IN ({sql_in_list(HousekeepingStatus.ALL)})",
            name="ck_rooms_housekeeping_status",
        ),
        CheckConstraint("floor > 0", name="ck_rooms_floor_positive"),
    )

    @property
    def is_sellable(self) -> bool:
        """Can this room be sold at all? (Separate from date availability.)"""
        return bool(self.is_active) and self.operational_status != OperationalStatus.MAINTENANCE

    def __repr__(self) -> str:  # pragma: no cover - debugging aid
        return f"<Room {self.room_number}>"
