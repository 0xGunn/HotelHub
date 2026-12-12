"""Overlap rules — GUIDE.md §7, test cases T02, T03, T05, T06."""

from __future__ import annotations

from datetime import timedelta

import pytest
from sqlalchemy.orm import Session

from app.models.enums import ReservationStatus
from app.models.reservation import Reservation
from app.models.room import Room
from app.services import availability
from app.services.errors import ConflictError, ValidationError


def make_booking(
    db: Session,
    room: Room,
    guest_id: int,
    check_in,
    check_out,
    status: str = ReservationStatus.CONFIRMED,
) -> Reservation:
    reservation = Reservation(
        confirmation_code=f"HH-{check_in}-{room.id}-{status}",
        guest_id=guest_id,
        room_id=room.id,
        check_in=check_in,
        check_out=check_out,
        status=status,
        nightly_rate_vnd=1_000_000,
        total_amount_vnd=1_000_000 * (check_out - check_in).days,
    )
    db.add(reservation)
    db.commit()
    return reservation


class TestTouchingDates:
    """T02: a shared check-out / check-in day is not a clash."""

    def test_arrival_on_the_departure_day_is_free(self, db, room, guest, soon):
        make_booking(db, room, guest.id, soon, soon + timedelta(days=2))
        assert availability.is_room_free(db, room.id, soon + timedelta(days=2), soon + timedelta(days=4))

    def test_departure_on_the_arrival_day_is_free(self, db, room, guest, soon):
        make_booking(db, room, guest.id, soon + timedelta(days=2), soon + timedelta(days=4))
        assert availability.is_room_free(db, room.id, soon, soon + timedelta(days=2))


class TestOverlap:
    @pytest.mark.parametrize(
        ("offset_in", "offset_out"),
        [
            (1, 3),  # starts inside
            (-1, 1),  # ends inside
            (-1, 5),  # encloses the existing stay
            (1, 2),  # fully inside
            (0, 2),  # identical start
        ],
    )
    def test_overlapping_ranges_are_blocked(
        self, db, room, guest, soon, offset_in, offset_out
    ):
        make_booking(db, room, guest.id, soon, soon + timedelta(days=4))
        assert not availability.is_room_free(
            db, room.id, soon + timedelta(days=offset_in), soon + timedelta(days=offset_out)
        )

    def test_a_different_room_is_unaffected(self, db, rooms, guest, soon):
        make_booking(db, rooms[0], guest.id, soon, soon + timedelta(days=4))
        assert availability.is_room_free(db, rooms[1].id, soon, soon + timedelta(days=4))


class TestBlockingStatuses:
    """Only `confirmed` and `checked_in` hold a room."""

    @pytest.mark.parametrize(
        "status", [ReservationStatus.CONFIRMED, ReservationStatus.CHECKED_IN]
    )
    def test_blocking_statuses_hold_the_room(self, db, room, guest, soon, status):
        make_booking(db, room, guest.id, soon, soon + timedelta(days=3), status=status)
        assert not availability.is_room_free(db, room.id, soon, soon + timedelta(days=3))

    @pytest.mark.parametrize(
        "status", [ReservationStatus.PENDING, ReservationStatus.CANCELLED]
    )
    def test_non_blocking_statuses_leave_it_free(self, db, room, guest, soon, status):
        make_booking(db, room, guest.id, soon, soon + timedelta(days=3), status=status)
        assert availability.is_room_free(db, room.id, soon, soon + timedelta(days=3))

    def test_cancelling_releases_the_room(self, db, room, guest, soon):
        """T06: once cancelled, the same dates are bookable again."""
        booking = make_booking(db, room, guest.id, soon, soon + timedelta(days=3))
        assert not availability.is_room_free(db, room.id, soon, soon + timedelta(days=3))

        booking.status = ReservationStatus.CANCELLED
        db.commit()
        assert availability.is_room_free(db, room.id, soon, soon + timedelta(days=3))

    def test_a_booking_does_not_clash_with_itself(self, db, room, guest, soon):
        booking = make_booking(db, room, guest.id, soon, soon + timedelta(days=3))
        assert availability.is_room_free(
            db, room.id, soon, soon + timedelta(days=3), exclude_reservation_id=booking.id
        )


class TestDateValidation:
    """T04: a stay must be at least one night."""

    @pytest.mark.parametrize("nights", [0, -1, -5])
    def test_non_positive_stays_are_rejected(self, today, nights):
        with pytest.raises(ValidationError):
            availability.validate_stay_dates(today, today + timedelta(days=nights))

    def test_a_single_night_is_accepted(self, today):
        assert availability.validate_stay_dates(today, today + timedelta(days=1)) == 1


class TestSellability:
    """T05: a room out of service cannot be booked."""

    def test_maintenance_room_is_refused(self, closed_room):
        with pytest.raises(ValidationError, match="maintenance"):
            availability.assert_room_bookable(closed_room)

    def test_unlisted_room_is_refused(self, db, room):
        room.is_active = False
        db.commit()
        with pytest.raises(ValidationError, match="not listed"):
            availability.assert_room_bookable(room)

    def test_a_room_in_service_passes(self, room):
        availability.assert_room_bookable(room)


class TestAvailableRooms:
    def test_excludes_booked_and_closed_rooms(self, db, rooms, guest, soon):
        make_booking(db, rooms[0], guest.id, soon, soon + timedelta(days=3))

        free = availability.available_rooms(db, soon, soon + timedelta(days=3))
        numbers = {room.room_number for room in free}

        assert "101" not in numbers, "booked room should not be offered"
        assert "301" not in numbers, "maintenance room should not be offered"
        assert numbers == {"102", "201"}

    def test_filters_by_room_type(self, db, rooms, room_types, soon):
        free = availability.available_rooms(
            db, soon, soon + timedelta(days=2), room_type_id=room_types["Deluxe"].id
        )
        assert [room.room_number for room in free] == ["201"]

    def test_conflict_message_names_the_clashing_booking(self, db, room, guest, soon):
        existing = make_booking(db, room, guest.id, soon, soon + timedelta(days=4))
        with pytest.raises(ConflictError) as error:
            availability.assert_room_available(
                db, room, soon + timedelta(days=1), soon + timedelta(days=2)
            )
        assert existing.confirmation_code in error.value.detail


class TestRentableInventory:
    def test_maintenance_rooms_leave_the_inventory(self, db, rooms):
        # Three sellable rooms out of four; the closed one is not inventory.
        assert availability.rentable_room_count(db) == 3

    def test_available_rooms_on_counts_completed_stays(self, db, rooms, guest, today):
        """A past stay really did occupy the room on its nights."""
        make_booking(
            db,
            rooms[0],
            guest.id,
            today - timedelta(days=5),
            today - timedelta(days=2),
            status=ReservationStatus.CHECKED_OUT,
        )
        assert availability.available_rooms_on(db, today - timedelta(days=4)) == 2
        # ...and the room is free again on its check-out day.
        assert availability.available_rooms_on(db, today - timedelta(days=2)) == 3
