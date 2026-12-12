"""Status vocabularies.

SQLite has no native ENUM, so these are stored as short strings and guarded by
CHECK constraints plus Pydantic validation. Keeping them as plain constants
also means no vendor-specific type ever reaches the schema.
"""

from typing import Final


class OperationalStatus:
    AVAILABLE: Final = "available"
    MAINTENANCE: Final = "maintenance"

    ALL: Final = (AVAILABLE, MAINTENANCE)


class HousekeepingStatus:
    CLEAN: Final = "clean"
    DIRTY: Final = "dirty"
    CLEANING: Final = "cleaning"
    MAINTENANCE: Final = "maintenance"

    ALL: Final = (CLEAN, DIRTY, CLEANING, MAINTENANCE)


class ReservationStatus:
    PENDING: Final = "pending"
    CONFIRMED: Final = "confirmed"
    CHECKED_IN: Final = "checked_in"
    CHECKED_OUT: Final = "checked_out"
    CANCELLED: Final = "cancelled"

    ALL: Final = (PENDING, CONFIRMED, CHECKED_IN, CHECKED_OUT, CANCELLED)

    #: Statuses that hold a room for their date range.
    #:
    #: MVP policy (GUIDE.md §7): a `pending` booking is only a request and does
    #: **not** block the room. Availability is re-checked when it is confirmed.
    BLOCKING: Final = (CONFIRMED, CHECKED_IN)

    #: Statuses whose nights count as sold for occupancy, ADR and RevPAR.
    #: A completed stay really did occupy the room, so it is included.
    OCCUPYING: Final = (CONFIRMED, CHECKED_IN, CHECKED_OUT)

    #: The only status changes the API accepts.
    TRANSITIONS: Final = {
        PENDING: (CONFIRMED, CANCELLED),
        CONFIRMED: (CHECKED_IN, CANCELLED),
        CHECKED_IN: (CHECKED_OUT,),
        CHECKED_OUT: (),
        CANCELLED: (),
    }


class PaymentStatus:
    PENDING: Final = "pending"
    PAID: Final = "paid"
    REFUNDED: Final = "refunded"

    ALL: Final = (PENDING, PAID, REFUNDED)


class PaymentMethod:
    CARD: Final = "card"
    CASH: Final = "cash"
    TRANSFER: Final = "transfer"

    ALL: Final = (CARD, CASH, TRANSFER)


class TaskStatus:
    TODO: Final = "todo"
    IN_PROGRESS: Final = "in_progress"
    DONE: Final = "done"

    ALL: Final = (TODO, IN_PROGRESS, DONE)


def sql_in_list(values: tuple[str, ...]) -> str:
    """Render a tuple as the body of a SQL `IN (...)` for a CHECK constraint."""
    return ", ".join(f"'{value}'" for value in values)
