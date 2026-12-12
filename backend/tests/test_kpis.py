"""KPI formulas — GUIDE.md §8, test cases T09, T10, T11.

Every expected value here is worked out by hand from the definitions, so a
change in the implementation that quietly alters a formula fails the suite.
"""

from __future__ import annotations

from datetime import timedelta

import pytest
from sqlalchemy.orm import Session

from app.core.time import hotel_day_to_utc, hotel_today
from app.models.enums import ReservationStatus
from app.models.reservation import Reservation
from app.models.room import Room
from app.services import kpi_service
from app.services.kpi_service import Window

API = "/api/v1"


def add_stay(
    db: Session,
    room: Room,
    guest_id: int,
    check_in,
    check_out,
    status: str = ReservationStatus.CONFIRMED,
    rate: int = 1_000_000,
    created_at=None,
) -> Reservation:
    nights = (check_out - check_in).days
    reservation = Reservation(
        confirmation_code=f"HH-{room.id}-{check_in}-{status}",
        guest_id=guest_id,
        room_id=room.id,
        check_in=check_in,
        check_out=check_out,
        status=status,
        nightly_rate_vnd=rate,
        total_amount_vnd=rate * nights,
        created_at=created_at or hotel_day_to_utc(check_in),
    )
    db.add(reservation)
    db.commit()
    return reservation


@pytest.fixture
def window(today):
    """A five-day window: today .. today+4 inclusive, i.e. `[today, today+5)`."""
    return Window(today, today + timedelta(days=5))


class TestRentableInventory:
    def test_maintenance_rooms_shrink_the_denominator(self, db, rooms, window):
        # 3 sellable rooms x 5 days. The closed room is not inventory at all.
        assert kpi_service.rentable_room_nights(db, window) == 15


class TestSoldRoomNights:
    def test_counts_occupying_statuses(self, db, rooms, guest, today, window):
        add_stay(db, rooms[0], guest.id, today, today + timedelta(days=2))
        add_stay(
            db,
            rooms[1],
            guest.id,
            today,
            today + timedelta(days=3),
            status=ReservationStatus.CHECKED_IN,
        )
        metrics = kpi_service.compute_metrics(db, window)
        assert metrics.sold_room_nights == 5

    @pytest.mark.parametrize(
        "status", [ReservationStatus.PENDING, ReservationStatus.CANCELLED]
    )
    def test_ignores_pending_and_cancelled(self, db, rooms, guest, today, window, status):
        add_stay(db, rooms[0], guest.id, today, today + timedelta(days=3), status=status)
        assert kpi_service.compute_metrics(db, window).sold_room_nights == 0

    def test_clips_a_stay_to_the_window(self, db, rooms, guest, today, window):
        """A stay straddling the window contributes only the nights inside it."""
        add_stay(
            db,
            rooms[0],
            guest.id,
            today - timedelta(days=3),
            today + timedelta(days=2),
            status=ReservationStatus.CHECKED_OUT,
        )
        assert kpi_service.compute_metrics(db, window).sold_room_nights == 2

    def test_ignores_a_stay_entirely_outside(self, db, rooms, guest, today, window):
        add_stay(db, rooms[0], guest.id, today + timedelta(days=20), today + timedelta(days=22))
        assert kpi_service.compute_metrics(db, window).sold_room_nights == 0

    def test_the_check_out_day_is_not_a_night(self, db, rooms, guest, today, window):
        add_stay(db, rooms[0], guest.id, today, today + timedelta(days=1))
        assert kpi_service.compute_metrics(db, window).sold_room_nights == 1


