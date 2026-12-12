"""Analytics: Pandas/NumPy derivations, Matplotlib PNGs and the CSV export.

Covers test case T12 — the export and both charts must come back as valid,
correctly typed downloads — plus the edge cases that break naive statistics.
"""

from __future__ import annotations

import csv
import io
from datetime import timedelta

import pytest

from app.analytics import matplotlib_charts, pandas_metrics
from app.models.enums import ReservationStatus
from app.models.reservation import Reservation
from app.services.kpi_service import Window

API = "/api/v1/analytics"

#: The first eight bytes of every PNG file.
PNG_MAGIC = b"\x89PNG\r\n\x1a\n"


def add_stay(db, room, guest_id, check_in, check_out, rate=1_000_000, status=None):
    nights = (check_out - check_in).days
    reservation = Reservation(
        confirmation_code=f"HH-{room.id}-{check_in}-{rate}",
        guest_id=guest_id,
        room_id=room.id,
        check_in=check_in,
        check_out=check_out,
        status=status or ReservationStatus.CHECKED_OUT,
        nightly_rate_vnd=rate,
        total_amount_vnd=rate * nights,
    )
    db.add(reservation)
    db.commit()
    return reservation


@pytest.fixture
def window(today):
    """Seven days ending today: `[today-6, today+1)`."""
    return Window(today - timedelta(days=6), today + timedelta(days=1))


@pytest.fixture
def busy(db, rooms, guest, today):
    """Two overlapping stays, different rates and different room types.

    That gives the per-day ADR something to blend and the export something to
    pivot into more than one column.
    """
    add_stay(db, rooms[0], guest.id, today - timedelta(days=6), today - timedelta(days=3))
    add_stay(db, rooms[2], guest.id, today - timedelta(days=4), today, rate=2_000_000)
    return db


class TestDailyFrame:
    def test_has_one_row_per_day_with_revenue_and_adr(self, busy, window):
        frame = pandas_metrics.daily_frame(busy, window)

        assert len(frame) == 7
        assert list(frame.columns) == [
            "day",
            "weekday",
            "sold_room_nights",
            "rentable_room_nights",
            "occupancy_rate",
            "room_revenue_vnd",
            "adr_vnd",
            "occupancy_rolling",
        ]
        # Day 1: only the 1,000,000 stay is in house.
        first = frame.iloc[0]
        assert first["sold_room_nights"] == 1
        assert first["room_revenue_vnd"] == 1_000_000
        assert first["adr_vnd"] == 1_000_000

    def test_a_day_with_two_stays_blends_the_adr(self, busy, window, today):
        frame = pandas_metrics.daily_frame(busy, window).set_index("day")
        overlap = frame.loc[str(today - timedelta(days=4))]

        assert overlap["sold_room_nights"] == 2
        assert overlap["room_revenue_vnd"] == 3_000_000
        assert overlap["adr_vnd"] == pytest.approx(1_500_000)

    def test_a_day_with_no_stays_is_zero_not_missing(self, db, rooms, window):
        frame = pandas_metrics.daily_frame(db, window)
        assert len(frame) == 7
        assert frame["room_revenue_vnd"].sum() == 0
        assert frame["adr_vnd"].max() == 0.0, "no sales must not become NaN"

    def test_rolling_average_starts_from_the_first_day(self, busy, window):
        frame = pandas_metrics.daily_frame(busy, window)
        # `min_periods=1`, so there is no leading gap waiting for seven days.
        assert frame["occupancy_rolling"].notna().all()
        assert frame.iloc[0]["occupancy_rolling"] == frame.iloc[0]["occupancy_rate"]

    def test_a_hotel_with_no_rooms_still_returns_a_row_per_day(self, db, window):
        """The calendar drives the frame, so the series never has holes."""
        frame = pandas_metrics.daily_frame(db, window)
        assert len(frame) == 7
        assert (frame["rentable_room_nights"] == 0).all()
        assert (frame["occupancy_rate"] == 0).all(), "0/0 must be 0, not NaN"

    def test_a_zero_length_window_returns_an_empty_frame_with_columns(self, db, today):
        frame = pandas_metrics.daily_frame(db, Window(today, today))
        assert frame.empty
        assert "occupancy_rate" in frame.columns


