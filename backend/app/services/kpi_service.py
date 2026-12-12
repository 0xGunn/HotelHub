"""KPI calculations, implemented once with Pandas and NumPy.

Both `/dashboard` and `/analytics` read from here, so a figure can never mean
two different things depending on which screen you look at. The definitions are
GUIDE.md §8 verbatim:

    occupancy = sold_room_nights / rentable_room_nights * 100
    ADR       = room_revenue / sold_room_nights
    RevPAR    = room_revenue / rentable_room_nights

`room_revenue` is **recognised** revenue: a stay's value is spread evenly over
its nights and only the nights inside the reporting window are counted. The
full value of a booking nobody has stayed in yet is not revenue.

Every window is half-open `[start, end)` over `Asia/Ho_Chi_Minh` local days.
"""

from __future__ import annotations

from dataclasses import dataclass
from datetime import date, timedelta

import numpy as np
import pandas as pd
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core.time import (
    days_between,
    hotel_bounds_utc,
    hotel_today,
    month_start,
    next_month_start,
    previous_month_start,
    week_start,
)
from app.models.enums import ReservationStatus
from app.models.reservation import Reservation
from app.models.room import Room, RoomType
from app.services import availability

#: Column layout of the per-reservation frame, so an empty result still has a
#: usable shape and every groupby below works on zero rows.
STAY_COLUMNS = [
    "reservation_id",
    "guest_id",
    "room_id",
    "room_type",
    "check_in",
    "check_out",
    "status",
    "nightly_rate_vnd",
    "nights",
]

NIGHT_COLUMNS = ["day", "room_id", "room_type", "guest_id", "nightly_rate_vnd"]


@dataclass(frozen=True)
class Window:
    """A half-open reporting range `[start, end)` of hotel-local days."""

    start: date
    end: date

    @property
    def days(self) -> int:
        return max(days_between(self.start, self.end), 0)

    def __str__(self) -> str:  # pragma: no cover - debugging aid
        return f"[{self.start}, {self.end})"


def resolve_range(range_name: str, today: date | None = None) -> tuple[Window, Window]:
    """Turn `today` / `week` / `month` into the current and preceding windows."""
    today = today or hotel_today()
    name = (range_name or "week").lower()

    if name == "today":
        current = Window(today, today + timedelta(days=1))
        previous = Window(today - timedelta(days=1), today)
    elif name == "month":
        start = month_start(today)
        current = Window(start, next_month_start(today))
        previous = Window(previous_month_start(today), start)
    else:  # "week" is the default
        start = week_start(today)
        current = Window(start, start + timedelta(days=7))
        previous = Window(start - timedelta(days=7), start)

    return current, previous


def safe_divide(numerator: float, denominator: float) -> float:
    """Division that yields 0 instead of NaN when the denominator is 0.

    `np.divide` with a `where` mask is used rather than an `if`, so the same
    helper works element-wise on arrays in the series calculations below.
    """
    return float(
        np.divide(
            numerator,
            denominator,
            out=np.zeros(1, dtype=float),
            where=np.asarray(denominator) != 0,
        )[0]
    )


# ---------------------------------------------------------------------------
# Loading
# ---------------------------------------------------------------------------


def load_stays(db: Session, window: Window | None = None) -> pd.DataFrame:
    """One row per reservation that occupies a room, as a DataFrame.

    Cancelled and pending bookings are excluded: neither holds a room, so
    neither contributes a sold room night.
    """
    query = (
        select(
            Reservation.id,
            Reservation.guest_id,
            Reservation.room_id,
            RoomType.name.label("room_type"),
            Reservation.check_in,
            Reservation.check_out,
            Reservation.status,
            Reservation.nightly_rate_vnd,
        )
        .join(Room, Reservation.room_id == Room.id)
        .join(RoomType, Room.room_type_id == RoomType.id)
        .where(Reservation.status.in_(ReservationStatus.OCCUPYING))
    )
    if window is not None:
        # Only stays that touch the window can contribute to it.
        query = query.where(
            Reservation.check_in < window.end,
            Reservation.check_out > window.start,
        )

    rows = db.execute(query).all()
    frame = pd.DataFrame(rows, columns=STAY_COLUMNS[:-1])
    if frame.empty:
        return pd.DataFrame(columns=STAY_COLUMNS)

    frame["check_in"] = pd.to_datetime(frame["check_in"])
    frame["check_out"] = pd.to_datetime(frame["check_out"])
    frame["nights"] = (frame["check_out"] - frame["check_in"]).dt.days
    return frame