class TestCoreFormulas:
    @pytest.fixture
    def seeded(self, db, rooms, guest, today):
        # 5 nights at 1,000,000 + 3 nights at 2,000,000 = 11,000,000 VND
        add_stay(db, rooms[0], guest.id, today, today + timedelta(days=5), rate=1_000_000)
        add_stay(db, rooms[1], guest.id, today, today + timedelta(days=3), rate=2_000_000)
        return db

    def test_occupancy_is_sold_over_rentable(self, seeded, window):
        # 8 sold / 15 rentable
        metrics = kpi_service.compute_metrics(seeded, window)
        assert metrics.sold_room_nights == 8
        assert metrics.rentable_room_nights == 15
        assert metrics.occupancy_rate == pytest.approx(8 / 15 * 100)

    def test_revenue_is_recognised_per_night(self, seeded, window):
        assert kpi_service.compute_metrics(seeded, window).room_revenue_vnd == 11_000_000

    def test_adr_is_revenue_over_sold_nights(self, seeded, window):
        assert kpi_service.compute_metrics(seeded, window).adr_vnd == pytest.approx(11_000_000 / 8)

    def test_revpar_is_revenue_over_rentable_nights(self, seeded, window):
        assert kpi_service.compute_metrics(seeded, window).revpar_vnd == pytest.approx(
            11_000_000 / 15
        )

    def test_average_stay_covers_arrivals_in_the_window(self, seeded, window):
        # Nights booked: 5 and 3 -> mean 4.
        assert kpi_service.compute_metrics(seeded, window).average_stay_nights == 4.0


class TestEmptyPeriods:
    """T10: an empty range yields zeroes, never NaN or a crash."""

    def test_all_metrics_are_zero(self, db, rooms, window):
        metrics = kpi_service.compute_metrics(db, window)
        assert metrics.sold_room_nights == 0
        assert metrics.occupancy_rate == 0.0
        assert metrics.adr_vnd == 0.0
        assert metrics.revpar_vnd == 0.0
        assert metrics.average_stay_nights == 0.0
        assert metrics.repeat_guest_rate == 0.0

    def test_a_hotel_with_no_rentable_rooms_does_not_divide_by_zero(self, db, window):
        assert kpi_service.rentable_room_nights(db, window) == 0
        assert kpi_service.compute_metrics(db, window).occupancy_rate == 0.0

    def test_occupancy_series_still_returns_a_point_per_day(self, db, rooms, window):
        frame = kpi_service.occupancy_series(db, window)
        assert len(frame) == 5
        assert frame["sold_room_nights"].sum() == 0
        assert frame["occupancy_rate"].max() == 0.0

    def test_revenue_by_room_type_lists_every_type_with_zeroes(self, db, rooms, window):
        frame = kpi_service.revenue_by_room_type(db, window)
        assert set(frame["room_type"]) == {"Standard", "Deluxe", "Suite"}
        assert frame["revenue_vnd"].sum() == 0


class TestSeries:
    def test_occupancy_series_has_one_row_per_day_with_real_values(
        self, db, rooms, guest, today, window
    ):
        add_stay(db, rooms[0], guest.id, today, today + timedelta(days=2))

        frame = kpi_service.occupancy_series(db, window).set_index("day")
        first = frame.loc[str(today)]
        third = frame.loc[str(today + timedelta(days=2))]

        assert first["sold_room_nights"] == 1
        assert first["rentable_room_nights"] == 3
        assert first["occupancy_rate"] == pytest.approx(1 / 3 * 100)
        # The check-out day is not a night, so the room is free again.
        assert third["sold_room_nights"] == 0

    def test_revenue_splits_by_room_type(self, db, rooms, guest, today, window):
        add_stay(db, rooms[0], guest.id, today, today + timedelta(days=2), rate=1_000_000)
        add_stay(db, rooms[2], guest.id, today, today + timedelta(days=1), rate=3_000_000)

        frame = kpi_service.revenue_by_room_type(db, window).set_index("room_type")
        assert frame.loc["Standard", "revenue_vnd"] == 2_000_000
        assert frame.loc["Standard", "room_nights"] == 2
        assert frame.loc["Deluxe", "revenue_vnd"] == 3_000_000
        assert frame.loc["Suite", "revenue_vnd"] == 0


class TestRepeatGuests:
    def test_counts_guests_with_two_or_more_bookings(
        self, db, rooms, guest, other_guest, today, window
    ):
        add_stay(db, rooms[0], guest.id, today, today + timedelta(days=1))
        add_stay(db, rooms[1], guest.id, today + timedelta(days=1), today + timedelta(days=2))
        add_stay(db, rooms[2], other_guest.id, today, today + timedelta(days=1))

        # Arrivals in window: two guests, one of whom has two bookings.
        assert kpi_service.repeat_guest_rate(db, window) == pytest.approx(50.0)

    def test_a_cancelled_booking_does_not_make_a_repeater(
        self, db, rooms, guest, today, window
    ):
        add_stay(db, rooms[0], guest.id, today, today + timedelta(days=1))
        add_stay(
            db,
            rooms[1],
            guest.id,
            today + timedelta(days=1),
            today + timedelta(days=2),
            status=ReservationStatus.CANCELLED,
        )
        assert kpi_service.repeat_guest_rate(db, window) == 0.0


