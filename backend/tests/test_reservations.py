"""The booking API end to end — GUIDE.md §13, test cases T01–T08, T14.

These drive the real HTTP endpoints, so they also check that a rule violation
surfaces with the status code the contract promises: 409 for a clash, 422 for
anything else the rules refuse.
"""

from __future__ import annotations

from datetime import timedelta

from fastapi.testclient import TestClient

API = "/api/v1"


def book(client: TestClient, guest_id: int, room_id: int, check_in, check_out):
    return client.post(
        f"{API}/reservations",
        json={
            "guest_id": guest_id,
            "room_id": room_id,
            "check_in": str(check_in),
            "check_out": str(check_out),
        },
    )


class TestCreate:
    def test_creates_a_pending_booking(self, client, guest, room, soon):
        """T01: a valid booking is created and persisted."""
        response = book(client, guest.id, room.id, soon, soon + timedelta(days=2))
        assert response.status_code == 201

        body = response.json()
        assert body["status"] == "pending"
        assert body["nights"] == 2
        assert body["confirmation_code"].startswith("HH-")
        assert body["guest_name"] == guest.full_name
        assert body["room_number"] == room.room_number

        # ...and it can be read back.
        fetched = client.get(f"{API}/reservations/{body['id']}")
        assert fetched.status_code == 200
        assert fetched.json()["confirmation_code"] == body["confirmation_code"]

    def test_snapshots_the_rate_and_totals_in_integer_vnd(self, client, guest, room, soon):
        """T14: money stays exact over a long stay."""
        response = book(client, guest.id, room.id, soon, soon + timedelta(days=14))
        body = response.json()

        assert body["nightly_rate_vnd"] == 850_000
        assert body["total_amount_vnd"] == 850_000 * 14 == 11_900_000
        assert isinstance(body["total_amount_vnd"], int)

    def test_rejects_check_out_on_the_check_in_day(self, client, guest, room, soon):
        """T04: a stay must be at least one night."""
        response = book(client, guest.id, room.id, soon, soon)
        assert response.status_code == 422

    def test_rejects_check_out_before_check_in(self, client, guest, room, soon):
        response = book(client, guest.id, room.id, soon, soon - timedelta(days=1))
        assert response.status_code == 422

    def test_rejects_a_room_under_maintenance(self, client, guest, closed_room, soon):
        """T05: a closed room cannot be booked, with a clear reason."""
        response = book(client, guest.id, closed_room.id, soon, soon + timedelta(days=2))
        assert response.status_code == 422
        assert "maintenance" in response.json()["detail"].lower()

    def test_rejects_an_unknown_guest(self, client, room, soon):
        response = book(client, 9999, room.id, soon, soon + timedelta(days=2))
        assert response.status_code == 404

    def test_rejects_an_unknown_room(self, client, guest, soon):
        response = book(client, guest.id, 9999, soon, soon + timedelta(days=2))
        assert response.status_code == 404


