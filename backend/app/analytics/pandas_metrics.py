"""Analytical views over the booking data, built with Pandas and NumPy.

`kpi_service` answers "what is occupancy this week?". This module answers the
questions a manager asks next: how is it trending, which weekdays are weak,
which room type carries the revenue, how volatile is demand.

Everything returns a DataFrame so the Matplotlib renderers, the CSV export and
the JSON endpoints all read from the same numbers.
"""

from __future__ import annotations

import numpy as np
import pandas as pd
from sqlalchemy.orm import Session

from app.services import availability, kpi_service
from app.services.kpi_service import Window

#: Window for the trailing average drawn on the occupancy chart.
ROLLING_DAYS = 7


def daily_frame(db: Session, window: Window) -> pd.DataFrame:
    """One row per day: room nights, occupancy, revenue, ADR and a trend line.

    Columns: `day`, `weekday`, `sold_room_nights`, `rentable_room_nights`,
    `occupancy_rate`, `room_revenue_vnd`, `adr_vnd`, `occupancy_rolling`.
    """
    occupancy = kpi_service.occupancy_series(db, window)
    if occupancy.empty:
        return pd.DataFrame(
            columns=[
                "day",
                "weekday",
                "sold_room_nights",
                "rentable_room_nights",
                "occupancy_rate",
                "room_revenue_vnd",
                "adr_vnd",
                "occupancy_rolling",
            ]
        )

    nights = kpi_service.explode_nights(kpi_service.load_stays(db, window), window)
    if nights.empty:
        revenue = pd.DataFrame(columns=["day", "room_revenue_vnd"])
    else:
        revenue = nights.groupby("day", as_index=False).agg(
            room_revenue_vnd=("nightly_rate_vnd", "sum")
        )

    # Left merge: days with no stays keep an explicit zero instead of vanishing.
    frame = occupancy.merge(revenue, on="day", how="left")
    frame["room_revenue_vnd"] = frame["room_revenue_vnd"].fillna(0).astype("int64")

    sold = frame["sold_room_nights"].to_numpy(dtype=float)
    revenue_values = frame["room_revenue_vnd"].to_numpy(dtype=float)

    # NumPy's masked divide keeps a day with no sales at 0 rather than NaN.
    frame["adr_vnd"] = np.divide(
        revenue_values, sold, out=np.zeros_like(revenue_values), where=sold != 0
    )

    frame["weekday"] = frame["day"].dt.day_name()
    # `min_periods=1` so the line starts at the first day instead of after a week.
    frame["occupancy_rolling"] = (
        frame["occupancy_rate"].rolling(window=ROLLING_DAYS, min_periods=1).mean()
    )

    return frame[
        [
            "day",
            "weekday",
            "sold_room_nights",
            "rentable_room_nights",
            "occupancy_rate",
            "room_revenue_vnd",
            "adr_vnd",
            "occupancy_rolling",
        ]
    ]


def room_type_frame(db: Session, window: Window) -> pd.DataFrame:
    """Per room type: room nights, revenue, ADR and share of total revenue."""
    frame = kpi_service.revenue_by_room_type(db, window).copy()

    nights = frame["room_nights"].to_numpy(dtype=float)
    revenue = frame["revenue_vnd"].to_numpy(dtype=float)
    total = revenue.sum()

    frame["adr_vnd"] = np.divide(
        revenue, nights, out=np.zeros_like(revenue), where=nights != 0
    )
    frame["revenue_share_pct"] = (
        np.divide(revenue, total, out=np.zeros_like(revenue), where=total != 0) * 100
    )
    return frame


