"""Reservation lifecycle: create a booking and move it through its statuses.

The status machine (GUIDE.md §4.3):

    pending ──► confirmed ──► checked_in ──► checked_out
       │            │
       └────────────┴──► cancelled

Everything that can refuse a request lives here, not in the router, so the
rules are testable without HTTP and identical for every caller.
"""

from __future__ import annotations

from datetime import date
from secrets import token_urlsafe

from sqlalchemy import Select, select
from sqlalchemy.orm import Session

from app.core.time import hotel_today, utc_now
from app.models.enums import (
    HousekeepingStatus,
    PaymentMethod,
    PaymentStatus,
    ReservationStatus,
    TaskStatus,
)
from app.models.guest import Guest
from app.models.housekeeping import HousekeepingTask
from app.models.payment import Payment
from app.models.reservation import Reservation
from app.models.room import Room
from app.services import availability
from app.services.errors import NotFoundError, ValidationError

#: Offset that turns a reservation id into a human-friendly booking code.
CODE_OFFSET = 10_000


def build_confirmation_code(reservation_id: int) -> str:
    return f"HH-{CODE_OFFSET + reservation_id}"


def get_reservation(db: Session, reservation_id: int) -> Reservation:
    reservation = db.get(Reservation, reservation_id)
    if reservation is None:
        raise NotFoundError(f"Reservation {reservation_id} does not exist.")
    return reservation


def get_reservation_by_code(db: Session, code: str) -> Reservation:
    reservation = db.scalars(
        select(Reservation).where(Reservation.confirmation_code == code)
    ).unique().first()
    if reservation is None:
        raise NotFoundError(f"Reservation {code} does not exist.")
    return reservation


def create_reservation(
    db: Session,
    *,
    guest_id: int,
    room_id: int,
    check_in: date,
    check_out: date,
    nightly_rate_vnd: int | None = None,
) -> Reservation:
    """Create a `pending` booking.

    The whole check-and-write runs inside the caller's transaction, after
    taking a row lock on the room, so two concurrent requests cannot both pass
    the availability test for the same dates.
    """
    nights = availability.validate_stay_dates(check_in, check_out)

    guest = db.get(Guest, guest_id)
    if guest is None:
        raise NotFoundError(f"Guest {guest_id} does not exist.")

    room = availability.lock_room(db, room_id)
    if room is None:
        raise NotFoundError(f"Room {room_id} does not exist.")

    availability.assert_room_bookable(room)
    availability.assert_room_available(db, room, check_in, check_out)

    # Snapshot the rate so a later price change cannot rewrite this folio.
    rate = room.room_type.base_price_vnd if nightly_rate_vnd is None else int(nightly_rate_vnd)
    if rate < 0:
        raise ValidationError("nightly_rate_vnd cannot be negative.")

    reservation = Reservation(
        guest_id=guest.id,
        room_id=room.id,
        check_in=check_in,
        check_out=check_out,
        status=ReservationStatus.PENDING,
        nightly_rate_vnd=rate,
        # Integer arithmetic throughout: no float ever touches money.
        total_amount_vnd=rate * nights,
        # Unique placeholder: the real code is derived from the primary
        # key, which only exists after the flush below, and the column
        # is UNIQUE so a blank would collide with a concurrent insert.
        # 96 random bits encoded as 16 URL-safe characters; with the prefix
        # this fits VARCHAR(20), including on MySQL with strict mode enabled.
        confirmation_code=f"TMP-{token_urlsafe(12)}",
    )
    db.add(reservation)
    db.flush()  # assigns the primary key

    reservation.confirmation_code = build_confirmation_code(reservation.id)
    db.flush()
    return reservation


def transition(db: Session, reservation: Reservation, next_status: str) -> Reservation:
    """Move a booking to `next_status`, enforcing every rule for that step."""
    allowed = ReservationStatus.TRANSITIONS.get(reservation.status, ())
    if next_status not in allowed:
        raise ValidationError(
            f"A {reservation.status} reservation cannot become {next_status}.",
            current_status=reservation.status,
            requested_status=next_status,
            allowed=list(allowed),
        )

    today = hotel_today()

    if next_status == ReservationStatus.CHECKED_IN:
        _assert_check_in_window(reservation, today)

    # `pending` never held the room, so confirming has to look again. The row
    # lock makes the check-then-write atomic.
    if next_status in ReservationStatus.BLOCKING:
        room = availability.lock_room(db, reservation.room_id)
        if room is None:  # pragma: no cover - foreign key makes this unreachable
            raise NotFoundError(f"Room {reservation.room_id} does not exist.")
        availability.assert_room_bookable(room)
        availability.assert_room_available(
            db,
            room,
            reservation.check_in,
            reservation.check_out,
            exclude_reservation_id=reservation.id,
        )

    reservation.status = next_status

    if next_status == ReservationStatus.CHECKED_OUT:
        _on_check_out(db, reservation)

    db.flush()
    return reservation


def _assert_check_in_window(reservation: Reservation, today: date) -> None:
    """Front desk cannot check a guest in early, or after the stay has ended."""
    if reservation.check_in > today:
        raise ValidationError(
            f"Check-in opens on {reservation.check_in}; this booking arrives later.",
            check_in=str(reservation.check_in),
            today=str(today),
        )
    if reservation.check_out <= today:
        raise ValidationError(
            "That stay has already ended and can no longer be checked in.",
            check_out=str(reservation.check_out),
            today=str(today),
        )


def _on_check_out(db: Session, reservation: Reservation) -> None:
    """Departure side effects: the room needs cleaning and the folio settles."""
    room = db.get(Room, reservation.room_id)
    if room is not None:
        room.housekeeping_status = HousekeepingStatus.DIRTY
        db.add(
            HousekeepingTask(
                room_id=room.id,
                status=TaskStatus.TODO,
                assigned_to=None,
                scheduled_at=utc_now(),
            )
        )

    settled = db.scalars(
        select(Payment).where(
            Payment.reservation_id == reservation.id,
            Payment.status == PaymentStatus.PAID,
        )
    ).first()
    if settled is None:
        db.add(
            Payment(
                reservation_id=reservation.id,
                amount_vnd=reservation.total_amount_vnd,
                method=PaymentMethod.CARD,
                status=PaymentStatus.PAID,
                paid_at=utc_now(),
            )
        )


def list_reservations_query(
    *,
    search: str | None = None,
    status: str | None = None,
    date_from: date | None = None,
    date_to: date | None = None,
    room_id: int | None = None,
    guest_id: int | None = None,
) -> Select[tuple[Reservation]]:
    """Build the filtered reservation query used by `GET /reservations`."""
    query = select(Reservation)

    if status:
        query = query.where(Reservation.status == status)
    if room_id is not None:
        query = query.where(Reservation.room_id == room_id)
    if guest_id is not None:
        query = query.where(Reservation.guest_id == guest_id)

    # Date filters select stays that *touch* the window, not only those fully
    # inside it — the same half-open logic as the overlap test.
    if date_from is not None:
        query = query.where(Reservation.check_out > date_from)
    if date_to is not None:
        query = query.where(Reservation.check_in <= date_to)

    if search:
        pattern = f"%{search.strip()}%"
        query = query.join(Guest, Reservation.guest_id == Guest.id).join(
            Room, Reservation.room_id == Room.id
        )
        query = query.where(
            Reservation.confirmation_code.ilike(pattern)
            | Guest.full_name.ilike(pattern)
            | Room.room_number.ilike(pattern)
        )

    return query.order_by(Reservation.check_in.desc(), Reservation.id.desc())