class TestOverlapOverHttp:
    def test_adjacent_bookings_are_both_accepted(self, client, guest, other_guest, room, soon):
        """T02: checkout on the 14th and check-in on the 14th do not clash."""
        first = book(client, guest.id, room.id, soon, soon + timedelta(days=2))
        assert first.status_code == 201
        assert client.post(f"{API}/reservations/{first.json()['id']}/confirm").status_code == 200

        second = book(
            client, other_guest.id, room.id, soon + timedelta(days=2), soon + timedelta(days=4)
        )
        assert second.status_code == 201
        assert client.post(f"{API}/reservations/{second.json()['id']}/confirm").status_code == 200

    def test_creating_over_a_confirmed_booking_returns_409(
        self, client, guest, other_guest, room, soon
    ):
        """T03: the second overlapping booking is refused with 409."""
        first = book(client, guest.id, room.id, soon, soon + timedelta(days=4))
        client.post(f"{API}/reservations/{first.json()['id']}/confirm")

        clash = book(
            client, other_guest.id, room.id, soon + timedelta(days=1), soon + timedelta(days=5)
        )
        assert clash.status_code == 409

        body = clash.json()
        assert body["error_code"] == "conflict"
        assert first.json()["confirmation_code"] in body["detail"]

    def test_two_pending_bookings_may_overlap_but_only_one_confirms(
        self, client, guest, other_guest, room, soon
    ):
        """Pending holds nothing; the clash surfaces at confirmation time."""
        first = book(client, guest.id, room.id, soon, soon + timedelta(days=3))
        second = book(client, other_guest.id, room.id, soon, soon + timedelta(days=3))
        assert first.status_code == 201
        assert second.status_code == 201, "pending must not block another request"

        assert client.post(f"{API}/reservations/{first.json()['id']}/confirm").status_code == 200
        refused = client.post(f"{API}/reservations/{second.json()['id']}/confirm")
        assert refused.status_code == 409

    def test_cancelling_frees_the_dates_for_another_booking(
        self, client, guest, other_guest, room, soon
    ):
        """T06: cancel the holder, and the waiting booking confirms."""
        first = book(client, guest.id, room.id, soon, soon + timedelta(days=3))
        second = book(client, other_guest.id, room.id, soon, soon + timedelta(days=3))
        client.post(f"{API}/reservations/{first.json()['id']}/confirm")

        assert client.post(f"{API}/reservations/{second.json()['id']}/confirm").status_code == 409

        assert client.post(f"{API}/reservations/{first.json()['id']}/cancel").status_code == 200
        assert client.post(f"{API}/reservations/{second.json()['id']}/confirm").status_code == 200


class TestStatusMachine:
    def test_the_happy_path(self, client, guest, room, today):
        """pending -> confirmed -> checked_in -> checked_out."""
        created = book(client, guest.id, room.id, today, today + timedelta(days=2)).json()
        reservation_id = created["id"]

        assert client.post(f"{API}/reservations/{reservation_id}/confirm").json()["status"] == "confirmed"
        assert client.post(f"{API}/reservations/{reservation_id}/check-in").json()["status"] == "checked_in"
        assert client.post(f"{API}/reservations/{reservation_id}/check-out").json()["status"] == "checked_out"

    def test_cannot_check_in_before_confirming(self, client, guest, room, today):
        """T07: check-in is only reachable from `confirmed`."""
        created = book(client, guest.id, room.id, today, today + timedelta(days=2)).json()
        response = client.post(f"{API}/reservations/{created['id']}/check-in")
        assert response.status_code == 422
        assert response.json()["error_code"] == "validation_error"

    def test_cannot_check_in_before_the_arrival_day(self, client, guest, room, soon):
        created = book(client, guest.id, room.id, soon, soon + timedelta(days=2)).json()
        client.post(f"{API}/reservations/{created['id']}/confirm")

        response = client.post(f"{API}/reservations/{created['id']}/check-in")
        assert response.status_code == 422
        assert str(soon) in response.json()["detail"]

    def test_cannot_cancel_a_checked_in_stay(self, client, guest, room, today):
        created = book(client, guest.id, room.id, today, today + timedelta(days=2)).json()
        client.post(f"{API}/reservations/{created['id']}/confirm")
        client.post(f"{API}/reservations/{created['id']}/check-in")

        assert client.post(f"{API}/reservations/{created['id']}/cancel").status_code == 422

    def test_cannot_reopen_a_cancelled_booking(self, client, guest, room, soon):
        created = book(client, guest.id, room.id, soon, soon + timedelta(days=2)).json()
        client.post(f"{API}/reservations/{created['id']}/cancel")

        assert client.post(f"{API}/reservations/{created['id']}/confirm").status_code == 422

    def test_check_out_dirties_the_room_and_settles_the_folio(self, client, guest, room, today):
        created = book(client, guest.id, room.id, today, today + timedelta(days=2)).json()
        client.post(f"{API}/reservations/{created['id']}/confirm")
        client.post(f"{API}/reservations/{created['id']}/check-in")
        client.post(f"{API}/reservations/{created['id']}/check-out")

        room_after = client.get(f"{API}/rooms/{room.id}").json()
        assert room_after["housekeeping_status"] == "dirty"

        payments = client.get(f"{API}/payments").json()["items"]
        assert any(
            payment["reservation_id"] == created["id"] and payment["status"] == "paid"
            for payment in payments
        )


