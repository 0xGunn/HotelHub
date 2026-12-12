"""Room availability — the single source of truth for "is this room free?".

GUIDE.md §7. A new stay `[new_in, new_out)` clashes with an existing one when:

    existing.check_in  <  new_check_out
    AND existing.check_out > new_check_in
    AND existing.status IN ('confirmed', 'checked_in')

Two consequences fall out of the half-open range, and both are deliberate:

* A booking checking out on the 14th and another checking in on the 14th do
  **not** clash. Touching days are fine.
* `pending` does not hold a room. It is a request, not a reservation, so
  availability has to be re-checked at the moment it is confirmed.

Availability is always computed from the booking calendar. There is no
`available` flag on a room that could drift out of step with it.
"""

from __future__ import annotations

from datetime import date

from sqlalchemy import Select, and_, select
from sqlalchemy.orm import Session

from app.core.config import settings
from app.models.enums import OperationalStatus, ReservationStatus
from app.models.reservation import Reservation
from app.models.room import Room
from app.services.errors import ValidationError


def validate_stay_dates(check_in: date, check_out: date) -> int:
    """Return the number of nights, or raise if the range is not a stay."""
    nights = (check_out - check_in).days
    if nights < 1:
        raise ValidationError(
            "check_out must be at least one day after check_in.",
            check_in=str(check_in),
            check_out=str(check_out),
        )
    return nights


def overlapping_reservations_query(
    room_id: int,
    check_in: date,
    check_out: date,
    exclude_reservation_id: int | None = None,
) -> Select[tuple[Reservation]]:
    """Select the bookings that would clash with this stay."""
    conditions = [
        Reservation.room_id == room_id,
        Reservation.status.in_(ReservationStatus.BLOCKING),
        # The half-open overlap test. Touching endpoints are not an overlap.
        Reservation.check_in < check_out,
        Reservation.check_out > check_in,
    ]
    if exclude_reservation_id is not None:
        # When editing or confirming a booking, it must not clash with itself.
        conditions.append(Reservation.id != exclude_reservation_id)

    return select(Reservation).where(and_(*conditions))


def find_conflicts(
    db: Session,
    room_id: int,
    check_in: date,
    check_out: date,
    exclude_reservation_id: int | None = None,
) -> list[Reservation]:
    """Every booking currently holding this room over the requested range."""
    query = overlapping_reservations_query(room_id, check_in, check_out, exclude_reservation_id)
    return list(db.scalars(query).unique())


def is_room_free(
    db: Session,
    room_id: int,
    check_in: date,
    check_out: date,
    exclude_reservation_id: int | None = None,
) -> bool:
    query = overlapping_reservations_query(
        room_id, check_in, check_out, exclude_reservation_id
    ).limit(1)
    return db.scalars(query).first() is None


def lock_room(db: Session, room_id: int) -> Room | None:
    """Take a row lock on the room before checking and committing a booking.

    This closes the window where two requests both see a free room and both
    write. On MySQL/PostgreSQL it issues `SELECT ... FOR UPDATE`. SQLite has no
    row locks — it serialises writes at the database level instead, which is
    adequate for a single-process demo but is *not* a production concurrency
    story, and the project does not claim otherwise.
    """
    query = select(Room).where(Room.id == room_id)
    if not settings.is_sqlite:
        query = query.with_for_update()
    return db.scalars(query).unique().first()


def assert_room_bookable(room: Room) -> None:
    """A room has to be in service before dates even matter."""
    if not room.is_active:
        raise ValidationError(
            f"Room {room.room_number} is not listed for booking.",
            room_number=room.room_number,
        )
    if room.operational_status == OperationalStatus.MAINTENANCE:
        raise ValidationError(
            f"Room {room.room_number} is under maintenance and cannot be booked.",
            room_number=room.room_number,
        )


def assert_room_available(
    db: Session,
    room: Room,
    check_in: date,
    check_out: date,
    exclude_reservation_id: int | None = None,
) -> None:
    """Raise `ConflictError` (HTTP 409) if the room is already held."""
    from app.services.errors import ConflictError

    conflicts = find_conflicts(db, room.id, check_in, check_out, exclude_reservation_id)
    if conflicts:
        clash = conflicts[0]
        raise ConflictError(
            f"Room {room.room_number} is already booked from {clash.check_in} to "
            f"{clash.check_out} ({clash.confirmation_code}).",
            room_number=room.room_number,
            conflicting_codes=[reservation.confirmation_code for reservation in conflicts],
        )


def available_rooms(
    db: Session,
    check_in: date,
    check_out: date,
    room_type_id: int | None = None,
) -> list[Room]:
    """Rooms that are in service *and* free for the whole requested range."""
    validate_stay_dates(check_in, check_out)

    busy_room_ids = select(Reservation.room_id).where(
        and_(
            Reservation.status.in_(ReservationStatus.BLOCKING),
            Reservation.check_in < check_out,
            Reservation.check_out > check_in,
        )
    )

    query = select(Room).where(
        Room.is_active.is_(True),
        Room.operational_status != OperationalStatus.MAINTENANCE,
        Room.id.not_in(busy_room_ids),
    )
    if room_type_id is not None:
        query = query.where(Room.room_type_id == room_type_id)

    return list(db.scalars(query.order_by(Room.room_number)).unique())


def rentable_rooms(db: Session) -> list[Room]:
    """The inventory that counts towards occupancy, ADR and RevPAR.

    A room under maintenance is not merely unavailable — it leaves the
    denominator entirely, so closing a room does not depress occupancy.
    """
    query = select(Room).where(
        Room.is_active.is_(True),
        Room.operational_status != OperationalStatus.MAINTENANCE,
    )
    return list(db.scalars(query).unique())


def rentable_room_count(db: Session) -> int:
    return len(rentable_rooms(db))


def occupied_room_ids_on(db: Session, day: date) -> set[int]:
    """Rooms with a stay covering `day`, for the "available today" snapshot.

    `checked_out` counts here: a completed stay really did occupy the room on
    its nights, so without it any past day would look empty.
    """
    query = select(Reservation.room_id).where(
        Reservation.status.in_(ReservationStatus.OCCUPYING),
        Reservation.check_in <= day,
        Reservation.check_out > day,
    )
    return set(db.scalars(query))


def available_rooms_on(db: Session, day: date) -> int:
    occupied = occupied_room_ids_on(db, day)
    return sum(1 for room in rentable_rooms(db) if room.id not in occupied)
