"""ORM models.

Importing this package registers every table on `Base.metadata`, which is what
Alembic autogenerate and the test fixtures rely on.
"""

from app.models.guest import Guest
from app.models.housekeeping import HousekeepingTask
from app.models.payment import Payment
from app.models.reservation import Reservation
from app.models.room import Room, RoomType

__all__ = [
    "Guest",
    "HousekeepingTask",
    "Payment",
    "Reservation",
    "Room",
    "RoomType",
]

from app.models.user import User, AuthSession
