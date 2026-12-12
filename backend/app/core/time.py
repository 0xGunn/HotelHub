"""Hotel-local time helpers.

Two rules keep dates honest across SQLite and MySQL:

1. **Days are hotel-local.** The hotel operates on `Asia/Ho_Chi_Minh` days.
   Every day boundary the API reasons about — KPI windows, "today", scheduled
   check-ins — is resolved here, so no endpoint has to think about timezones.

2. **Timestamps are stored as naive UTC.** SQLite has no timezone-aware type
   and silently drops `tzinfo` on the way in, which would turn an aware value
   into whatever wall clock it happened to carry. Storing naive UTC everywhere
   removes that trap and behaves identically on MySQL. Convert at the edges
   with `to_hotel_day` / `hotel_bounds_utc` rather than comparing a stored
   timestamp against a local date directly.
"""

from datetime import date, datetime, timedelta, timezone
from zoneinfo import ZoneInfo

from app.core.config import settings

HOTEL_TZ = ZoneInfo(settings.hotel_timezone)
UTC = timezone.utc


def utc_now() -> datetime:
    """Current instant as **naive UTC**, the project's storage convention."""
    return datetime.now(UTC).replace(tzinfo=None)


def hotel_today() -> date:
    """Today's date as the hotel's front desk would read it."""
    return datetime.now(HOTEL_TZ).date()


def to_hotel_day(moment: datetime) -> date:
    """Read a stored (naive UTC) timestamp as a hotel-local calendar day."""
    aware = moment.replace(tzinfo=UTC) if moment.tzinfo is None else moment
    return aware.astimezone(HOTEL_TZ).date()


def hotel_day_to_utc(day: date) -> datetime:
    """Midnight of a hotel-local day, as a naive UTC timestamp."""
    local_midnight = datetime(day.year, day.month, day.day, tzinfo=HOTEL_TZ)
    return local_midnight.astimezone(UTC).replace(tzinfo=None)


def hotel_bounds_utc(start: date, end: date) -> tuple[datetime, datetime]:
    """UTC bounds for the half-open local range `[start, end)`.

    Use these to filter stored timestamps by a local-day window, e.g. counting
    the bookings *created* on a given day.
    """
    return hotel_day_to_utc(start), hotel_day_to_utc(end)


def month_start(day: date) -> date:
    return day.replace(day=1)


def next_month_start(day: date) -> date:
    return (day.replace(day=1) + timedelta(days=32)).replace(day=1)


def previous_month_start(day: date) -> date:
    return (day.replace(day=1) - timedelta(days=1)).replace(day=1)


def week_start(day: date) -> date:
    """Monday of the week containing `day`."""
    return day - timedelta(days=day.weekday())


def days_between(start: date, end: date) -> int:
    """Whole days in the half-open range `[start, end)`."""
    return (end - start).days


def iter_days(start: date, end: date):
    """Yield each day in `[start, end)`."""
    current = start
    while current < end:
        yield current
        current += timedelta(days=1)
