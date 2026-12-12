"""`/analytics` — the reporting screen.

Three kinds of output over the same numbers:

* **JSON** for the interactive charts and tables.
* **PNG**, rendered server-side with Matplotlib, for reports and slides.
* **CSV**, so the dataset can be opened in a spreadsheet and checked by hand.

The window is an arbitrary `[from, to]` inclusive range of hotel-local days,
converted internally to the half-open `[from, to+1)` every KPI uses.
"""

from __future__ import annotations

from datetime import date, timedelta
from typing import Annotated

from fastapi import APIRouter, Depends, Query, Response

from app.api.deps import DbSession
from app.core.config import settings
from app.core.time import hotel_today
from app.analytics import matplotlib_charts, pandas_metrics
from app.schemas.analytics import (
    AnalyticsSummary,
    ChartLinks,
    DailyPoint,
    OccupancyDistribution,
    RoomTypeBreakdown,
    WeekdayProfileRow,
)
from app.schemas.dashboard import WindowRead
from app.services import kpi_service
from app.services.errors import ValidationError
from app.services.kpi_service import Window

router = APIRouter(prefix="/analytics", tags=["analytics"])

#: Guard rail: a request for a decade of days would build a DataFrame nobody
#: asked for and render an unreadable chart.
MAX_WINDOW_DAYS = 366

DEFAULT_SPAN_DAYS = 29


def range_window(
    date_from: Annotated[
        date | None,
        Query(alias="from", description="First day of the report, inclusive."),
    ] = None,
    date_to: Annotated[
        date | None,
        Query(alias="to", description="Last day of the report, inclusive."),
    ] = None,
) -> Window:
    """Resolve the query parameters into a half-open window.

    Defaults to the 30 days ending today, which is what the screen opens on.
    """
    today = hotel_today()
    end = date_to or today
    start = date_from or (end - timedelta(days=DEFAULT_SPAN_DAYS))

    if start > end:
        raise ValidationError(
            "`from` must not be later than `to`.", **{"from": str(start), "to": str(end)}
        )

    # The API range is inclusive; every KPI window is half-open.
    window = Window(start, end + timedelta(days=1))
    if window.days > MAX_WINDOW_DAYS:
        raise ValidationError(
            f"The report window cannot exceed {MAX_WINDOW_DAYS} days.",
            requested_days=window.days,
        )
    return window


WindowDep = Annotated[Window, Depends(range_window)]


def _no_store(extra: dict[str, str] | None = None) -> dict[str, str]:
    """These responses are derived from live data; never let a proxy keep them."""
    headers = {"Cache-Control": "no-store"}
    headers.update(extra or {})
    return headers


def _previous_window(window: Window) -> Window:
    """The window of equal length immediately before this one."""
    span = timedelta(days=window.days)
    return Window(window.start - span, window.start)


