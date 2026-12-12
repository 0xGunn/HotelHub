"""Dashboard and analytics response schemas.

These mirror the contract sketched in GUIDE.md §9. Each KPI carries the same
measure over the preceding period, so the UI never has to invent a growth
figure — and never shows one that was not computed from data.
"""

from __future__ import annotations

from datetime import date
from typing import Literal

from pydantic import BaseModel, Field

RangeLiteral = Literal["today", "week", "month"]


class MetricValue(BaseModel):
    value: float
    previous_value: float
    unit: str | None = None


class WindowRead(BaseModel):
    """The half-open day range a figure was computed over."""

    start: date
    end: date = Field(description="Exclusive.")


class DashboardSummary(BaseModel):
    range: RangeLiteral
    timezone: str
    window: WindowRead
    previous_window: WindowRead

    occupancy_rate: MetricValue
    available_rooms_today: MetricValue
    reservations_created: MetricValue
    scheduled_check_ins: MetricValue


class OccupancyPoint(BaseModel):
    day: date
    sold_room_nights: int
    rentable_room_nights: int
    occupancy_rate: float


class OccupancySeries(BaseModel):
    range: RangeLiteral | None = None
    window: WindowRead
    points: list[OccupancyPoint]


class RevenueByRoomType(BaseModel):
    room_type: str
    room_nights: int
    revenue_vnd: int


class RevenueSeries(BaseModel):
    range: RangeLiteral | None = None
    window: WindowRead
    basis: str = Field(
        default="recognised_room_revenue",
        description=(
            "How revenue was derived. 'recognised_room_revenue' spreads a stay's "
            "value over the nights actually inside the window."
        ),
    )
    currency: str = "VND"
    items: list[RevenueByRoomType]


class PerformanceRow(BaseModel):
    key: str
    metric: str
    current: float
    previous: float
    #: 'pp' = percentage points (for rates), 'percent' = relative change.
    change_kind: Literal["pp", "percent"]
    unit: str | None = None


class PerformanceReview(BaseModel):
    range: RangeLiteral
    window: WindowRead
    previous_window: WindowRead
    rows: list[PerformanceRow]


class GuestInsight(BaseModel):
    key: str
    title: str
    value: float
    previous_value: float
    unit: str | None = None
    detail: str


class GuestInsights(BaseModel):
    range: RangeLiteral
    items: list[GuestInsight]


class UpcomingBooking(BaseModel):
    id: int
    confirmation_code: str
    guest_name: str
    room_number: str
    room_type: str
    nights: int
    day: date
    kind: Literal["check-in", "check-out"]
    status: str
