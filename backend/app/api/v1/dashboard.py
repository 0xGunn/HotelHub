"""`/dashboard` — every figure the Overview screen shows.

All of it comes from `kpi_service`, so the dashboard and the analytics screen
can never disagree about what "occupancy" means.
"""

from __future__ import annotations

from typing import Annotated

from fastapi import APIRouter, Query
from sqlalchemy import select

from app.api.deps import DbSession
from app.core.config import settings
from app.core.time import hotel_today
from app.models.enums import ReservationStatus
from app.models.reservation import Reservation
from app.schemas.dashboard import (
    DashboardSummary,
    GuestInsight,
    GuestInsights,
    MetricValue,
    OccupancyPoint,
    OccupancySeries,
    PerformanceReview,
    PerformanceRow,
    RangeLiteral,
    RevenueByRoomType,
    RevenueSeries,
    UpcomingBooking,
    WindowRead,
)
from app.services import availability, kpi_service

router = APIRouter(prefix="/dashboard", tags=["dashboard"])

RangeQuery = Annotated[RangeLiteral, Query(description="Reporting period.")]


def _window(window: kpi_service.Window) -> WindowRead:
    return WindowRead(start=window.start, end=window.end)


@router.get("/summary", response_model=DashboardSummary, summary="The four KPI cards")
def summary(db: DbSession, range: RangeQuery = "week") -> DashboardSummary:
    current, previous = kpi_service.resolve_range(range)
    now = kpi_service.compute_metrics(db, current)
    before = kpi_service.compute_metrics(db, previous)

    today = hotel_today()
    # "Available rooms" is a snapshot of one day, not an average over the
    # window, so it is compared against the same snapshot one period earlier.
    previous_snapshot_day = previous.start + (today - current.start)

    return DashboardSummary(
        range=range,
        timezone=settings.hotel_timezone,
        window=_window(current),
        previous_window=_window(previous),
        occupancy_rate=MetricValue(
            value=round(now.occupancy_rate, 2),
            previous_value=round(before.occupancy_rate, 2),
            unit="%",
        ),
        available_rooms_today=MetricValue(
            value=availability.available_rooms_on(db, today),
            previous_value=availability.available_rooms_on(db, previous_snapshot_day),
            unit="rooms",
        ),
        reservations_created=MetricValue(
            value=now.reservations_created,
            previous_value=before.reservations_created,
        ),
        scheduled_check_ins=MetricValue(
            value=now.scheduled_check_ins,
            previous_value=before.scheduled_check_ins,
        ),
    )


@router.get("/occupancy", response_model=OccupancySeries, summary="Occupancy per day")
def occupancy(db: DbSession, range: RangeQuery = "week") -> OccupancySeries:
    current, _ = kpi_service.resolve_range(range)

    # A single-day window would plot a single point, so "today" shows the
    # trailing seven days instead. The window is reported either way.
    if range == "today":
        from datetime import timedelta

        current = kpi_service.Window(current.end - timedelta(days=7), current.end)

    frame = kpi_service.occupancy_series(db, current)
    return OccupancySeries(
        range=range,
        window=_window(current),
        points=[
            OccupancyPoint(
                day=row.day.date(),
                sold_room_nights=int(row.sold_room_nights),
                rentable_room_nights=int(row.rentable_room_nights),
                occupancy_rate=round(float(row.occupancy_rate), 2),
            )
            for row in frame.itertuples()
        ],
    )


@router.get(
    "/revenue-by-room-type",
    response_model=RevenueSeries,
    summary="Recognised room revenue per room type",
)
def revenue_by_room_type(db: DbSession, range: RangeQuery = "week") -> RevenueSeries:
    current, _ = kpi_service.resolve_range(range)
    frame = kpi_service.revenue_by_room_type(db, current)
    return RevenueSeries(
        range=range,
        window=_window(current),
        items=[
            RevenueByRoomType(
                room_type=row.room_type,
                room_nights=int(row.room_nights),
                revenue_vnd=int(row.revenue_vnd),
            )
            for row in frame.itertuples()
        ],
    )