def explode_nights(stays: pd.DataFrame, window: Window) -> pd.DataFrame:
    """Expand each stay into one row per room-night inside the window.

    Clipping to the window first is what makes partial stays correct at the
    boundaries: a booking that straddles the start of the month contributes
    only the nights that actually fall in the month.
    """
    if stays.empty:
        return pd.DataFrame(columns=NIGHT_COLUMNS)

    start = pd.Timestamp(window.start)
    end = pd.Timestamp(window.end)

    clipped = stays.copy()
    clipped["from"] = clipped["check_in"].clip(lower=start)
    clipped["to"] = clipped["check_out"].clip(upper=end)
    clipped = clipped[clipped["to"] > clipped["from"]]
    if clipped.empty:
        return pd.DataFrame(columns=NIGHT_COLUMNS)

    # `inclusive="left"` is the half-open range: the check-out day is not a night.
    clipped["day"] = [
        pd.date_range(row_from, row_to, freq="D", inclusive="left")
        for row_from, row_to in zip(clipped["from"], clipped["to"], strict=True)
    ]

    nights = clipped.explode("day", ignore_index=True)
    return nights[NIGHT_COLUMNS]


# ---------------------------------------------------------------------------
# Core metrics
# ---------------------------------------------------------------------------


def rentable_room_nights(db: Session, window: Window) -> int:
    """Sellable rooms × days in the window.

    Maintenance rooms are not inventory, so closing a room shrinks the
    denominator rather than depressing occupancy.
    """
    return availability.rentable_room_count(db) * window.days


@dataclass(frozen=True)
class Metrics:
    """Every headline figure for one window."""

    sold_room_nights: int
    rentable_room_nights: int
    occupancy_rate: float
    room_revenue_vnd: int
    adr_vnd: float
    revpar_vnd: float
    average_stay_nights: float
    reservations_created: int
    scheduled_check_ins: int
    repeat_guest_rate: float


def compute_metrics(db: Session, window: Window) -> Metrics:
    stays = load_stays(db, window)
    nights = explode_nights(stays, window)

    sold = int(len(nights))
    rentable = rentable_room_nights(db, window)
    revenue = int(nights["nightly_rate_vnd"].sum()) if sold else 0

    return Metrics(
        sold_room_nights=sold,
        rentable_room_nights=rentable,
        occupancy_rate=safe_divide(sold, rentable) * 100,
        room_revenue_vnd=revenue,
        adr_vnd=safe_divide(revenue, sold),
        revpar_vnd=safe_divide(revenue, rentable),
        average_stay_nights=average_stay(db, window),
        reservations_created=reservations_created(db, window),
        scheduled_check_ins=scheduled_check_ins(db, window),
        repeat_guest_rate=repeat_guest_rate(db, window),
    )


def occupancy_series(db: Session, window: Window) -> pd.DataFrame:
    """Occupancy per day: `day`, `sold_room_nights`, `rentable_room_nights`, `occupancy_rate`."""
    rentable_per_day = availability.rentable_room_count(db)
    calendar = pd.DataFrame(
        {"day": pd.date_range(window.start, window.end, freq="D", inclusive="left")}
    )
    if calendar.empty:
        return pd.DataFrame(
            columns=["day", "sold_room_nights", "rentable_room_nights", "occupancy_rate"]
        )

    nights = explode_nights(load_stays(db, window), window)
    sold = (
        nights.groupby("day", as_index=False).size().rename(columns={"size": "sold_room_nights"})
        if not nights.empty
        else pd.DataFrame(columns=["day", "sold_room_nights"])
    )

    # A left merge keeps days with no bookings in the series as explicit zeroes,
    # so the chart shows a dip rather than a gap.
    series = calendar.merge(sold, on="day", how="left")
    series["sold_room_nights"] = series["sold_room_nights"].fillna(0).astype(int)
    series["rentable_room_nights"] = rentable_per_day
    series["occupancy_rate"] = np.divide(
        series["sold_room_nights"].to_numpy(dtype=float),
        series["rentable_room_nights"].to_numpy(dtype=float),
        out=np.zeros(len(series), dtype=float),
        where=series["rentable_room_nights"].to_numpy(dtype=float) != 0,
    ) * 100

    return series