class TestListingAndFilters:
    """T08: search, filter and pagination return the right rows."""

    def test_filters_by_status(self, client, guest, other_guest, rooms, soon):
        confirmed = book(client, guest.id, rooms[0].id, soon, soon + timedelta(days=2)).json()
        client.post(f"{API}/reservations/{confirmed['id']}/confirm")
        book(client, other_guest.id, rooms[1].id, soon, soon + timedelta(days=2))

        pending_only = client.get(f"{API}/reservations", params={"status": "pending"}).json()
        assert pending_only["total"] == 1
        assert pending_only["items"][0]["status"] == "pending"

    def test_searches_by_guest_name_and_booking_code(self, client, guest, other_guest, rooms, soon):
        mine = book(client, guest.id, rooms[0].id, soon, soon + timedelta(days=2)).json()
        book(client, other_guest.id, rooms[1].id, soon, soon + timedelta(days=2))

        by_name = client.get(f"{API}/reservations", params={"search": "Nguyễn"}).json()
        assert by_name["total"] == 1

        by_code = client.get(
            f"{API}/reservations", params={"search": mine["confirmation_code"]}
        ).json()
        assert by_code["total"] == 1
        assert by_code["items"][0]["id"] == mine["id"]

    def test_date_filter_selects_stays_touching_the_window(self, client, guest, rooms, soon):
        book(client, guest.id, rooms[0].id, soon, soon + timedelta(days=4))
        book(client, guest.id, rooms[1].id, soon + timedelta(days=20), soon + timedelta(days=22))

        touching = client.get(
            f"{API}/reservations",
            params={"from": str(soon + timedelta(days=2)), "to": str(soon + timedelta(days=3))},
        ).json()
        assert touching["total"] == 1

    def test_pagination_splits_the_result(self, client, guest, rooms, soon):
        for offset in range(0, 9, 3):
            book(
                client,
                guest.id,
                rooms[0].id,
                soon + timedelta(days=offset),
                soon + timedelta(days=offset + 2),
            )

        page = client.get(f"{API}/reservations", params={"page": 1, "page_size": 2}).json()
        assert page["total"] == 3
        assert len(page["items"]) == 2
        assert page["page_size"] == 2

        second = client.get(f"{API}/reservations", params={"page": 2, "page_size": 2}).json()
        assert len(second["items"]) == 1


class TestRoomAvailabilityEndpoint:
    def test_lists_only_free_and_sellable_rooms(self, client, guest, rooms, soon):
        booked = book(client, guest.id, rooms[0].id, soon, soon + timedelta(days=3)).json()
        client.post(f"{API}/reservations/{booked['id']}/confirm")

        response = client.get(
            f"{API}/rooms/available",
            params={"check_in": str(soon), "check_out": str(soon + timedelta(days=3))},
        )
        assert response.status_code == 200
        numbers = {room["room_number"] for room in response.json()}
        assert numbers == {"102", "201"}

    def test_rejects_an_invalid_range(self, client, soon):
        response = client.get(
            f"{API}/rooms/available",
            params={"check_in": str(soon), "check_out": str(soon)},
        )
        assert response.status_code == 422


def test_temporary_confirmation_code_fits_database_column(db, guest, room, soon):
    """SQLite ignores VARCHAR lengths; enforce MySQL's limit at INSERT time."""
    from sqlalchemy import event
    from app.models.reservation import Reservation
    from app.services.reservation_service import create_reservation
    observed = []
    def validate_code(mapper, connection, target):
        observed.append(target.confirmation_code)
        assert len(target.confirmation_code) <= Reservation.__table__.c.confirmation_code.type.length
    event.listen(Reservation, "before_insert", validate_code)
    try:
        result = create_reservation(db, guest_id=guest.id, room_id=room.id, check_in=soon, check_out=soon + timedelta(days=1))
        assert observed and observed[0].startswith("TMP-")
        assert result.confirmation_code.startswith("HH-")
    finally:
        event.remove(Reservation, "before_insert", validate_code)
