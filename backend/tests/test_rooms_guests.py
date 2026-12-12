"""Room and guest CRUD over HTTP — GUIDE.md §4.2, §4.4, test cases T01 and T08."""

from __future__ import annotations

from datetime import timedelta

API = "/api/v1"


class TestRoomCrud:
    def test_creates_a_room_with_the_type_price(self, client, room_types):
        response = client.post(
            f"{API}/rooms",
            json={"room_number": "501", "room_type_id": room_types["Suite"].id, "floor": 5},
        )
        assert response.status_code == 201

        body = response.json()
        assert body["room_number"] == "501"
        assert body["room_type"] == "Suite"
        assert body["base_price_vnd"] == 3_600_000
        assert body["capacity"] == 4

    def test_room_numbers_are_unique(self, client, rooms, room_types):
        response = client.post(
            f"{API}/rooms",
            json={"room_number": "101", "room_type_id": room_types["Standard"].id},
        )
        assert response.status_code == 422
        assert "already exists" in response.json()["detail"]

    def test_updates_only_the_fields_sent(self, client, room):
        response = client.patch(f"{API}/rooms/{room.id}", json={"floor": 7})
        assert response.status_code == 200

        body = response.json()
        assert body["floor"] == 7
        assert body["room_number"] == "101", "untouched fields must survive a PATCH"
        assert body["is_active"] is True

    def test_closing_a_room_reports_maintenance_housekeeping(self, client, room):
        body = client.patch(
            f"{API}/rooms/{room.id}", json={"operational_status": "maintenance"}
        ).json()
        assert body["operational_status"] == "maintenance"
        # A closed room is never reported as "clean" and ready to sell.
        assert body["housekeeping_status"] == "maintenance"

    def test_cannot_close_a_room_that_still_holds_a_booking(self, client, guest, room, soon):
        created = client.post(
            f"{API}/reservations",
            json={
                "guest_id": guest.id,
                "room_id": room.id,
                "check_in": str(soon),
                "check_out": str(soon + timedelta(days=2)),
            },
        ).json()
        client.post(f"{API}/reservations/{created['id']}/confirm")

        refused = client.patch(f"{API}/rooms/{room.id}", json={"operational_status": "maintenance"})
        assert refused.status_code == 422
        assert created["confirmation_code"] in refused.json()["detail"]

        # Cancel the booking and the room can be closed.
        client.post(f"{API}/reservations/{created['id']}/cancel")
        assert client.patch(
            f"{API}/rooms/{room.id}", json={"operational_status": "maintenance"}
        ).status_code == 200

    def test_rooms_are_never_deleted(self, client, room):
        """There is no DELETE route: inventory is retired, not removed."""
        assert client.delete(f"{API}/rooms/{room.id}").status_code == 405


class TestRoomFilters:
    def test_filters_by_type_and_status(self, client, rooms, room_types):
        by_type = client.get(
            f"{API}/rooms", params={"room_type_id": room_types["Standard"].id}
        ).json()
        assert by_type["total"] == 2

        closed = client.get(f"{API}/rooms", params={"operational_status": "maintenance"}).json()
        assert closed["total"] == 1
        assert closed["items"][0]["room_number"] == "301"

    def test_searches_by_number_or_type_name(self, client, rooms):
        assert client.get(f"{API}/rooms", params={"search": "201"}).json()["total"] == 1
        assert client.get(f"{API}/rooms", params={"search": "Standard"}).json()["total"] == 2

    def test_lists_room_types(self, client, room_types):
        body = client.get(f"{API}/rooms/types").json()
        assert {item["name"] for item in body} == {"Standard", "Deluxe", "Suite"}