class TestRoomTypeFrame:
    def test_shares_sum_to_one_hundred(self, busy, window):
        frame = pandas_metrics.room_type_frame(busy, window)
        assert frame["revenue_share_pct"].sum() == pytest.approx(100.0)

    def test_a_type_with_no_sales_is_zero_everywhere(self, busy, window):
        frame = pandas_metrics.room_type_frame(busy, window).set_index("room_type")
        assert frame.loc["Suite", "revenue_vnd"] == 0
        assert frame.loc["Suite", "adr_vnd"] == 0.0
        assert frame.loc["Suite", "revenue_share_pct"] == 0.0

    def test_shares_are_zero_when_nothing_was_sold(self, db, rooms, window):
        frame = pandas_metrics.room_type_frame(db, window)
        assert frame["revenue_share_pct"].sum() == 0.0


class TestWeekdayProfile:
    def test_returns_weekdays_in_calendar_order(self, busy, window):
        frame = pandas_metrics.weekday_profile(busy, window)
        assert len(frame) == 7

        order = [
            "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday",
        ]
        names = list(frame["weekday"].astype(str))
        assert names == sorted(names, key=order.index), "must be calendar order, not alphabetical"

    def test_counts_how_many_of_each_weekday_fall_in_the_window(self, busy, window):
        frame = pandas_metrics.weekday_profile(busy, window)
        # A seven-day window contains each weekday exactly once.
        assert set(frame["days"]) == {1}


class TestDistribution:
    def test_percentiles_and_extremes(self, busy, window):
        stats = pandas_metrics.occupancy_distribution(busy, window)

        assert stats["min"] <= stats["p25"] <= stats["median"]
        assert stats["median"] <= stats["p75"] <= stats["max"]
        assert stats["std_dev"] >= 0
        assert stats["best_day"] and stats["worst_day"]

    def test_a_flat_hotel_has_no_spread(self, db, rooms, window):
        stats = pandas_metrics.occupancy_distribution(db, window)
        assert stats["std_dev"] == 0.0
        assert stats["max"] == 0.0

    def test_empty_frame_does_not_raise(self, db, window):
        assert pandas_metrics.occupancy_distribution(db, window)["median"] == 0.0


class TestGrowthRate:
    @pytest.mark.parametrize(
        ("current", "previous", "expected"),
        [
            (110, 100, 10.0),
            (90, 100, -10.0),
            (100, 100, 0.0),
            (0, 0, 0.0),  # nothing then, nothing now — no change
            (50, 0, 100.0),  # from nothing to something, by definition
        ],
    )
    def test_handles_a_zero_base(self, current, previous, expected):
        assert pandas_metrics.growth_rate(current, previous) == pytest.approx(expected)


class TestCharts:
    """T12: both charts render as real PNG images."""

    def test_occupancy_chart_is_a_png(self, busy, window):
        png = matplotlib_charts.occupancy_chart(pandas_metrics.daily_frame(busy, window))
        assert png.startswith(PNG_MAGIC)
        assert len(png) > 5_000, "a chart with data should not be a near-empty image"

    def test_revenue_chart_is_a_png(self, busy, window):
        png = matplotlib_charts.revenue_chart(pandas_metrics.room_type_frame(busy, window))
        assert png.startswith(PNG_MAGIC)
        assert len(png) > 5_000

    def test_an_empty_period_still_renders_a_readable_image(self, db, rooms, window):
        """A chart with nothing to show must say so, not return blank axes."""
        occupancy = matplotlib_charts.occupancy_chart(pandas_metrics.daily_frame(db, window))
        revenue = matplotlib_charts.revenue_chart(pandas_metrics.room_type_frame(db, window))

        assert occupancy.startswith(PNG_MAGIC)
        assert revenue.startswith(PNG_MAGIC)

    def test_a_single_day_window_does_not_break_the_trend_line(self, busy, today):
        one_day = Window(today - timedelta(days=1), today)
        png = matplotlib_charts.occupancy_chart(pandas_metrics.daily_frame(busy, one_day))
        assert png.startswith(PNG_MAGIC)


class TestExportFrame:
    def test_pivots_revenue_into_one_column_per_room_type(self, busy, window):
        frame = pandas_metrics.export_frame(busy, window)

        assert "revenue_standard_vnd" in frame.columns
        assert "revenue_deluxe_vnd" in frame.columns
        # Per-type columns must reconcile with the day's total.
        revenue_columns = [c for c in frame.columns if c.startswith("revenue_") and c.endswith("_vnd")]
        per_type_total = frame[revenue_columns].sum().sum()
        assert per_type_total == frame["room_revenue_vnd"].sum()

    def test_days_are_dates_not_timestamps(self, busy, window):
        frame = pandas_metrics.export_frame(busy, window)
        assert not str(frame["day"].iloc[0]).endswith("00:00:00")

    def test_csv_bytes_carry_a_bom_for_excel(self, busy, window):
        payload = pandas_metrics.to_csv_bytes(pandas_metrics.export_frame(busy, window))
        assert payload.startswith(b"\xef\xbb\xbf")