def revenue_by_room_type(db: Session, window: Window) -> pd.DataFrame:
    """Recognised revenue and room nights per room type.

    Every configured room type appears, including those with no sales, so the
    chart keeps a stable axis between periods.
    """
    all_types = [name for (name,) in db.execute(select(RoomType.name).order_by(RoomType.id)).all()]
    base = pd.DataFrame({"room_type": all_types})

    nights = explode_nights(load_stays(db, window), window)
    if nights.empty:
        base["room_nights"] = 0
        base["revenue_vnd"] = 0
        return base

    grouped = nights.groupby("room_type", as_index=False).agg(
        room_nights=("nightly_rate_vnd", "size"),
        revenue_vnd=("nightly_rate_vnd", "sum"),
    )
    merged = base.merge(grouped, on="room_type", how="left")
    merged["room_nights"] = merged["room_nights"].fillna(0).astype(int)
    merged["revenue_vnd"] = merged["revenue_vnd"].fillna(0).astype(int)
    return merged


def average_stay(db: Session, window: Window) -> float:
    """Mean nights booked, over stays *arriving* inside the window."""
    rows = db.execute(
        select(Reservation.check_in, Reservation.check_out).where(
            Reservation.status.in_(ReservationStatus.OCCUPYING),
            Reservation.check_in >= window.start,
            Reservation.check_in < window.end,
        )
    ).all()
    if not rows:
        return 0.0
    nights = np.array([(check_out - check_in).days for check_in, check_out in rows], dtype=float)
    return float(np.mean(nights))


def reservations_created(db: Session, window: Window) -> int:
    """Bookings whose `created_at` falls in the window — not check-ins.

    `created_at` is a stored UTC instant while the window is in hotel-local
    days, so the window is converted to UTC bounds and the filter runs in SQL.
    """
    created_from, created_to = hotel_bounds_utc(window.start, window.end)
    total = db.execute(
        select(func.count())
        .select_from(Reservation)
        .where(
            Reservation.created_at >= created_from,
            Reservation.created_at < created_to,
        )
    ).scalar_one()
    return int(total)


def scheduled_check_ins(db: Session, window: Window) -> int:
    """Bookings whose `check_in` day falls in the window (scheduled, not actual)."""
    total = db.execute(
        select(func.count())
        .select_from(Reservation)
        .where(
            Reservation.status != ReservationStatus.CANCELLED,
            Reservation.check_in >= window.start,
            Reservation.check_in < window.end,
        )
    ).scalar_one()
    return int(total)


def repeat_guest_rate(db: Session, window: Window) -> float:
    """Share of in-window guests who have two or more non-cancelled bookings."""
    rows = db.execute(
        select(Reservation.guest_id, Reservation.check_in).where(
            Reservation.status != ReservationStatus.CANCELLED
        )
    ).all()
    if not rows:
        return 0.0

    frame = pd.DataFrame(rows, columns=["guest_id", "check_in"])
    frame["check_in"] = pd.to_datetime(frame["check_in"])

    booking_counts = frame.groupby("guest_id").size()
    in_window = frame[
        (frame["check_in"] >= pd.Timestamp(window.start))
        & (frame["check_in"] < pd.Timestamp(window.end))
    ]["guest_id"].unique()

    if len(in_window) == 0:
        return 0.0
    repeat = int((booking_counts.reindex(in_window).fillna(0) >= 2).sum())
    return safe_divide(repeat, len(in_window)) * 100