@router.get("/performance", response_model=PerformanceReview, summary="Performance review table")
def performance(db: DbSession, range: RangeQuery = "week") -> PerformanceReview:
    current, previous = kpi_service.resolve_range(range)
    now = kpi_service.compute_metrics(db, current)
    before = kpi_service.compute_metrics(db, previous)

    rows = [
        PerformanceRow(
            key="occupancy",
            metric="Occupancy Rate",
            current=round(now.occupancy_rate, 2),
            previous=round(before.occupancy_rate, 2),
            change_kind="pp",
            unit="%",
        ),
        PerformanceRow(
            key="adr",
            metric="Average Daily Rate (ADR)",
            current=round(now.adr_vnd),
            previous=round(before.adr_vnd),
            change_kind="percent",
            unit="VND",
        ),
        PerformanceRow(
            key="revpar",
            metric="Revenue per Available Room (RevPAR)",
            current=round(now.revpar_vnd),
            previous=round(before.revpar_vnd),
            change_kind="percent",
            unit="VND",
        ),
        PerformanceRow(
            key="stay",
            metric="Average Stay",
            current=round(now.average_stay_nights, 2),
            previous=round(before.average_stay_nights, 2),
            change_kind="percent",
            unit="nights",
        ),
        PerformanceRow(
            key="reservations",
            metric="Total Reservations",
            current=now.reservations_created,
            previous=before.reservations_created,
            change_kind="percent",
        ),
    ]

    return PerformanceReview(
        range=range,
        window=_window(current),
        previous_window=_window(previous),
        rows=rows,
    )


@router.get("/guest-insights", response_model=GuestInsights, summary="Guest trends")
def guest_insights(db: DbSession, range: RangeQuery = "week") -> GuestInsights:
    current, previous = kpi_service.resolve_range(range)

    repeat_now = kpi_service.repeat_guest_rate(db, current)
    repeat_before = kpi_service.repeat_guest_rate(db, previous)
    stay_now = kpi_service.average_stay(db, current)
    stay_before = kpi_service.average_stay(db, previous)

    return GuestInsights(
        range=range,
        items=[
            GuestInsight(
                key="repeat",
                title="Repeat Guests",
                value=round(repeat_now, 1),
                previous_value=round(repeat_before, 1),
                unit="%",
                detail="Share of arriving guests with two or more non-cancelled bookings.",
            ),
            GuestInsight(
                key="stay",
                title="Average Stay",
                value=round(stay_now, 2),
                previous_value=round(stay_before, 2),
                unit="nights",
                detail="Mean nights booked, over stays arriving in the period.",
            ),
        ],
    )


@router.get(
    "/upcoming-bookings",
    response_model=list[UpcomingBooking],
    summary="Next arrivals and departures",
)
def upcoming_bookings(
    db: DbSession,
    limit: Annotated[int, Query(ge=1, le=50)] = 5,
) -> list[UpcomingBooking]:
    today = hotel_today()

    arrivals = db.scalars(
        select(Reservation)
        .where(
            Reservation.status.in_([ReservationStatus.PENDING, ReservationStatus.CONFIRMED]),
            Reservation.check_in >= today,
        )
        .order_by(Reservation.check_in, Reservation.id)
        .limit(limit)
    ).unique()

    departures = db.scalars(
        select(Reservation)
        .where(
            Reservation.status == ReservationStatus.CHECKED_IN,
            Reservation.check_out >= today,
        )
        .order_by(Reservation.check_out, Reservation.id)
        .limit(limit)
    ).unique()

    def to_event(reservation: Reservation, kind: str, day) -> UpcomingBooking:
        return UpcomingBooking(
            id=reservation.id,
            confirmation_code=reservation.confirmation_code,
            guest_name=reservation.guest.full_name,
            room_number=reservation.room.room_number,
            room_type=reservation.room.room_type.name,
            nights=reservation.nights,
            day=day,
            kind=kind,
            status=reservation.status,
        )

    events = [to_event(r, "check-in", r.check_in) for r in arrivals]
    events += [to_event(r, "check-out", r.check_out) for r in departures]
    events.sort(key=lambda event: (event.day, event.id))
    return events[:limit]