class TestAnalyticsEndpoints:
    def test_summary_defaults_to_the_last_thirty_days(self, client, rooms):
        body = client.get(f"{API}/summary").json()
        assert len(body["occupancy_by_day"]) == 30
        assert body["timezone"] == "Asia/Ho_Chi_Minh"
        assert body["currency"] == "VND"
        assert body["basis"] == "recognised_room_revenue"

    def test_summary_reports_the_window_it_used(self, client, rooms, today):
        start = today - timedelta(days=6)
        body = client.get(f"{API}/summary", params={"from": str(start), "to": str(today)}).json()

        assert body["window"]["start"] == str(start)
        # Inclusive request, half-open window: `end` is the day after `to`.
        assert body["window"]["end"] == str(today + timedelta(days=1))
        assert len(body["occupancy_by_day"]) == 7

    def test_summary_carries_the_derived_sections(self, client, busy, today):
        start = today - timedelta(days=6)
        body = client.get(f"{API}/summary", params={"from": str(start), "to": str(today)}).json()

        assert body["sold_room_nights"] > 0
        assert len(body["weekday_profile"]) == 7
        assert {row["room_type"] for row in body["revenue_by_room_type"]} == {
            "Standard",
            "Deluxe",
            "Suite",
        }
        assert body["distribution"]["median"] >= 0
        assert "occupancy_growth_pct" in body

    def test_rejects_a_reversed_range(self, client, rooms, today):
        response = client.get(
            f"{API}/summary",
            params={"from": str(today), "to": str(today - timedelta(days=5))},
        )
        assert response.status_code == 422

    def test_rejects_an_absurdly_long_range(self, client, rooms, today):
        response = client.get(
            f"{API}/summary",
            params={"from": str(today - timedelta(days=900)), "to": str(today)},
        )
        assert response.status_code == 422
        assert "366" in response.json()["detail"]

    @pytest.mark.parametrize("chart", ["occupancy-chart.png", "revenue-chart.png"])
    def test_charts_are_served_as_png(self, client, busy, today, chart):
        """T12: the right content type, and a real image body."""
        response = client.get(
            f"{API}/{chart}",
            params={"from": str(today - timedelta(days=6)), "to": str(today)},
        )
        assert response.status_code == 200
        assert response.headers["content-type"] == "image/png"
        assert response.content.startswith(PNG_MAGIC)
        assert response.headers["cache-control"] == "no-store"

    def test_export_is_a_downloadable_csv(self, client, busy, today):
        """T12: correct mime type, filename and parseable contents."""
        start = today - timedelta(days=6)
        response = client.get(f"{API}/export.csv", params={"from": str(start), "to": str(today)})

        assert response.status_code == 200
        assert response.headers["content-type"].startswith("text/csv")
        assert "attachment" in response.headers["content-disposition"]
        assert f"hotelhub-analytics-{start}-to-{today}.csv" in response.headers[
            "content-disposition"
        ]

        text = response.content.decode("utf-8-sig")
        rows = list(csv.DictReader(io.StringIO(text)))
        assert len(rows) == 7
        assert "occupancy_rate" in rows[0]
        assert "room_revenue_vnd" in rows[0]
        # The numbers in the file must match what the JSON endpoint reports.
        summary = client.get(
            f"{API}/summary", params={"from": str(start), "to": str(today)}
        ).json()
        assert sum(int(row["room_revenue_vnd"]) for row in rows) == summary["room_revenue_vnd"]

    def test_export_of_an_empty_period_is_still_a_valid_file(self, client, rooms, today):
        response = client.get(
            f"{API}/export.csv",
            params={"from": str(today - timedelta(days=2)), "to": str(today)},
        )
        assert response.status_code == 200
        assert response.content.decode("utf-8-sig").strip() != ""

    def test_chart_links_point_at_the_same_window(self, client, rooms, today):
        start = today - timedelta(days=6)
        body = client.get(f"{API}/charts", params={"from": str(start), "to": str(today)}).json()

        for url in body.values():
            assert f"from={start}" in url
            assert f"to={today}" in url