def weekday_profile(db: Session, window: Window) -> pd.DataFrame:
    """Mean occupancy per day of the week.

    This is what tells a manager that Tuesdays are soft — the kind of pattern a
    single headline number hides. Weekdays are returned in calendar order, not
    alphabetical, and days absent from the window are dropped.
    """
    frame = daily_frame(db, window)
    if frame.empty:
        return pd.DataFrame(columns=["weekday", "occupancy_rate", "sold_room_nights", "days"])

    grouped = frame.groupby("weekday", as_index=False).agg(
        occupancy_rate=("occupancy_rate", "mean"),
        sold_room_nights=("sold_room_nights", "sum"),
        days=("day", "count"),
    )

    order = [
        "Monday",
        "Tuesday",
        "Wednesday",
        "Thursday",
        "Friday",
        "Saturday",
        "Sunday",
    ]
    grouped["weekday"] = pd.Categorical(grouped["weekday"], categories=order, ordered=True)
    return grouped.sort_values("weekday").reset_index(drop=True)


def occupancy_distribution(db: Session, window: Window) -> dict[str, float]:
    """Spread of daily occupancy, so an average is not mistaken for a steady state.

    A hotel averaging 70 % with a 25-point spread is a very different business
    from one holding 70 % every night.
    """
    frame = daily_frame(db, window)
    if frame.empty:
        return {
            "min": 0.0,
            "p25": 0.0,
            "median": 0.0,
            "p75": 0.0,
            "max": 0.0,
            "std_dev": 0.0,
            "best_day": "",
            "worst_day": "",
        }

    values = frame["occupancy_rate"].to_numpy(dtype=float)
    percentiles = np.percentile(values, [25, 50, 75])

    return {
        "min": float(values.min()),
        "p25": float(percentiles[0]),
        "median": float(percentiles[1]),
        "p75": float(percentiles[2]),
        "max": float(values.max()),
        # Population standard deviation: this is the whole window, not a sample.
        "std_dev": float(np.std(values)),
        "best_day": str(frame.loc[frame["occupancy_rate"].idxmax(), "day"].date()),
        "worst_day": str(frame.loc[frame["occupancy_rate"].idxmin(), "day"].date()),
    }


def growth_rate(current: float, previous: float) -> float:
    """Relative change in percent, with a defined answer when the base is 0."""
    if previous == 0:
        return 0.0 if current == 0 else 100.0
    return float(np.divide(current - previous, previous) * 100)


def export_frame(db: Session, window: Window) -> pd.DataFrame:
    """The flat dataset behind `/analytics/export.csv`.

    One row per day, with the room-type split pivoted into columns so the file
    opens as a single rectangular table in Excel rather than three stacked
    blocks a spreadsheet cannot chart.
    """
    daily = daily_frame(db, window)
    if daily.empty:
        return daily

    nights = kpi_service.explode_nights(kpi_service.load_stays(db, window), window)
    if nights.empty:
        return daily.assign(day=daily["day"].dt.date)

    per_type = nights.groupby(["day", "room_type"], as_index=False).agg(
        revenue_vnd=("nightly_rate_vnd", "sum")
    )
    pivot = per_type.pivot(index="day", columns="room_type", values="revenue_vnd")
    pivot = pivot.fillna(0).astype("int64")
    pivot.columns = [f"revenue_{str(name).lower()}_vnd" for name in pivot.columns]

    merged = daily.merge(pivot, left_on="day", right_index=True, how="left")
    revenue_columns = [column for column in merged.columns if column.startswith("revenue_")]
    merged[revenue_columns] = merged[revenue_columns].fillna(0).astype("int64")

    # Dates, not timestamps: the file is read by people, not re-parsed.
    merged["day"] = merged["day"].dt.date
    merged["occupancy_rate"] = merged["occupancy_rate"].round(2)
    merged["occupancy_rolling"] = merged["occupancy_rolling"].round(2)
    merged["adr_vnd"] = merged["adr_vnd"].round(0).astype("int64")
    return merged


def to_csv_bytes(frame: pd.DataFrame) -> bytes:
    """Encode as UTF-8 with a BOM, so Excel renders Vietnamese correctly."""
    return frame.to_csv(index=False).encode("utf-8-sig")


def rentable_rooms_today(db: Session) -> int:
    """Convenience re-export, used by the report header."""
    return availability.rentable_room_count(db)
