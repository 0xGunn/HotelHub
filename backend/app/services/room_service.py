"""Room inventory management."""

from __future__ import annotations

from sqlalchemy import Select, select
from sqlalchemy.orm import Session

from app.models.enums import HousekeepingStatus, OperationalStatus, ReservationStatus
from app.models.reservation import Reservation
from app.models.room import Room, RoomType
from app.services.errors import NotFoundError, ValidationError


def get_room(db: Session, room_id: int) -> Room:
    room = db.get(Room, room_id)
    if room is None:
        raise NotFoundError(f"Room {room_id} does not exist.")
    return room


def get_room_type(db: Session, room_type_id: int) -> RoomType:
    room_type = db.get(RoomType, room_type_id)
    if room_type is None:
        raise NotFoundError(f"Room type {room_type_id} does not exist.")
    return room_type


def _assert_number_available(db: Session, room_number: str, exclude_id: int | None = None) -> None:
    query = select(Room).where(Room.room_number == room_number)
    if exclude_id is not None:
        query = query.where(Room.id != exclude_id)
    if db.scalars(query).unique().first() is not None:
        raise ValidationError(f"Room {room_number} already exists.", room_number=room_number)


def create_room(
    db: Session,
    *,
    room_number: str,
    room_type_id: int,
    floor: int = 1,
    is_active: bool = True,
    operational_status: str = OperationalStatus.AVAILABLE,
    housekeeping_status: str = HousekeepingStatus.CLEAN,
) -> Room:
    number = (room_number or "").strip()
    if not number:
        raise ValidationError("room_number is required.")
    _assert_number_available(db, number)
    get_room_type(db, room_type_id)

    room = Room(
        room_number=number,
        room_type_id=room_type_id,
        floor=floor,
        is_active=is_active,
        operational_status=operational_status,
        housekeeping_status=_coerce_housekeeping(operational_status, housekeeping_status),
    )
    db.add(room)
    db.flush()
    return room


def update_room(db: Session, room: Room, **changes: object) -> Room:
    """Partial update.

    Rooms are never deleted: taking one out of service keeps its booking
    history and the revenue attached to it. Closing a room that still has
    bookings held over future dates is refused, so a guest can never arrive to
    a room that was quietly shut.
    """
    if "room_number" in changes:
        number = str(changes["room_number"] or "").strip()
        if not number:
            raise ValidationError("room_number is required.")
        _assert_number_available(db, number, exclude_id=room.id)
        room.room_number = number

    if "room_type_id" in changes and changes["room_type_id"] is not None:
        get_room_type(db, int(changes["room_type_id"]))  # type: ignore[arg-type]
        room.room_type_id = int(changes["room_type_id"])  # type: ignore[arg-type]

    if "floor" in changes and changes["floor"] is not None:
        room.floor = int(changes["floor"])  # type: ignore[arg-type]

    closing = (
        changes.get("operational_status") == OperationalStatus.MAINTENANCE
        or changes.get("is_active") is False
    )
    if closing:
        _assert_no_future_holds(db, room)

    if "is_active" in changes and changes["is_active"] is not None:
        room.is_active = bool(changes["is_active"])

    if "operational_status" in changes and changes["operational_status"] is not None:
        room.operational_status = str(changes["operational_status"])

    if "housekeeping_status" in changes and changes["housekeeping_status"] is not None:
        room.housekeeping_status = str(changes["housekeeping_status"])

    room.housekeeping_status = _coerce_housekeeping(
        room.operational_status, room.housekeeping_status
    )

    db.flush()
    return room


def _coerce_housekeeping(operational_status: str, housekeeping_status: str) -> str:
    """A room out of service is reported as `maintenance`, never `clean`."""
    if operational_status == OperationalStatus.MAINTENANCE:
        return HousekeepingStatus.MAINTENANCE
    if housekeeping_status == HousekeepingStatus.MAINTENANCE:
        return HousekeepingStatus.CLEAN
    return housekeeping_status


def _assert_no_future_holds(db: Session, room: Room) -> None:
    from app.core.time import hotel_today

    held = db.scalars(
        select(Reservation)
        .where(
            Reservation.room_id == room.id,
            Reservation.status.in_(ReservationStatus.BLOCKING),
            Reservation.check_out > hotel_today(),
        )
        .limit(1)
    ).unique().first()

    if held is not None:
        raise ValidationError(
            f"Room {room.room_number} still holds booking {held.confirmation_code} "
            f"until {held.check_out}. Cancel or move it before closing the room.",
            room_number=room.room_number,
            blocking_code=held.confirmation_code,
        )


def set_housekeeping(db: Session, room: Room, status: str) -> Room:
    """Update turnover state. A room out of service cannot be 'cleaned' back in."""
    if room.operational_status == OperationalStatus.MAINTENANCE:
        raise ValidationError(
            f"Room {room.room_number} is out of service; bring it back into service first.",
            room_number=room.room_number,
        )
    room.housekeeping_status = status
    db.flush()
    return room


def list_rooms_query(
    *,
    search: str | None = None,
    room_type_id: int | None = None,
    operational_status: str | None = None,
    housekeeping_status: str | None = None,
    is_active: bool | None = None,
) -> Select[tuple[Room]]:
    query = select(Room).join(RoomType, Room.room_type_id == RoomType.id)

    if search:
        pattern = f"%{search.strip()}%"
        query = query.where(Room.room_number.ilike(pattern) | RoomType.name.ilike(pattern))
    if room_type_id is not None:
        query = query.where(Room.room_type_id == room_type_id)
    if operational_status:
        query = query.where(Room.operational_status == operational_status)
    if housekeeping_status:
        query = query.where(Room.housekeeping_status == housekeeping_status)
    if is_active is not None:
        query = query.where(Room.is_active.is_(is_active))

    return query.order_by(Room.room_number)