class TestTimezone:
    """T11: day boundaries follow `Asia/Ho_Chi_Minh`, not UTC."""

    def test_created_at_is_bucketed_by_the_hotels_day(self, db, rooms, guest, today):
        just_after_local_midnight = hotel_day_to_utc(today)
        just_before = just_after_local_midnight - timedelta(minutes=1)

        add_stay(
            db, rooms[0], guest.id, today, today + timedelta(days=1),
            created_at=just_after_local_midnight,
        )
        add_stay(
            db, rooms[1], guest.id, today, today + timedelta(days=1),
            created_at=just_before,
        )

        today_window = Window(today, today + timedelta(days=1))
        yesterday_window = Window(today - timedelta(days=1), today)

        assert kpi_service.reservations_created(db, today_window) == 1
        assert kpi_service.reservations_created(db, yesterday_window) == 1

    def test_local_midnight_is_not_utc_midnight(self, today):
        """Hanoi is UTC+7, so a local day starts at 17:00 UTC the day before."""
        utc_start = hotel_day_to_utc(today)
        assert utc_start.hour == 17
        assert utc_start.date() == today - timedelta(days=1)


class TestRangeResolution:
    """T09: the three dashboard periods resolve to the windows they claim."""

    def test_today_is_a_single_day(self):
        current, previous = kpi_service.resolve_range("today")
        assert current.days == 1
        assert previous.days == 1
        assert current.start == hotel_today()
        assert previous.end == current.start

    def test_week_runs_monday_to_monday(self):
        current, previous = kpi_service.resolve_range("week")
        assert current.days == 7
        assert current.start.weekday() == 0
        assert previous.end == current.start

    def test_month_covers_the_calendar_month(self):
        current, previous = kpi_service.resolve_range("month")
        assert current.start.day == 1
        assert current.end.day == 1
        assert previous.end == current.start
        assert 28 <= current.days <= 31

    def test_an_unknown_range_falls_back_to_the_week(self):
        current, _ = kpi_service.resolve_range("nonsense")
        assert current.days == 7


class TestDashboardEndpoints:
    """The same figures, served over HTTP."""

    def test_summary_reports_both_periods(self, client, rooms, guest, db, today):
        add_stay(db, rooms[0], guest.id, today, today + timedelta(days=2))

        body = client.get(f"{API}/dashboard/summary", params={"range": "week"}).json()
        assert body["range"] == "week"
        assert body["timezone"] == "Asia/Ho_Chi_Minh"
        assert body["occupancy_rate"]["value"] >= 0
        assert "previous_value" in body["occupancy_rate"]
        assert body["available_rooms_today"]["value"] == 2  # 3 sellable, 1 occupied

    @pytest.mark.parametrize("range_name", ["today", "week", "month"])
    def test_every_range_renders(self, client, rooms, guest, db, today, range_name):
        add_stay(db, rooms[0], guest.id, today, today + timedelta(days=2))

        for path in ("summary", "occupancy", "revenue-by-room-type", "performance"):
            response = client.get(f"{API}/dashboard/{path}", params={"range": range_name})
            assert response.status_code == 200, f"{path} failed for {range_name}"

    def test_occupancy_for_today_plots_a_week(self, client, rooms):
        body = client.get(f"{API}/dashboard/occupancy", params={"range": "today"}).json()
        assert len(body["points"]) == 7

    def test_revenue_lists_every_room_type(self, client, rooms):
        body = client.get(f"{API}/dashboard/revenue-by-room-type").json()
        assert {item["room_type"] for item in body["items"]} == {"Standard", "Deluxe", "Suite"}
        assert body["basis"] == "recognised_room_revenue"
        assert body["currency"] == "VND"

    def test_an_empty_hotel_returns_zeroes_not_errors(self, client, rooms):
        body = client.get(f"{API}/dashboard/summary").json()
        assert body["occupancy_rate"]["value"] == 0
        performance = client.get(f"{API}/dashboard/performance").json()
        assert all(row["current"] == 0 for row in performance["rows"])