class TestHousekeeping:
    def test_updates_turnover_state(self, client, room):
        body = client.post(
            f"{API}/housekeeping/rooms/{room.id}", json={"housekeeping_status": "dirty"}
        ).json()
        assert body["housekeeping_status"] == "dirty"

    def test_cannot_clean_a_room_that_is_out_of_service(self, client, closed_room):
        response = client.post(
            f"{API}/housekeeping/rooms/{closed_room.id}", json={"housekeeping_status": "clean"}
        )
        assert response.status_code == 422

    def test_summary_counts_every_state(self, client, rooms):
        body = client.get(f"{API}/housekeeping/summary").json()
        assert body["clean"] == 3
        assert body["maintenance"] == 1
        assert body["dirty"] == 0


class TestGuestCrud:
    def test_creates_a_guest_and_normalises_contact_details(self, client):
        response = client.post(
            f"{API}/guests",
            json={
                "full_name": "  Lê Thị Hoa  ",
                "email": "  Hoa@Example.COM ",
                "phone": "090 123 45 67",
            },
        )
        assert response.status_code == 201

        body = response.json()
        assert body["full_name"] == "Lê Thị Hoa", "name is trimmed"
        assert body["email"] == "hoa@example.com", "e-mail is lowercased"
        assert body["phone"] == "0901234567", "phone keeps digits only"

    def test_rejects_a_duplicate_email(self, client, guest):
        response = client.post(
            f"{API}/guests", json={"full_name": "Someone Else", "email": guest.email.upper()}
        )
        assert response.status_code == 422
        assert "already uses" in response.json()["detail"]

    def test_rejects_a_name_that_is_too_short(self, client):
        assert client.post(f"{API}/guests", json={"full_name": "A"}).status_code == 422

    def test_updates_a_guest_partially(self, client, guest):
        body = client.patch(f"{API}/guests/{guest.id}", json={"note": "VIP"}).json()
        assert body["note"] == "VIP"
        assert body["full_name"] == guest.full_name

    def test_a_guest_may_keep_their_own_email_on_update(self, client, guest):
        response = client.patch(f"{API}/guests/{guest.id}", json={"email": guest.email})
        assert response.status_code == 200


class TestGuestSearchAndHistory:
    def test_searches_by_name_email_and_spaced_phone(self, client, guest, other_guest):
        assert client.get(f"{API}/guests", params={"search": "Nguyễn"}).json()["total"] == 1
        assert client.get(f"{API}/guests", params={"search": "binh@"}).json()["total"] == 1
        # The term is normalised the same way stored numbers are.
        assert client.get(f"{API}/guests", params={"search": "090 123 4567"}).json()["total"] == 1

    def test_detail_aggregates_only_completed_stays(self, client, guest, room, today):
        created = client.post(
            f"{API}/reservations",
            json={
                "guest_id": guest.id,
                "room_id": room.id,
                "check_in": str(today),
                "check_out": str(today + timedelta(days=2)),
            },
        ).json()

        # While the stay is only pending, nothing has been realised.
        detail = client.get(f"{API}/guests/{guest.id}").json()
        assert detail["total_bookings"] == 1
        assert detail["last_stay"] is None
        assert detail["lifetime_value_vnd"] == 0

        client.post(f"{API}/reservations/{created['id']}/confirm")
        client.post(f"{API}/reservations/{created['id']}/check-in")
        client.post(f"{API}/reservations/{created['id']}/check-out")

        detail = client.get(f"{API}/guests/{guest.id}").json()
        assert detail["last_stay"] == str(today + timedelta(days=2))
        assert detail["lifetime_value_vnd"] == created["total_amount_vnd"]

    def test_booking_history_endpoint(self, client, guest, room, soon):
        client.post(
            f"{API}/reservations",
            json={
                "guest_id": guest.id,
                "room_id": room.id,
                "check_in": str(soon),
                "check_out": str(soon + timedelta(days=2)),
            },
        )
        history = client.get(f"{API}/guests/{guest.id}/reservations").json()
        assert len(history) == 1
        assert history[0]["guest_name"] == guest.full_name

    def test_unknown_guest_is_a_404(self, client):
        assert client.get(f"{API}/guests/9999").status_code == 404
