"""Analytics response schemas."""

from __future__ import annotations

from datetime import date

from pydantic import BaseModel, Field

from app.schemas.dashboard import OccupancyPoint, WindowRead


class RoomTypeBreakdown(BaseModel):
    room_type: str
    room_nights: int
    revenue_vnd: int
    adr_vnd: float
    revenue_share_pct: float


class WeekdayProfileRow(BaseModel):
    """Mean occupancy for one day of the week across the window."""

    weekday: str
    occupancy_rate: float
    sold_room_nights: int
    days: int = Field(description="How many of this weekday fall in the window.")


class OccupancyDistribution(BaseModel):
    """The spread of daily occupancy, not just its average.

    A hotel averaging 70 % with a 25-point spread is a very different business
    from one holding 70 % every night.
    """

    min: float
    p25: float
    median: float
    p75: float
    max: float
    std_dev: float
    best_day: str
    worst_day: str


class DailyPoint(OccupancyPoint):
    """A day of the trend, with the money attached."""

    room_revenue_vnd: int
    adr_vnd: float
    occupancy_rolling: float = Field(description="7-day trailing mean of occupancy_rate.")


class AnalyticsSummary(BaseModel):
    """`GET /analytics/summary` — the full report for an arbitrary date range."""

    window: WindowRead
    previous_window: WindowRead
    timezone: str
    currency: str = "VND"
    basis: str = Field(
        default="recognised_room_revenue",
        description=(
            "A stay's value is spread over the nights it actually occupies, and "
            "only the nights inside the window are counted."
        ),
    )

    sold_room_nights: int
    rentable_room_nights: int
    occupancy_rate: float
    room_revenue_vnd: int
    adr_vnd: float
    revpar_vnd: float
    average_stay_nights: float
    reservations_created: int
    repeat_guest_rate: float

    #: Relative change against the immediately preceding window of equal length.
    occupancy_growth_pct: float
    revenue_growth_pct: float

    distribution: OccupancyDistribution
    occupancy_by_day: list[DailyPoint]
    revenue_by_room_type: list[RoomTypeBreakdown]
    weekday_profile: list[WeekdayProfileRow]


class ChartLinks(BaseModel):
    """Where to fetch the server-rendered PNGs for the same window."""

    occupancy_chart: str
    revenue_chart: str
    export_csv: str


class AnalyticsRangeInfo(BaseModel):
    from_date: date
    to_date: date
    days: int