@router.get(
    "/summary",
    response_model=AnalyticsSummary,
    summary="Full report for a date range",
    description=(
        "Occupancy, ADR and RevPAR over any range, with the daily trend, the "
        "room-type split, a weekday profile and the spread of daily occupancy. "
        "Computed with Pandas and NumPy from the same formulas the dashboard uses."
    ),
)
def summary(db: DbSession, window: WindowDep) -> AnalyticsSummary:
    previous = _previous_window(window)

    metrics = kpi_service.compute_metrics(db, window)
    before = kpi_service.compute_metrics(db, previous)

    daily = pandas_metrics.daily_frame(db, window)
    by_type = pandas_metrics.room_type_frame(db, window)
    weekdays = pandas_metrics.weekday_profile(db, window)
    distribution = pandas_metrics.occupancy_distribution(db, window)

    return AnalyticsSummary(
        window=WindowRead(start=window.start, end=window.end),
        previous_window=WindowRead(start=previous.start, end=previous.end),
        timezone=settings.hotel_timezone,
        sold_room_nights=metrics.sold_room_nights,
        rentable_room_nights=metrics.rentable_room_nights,
        occupancy_rate=round(metrics.occupancy_rate, 2),
        room_revenue_vnd=metrics.room_revenue_vnd,
        adr_vnd=round(metrics.adr_vnd, 2),
        revpar_vnd=round(metrics.revpar_vnd, 2),
        average_stay_nights=round(metrics.average_stay_nights, 2),
        reservations_created=metrics.reservations_created,
        repeat_guest_rate=round(metrics.repeat_guest_rate, 2),
        occupancy_growth_pct=round(
            pandas_metrics.growth_rate(metrics.occupancy_rate, before.occupancy_rate), 2
        ),
        revenue_growth_pct=round(
            pandas_metrics.growth_rate(metrics.room_revenue_vnd, before.room_revenue_vnd), 2
        ),
        distribution=OccupancyDistribution(
            **{key: round(value, 2) if isinstance(value, float) else value
               for key, value in distribution.items()}
        ),
        occupancy_by_day=[
            DailyPoint(
                day=row.day.date(),
                sold_room_nights=int(row.sold_room_nights),
                rentable_room_nights=int(row.rentable_room_nights),
                occupancy_rate=round(float(row.occupancy_rate), 2),
                room_revenue_vnd=int(row.room_revenue_vnd),
                adr_vnd=round(float(row.adr_vnd), 2),
                occupancy_rolling=round(float(row.occupancy_rolling), 2),
            )
            for row in daily.itertuples()
        ],
        revenue_by_room_type=[
            RoomTypeBreakdown(
                room_type=str(row.room_type),
                room_nights=int(row.room_nights),
                revenue_vnd=int(row.revenue_vnd),
                adr_vnd=round(float(row.adr_vnd), 2),
                revenue_share_pct=round(float(row.revenue_share_pct), 2),
            )
            for row in by_type.itertuples()
        ],
        weekday_profile=[
            WeekdayProfileRow(
                weekday=str(row.weekday),
                occupancy_rate=round(float(row.occupancy_rate), 2),
                sold_room_nights=int(row.sold_room_nights),
                days=int(row.days),
            )
            for row in weekdays.itertuples()
        ],
    )


@router.get(
    "/charts",
    response_model=ChartLinks,
    summary="URLs of the rendered charts for a window",
)
def chart_links(window: WindowDep) -> ChartLinks:
    last_day = window.end - timedelta(days=1)
    query = f"?from={window.start}&to={last_day}"
    prefix = f"{settings.api_v1_prefix}/analytics"
    return ChartLinks(
        occupancy_chart=f"{prefix}/occupancy-chart.png{query}",
        revenue_chart=f"{prefix}/revenue-chart.png{query}",
        export_csv=f"{prefix}/export.csv{query}",
    )


@router.get(
    "/occupancy-chart.png",
    summary="Occupancy trend as a PNG",
    description="Rendered server-side with Matplotlib on the Agg backend.",
    response_class=Response,
    responses={200: {"content": {"image/png": {}}, "description": "A PNG image."}},
)
def occupancy_chart(db: DbSession, window: WindowDep) -> Response:
    frame = pandas_metrics.daily_frame(db, window)
    last_day = window.end - timedelta(days=1)
    png = matplotlib_charts.occupancy_chart(
        frame, title=f"Occupancy by day · {window.start} → {last_day}"
    )
    return Response(content=png, media_type="image/png", headers=_no_store())


@router.get(
    "/revenue-chart.png",
    summary="Room revenue by type as a PNG",
    description="Rendered server-side with Matplotlib on the Agg backend.",
    response_class=Response,
    responses={200: {"content": {"image/png": {}}, "description": "A PNG image."}},
)
def revenue_chart(db: DbSession, window: WindowDep) -> Response:
    frame = pandas_metrics.room_type_frame(db, window)
    last_day = window.end - timedelta(days=1)
    png = matplotlib_charts.revenue_chart(
        frame, title=f"Room revenue by type · {window.start} → {last_day}"
    )
    return Response(content=png, media_type="image/png", headers=_no_store())


@router.get(
    "/export.csv",
    summary="Download the report dataset",
    description=(
        "One row per day, with the room-type revenue split pivoted into columns. "
        "Encoded UTF-8 with a BOM so Excel renders Vietnamese names correctly."
    ),
    response_class=Response,
    responses={200: {"content": {"text/csv": {}}, "description": "A CSV file."}},
)
def export_csv(db: DbSession, window: WindowDep) -> Response:
    frame = pandas_metrics.export_frame(db, window)
    last_day = window.end - timedelta(days=1)
    filename = f"hotelhub-analytics-{window.start}-to-{last_day}.csv"

    return Response(
        content=pandas_metrics.to_csv_bytes(frame),
        media_type="text/csv; charset=utf-8",
        headers=_no_store({"Content-Disposition": f'attachment; filename="{filename}"'}),
    )
