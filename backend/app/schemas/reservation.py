"""Reservation schemas."""

from __future__ import annotations

from datetime import date, datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, model_validator

ReservationStatusLiteral = Literal["pending", "confirmed", "checked_in", "checked_out", "cancelled"]


class ReservationRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    confirmation_code: str

    guest_id: int
    guest_name: str
    room_id: int
    room_number: str
    room_type: str

    check_in: date = Field(description="First night of the stay, inclusive.")
    check_out: date = Field(description="Departure day, exclusive — the stay is [in, out).")
    nights: int

    status: ReservationStatusLiteral
    nightly_rate_vnd: int = Field(description="Rate snapshotted when the booking was created.")
    total_amount_vnd: int

    created_at: datetime
    updated_at: datetime

    @classmethod
    def from_model(cls, reservation) -> "ReservationRead":
        return cls(
            id=reservation.id,
            confirmation_code=reservation.confirmation_code,
            guest_id=reservation.guest_id,
            guest_name=reservation.guest.full_name,
            room_id=reservation.room_id,
            room_number=reservation.room.room_number,
            room_type=reservation.room.room_type.name,
            check_in=reservation.check_in,
            check_out=reservation.check_out,
            nights=reservation.nights,
            status=reservation.status,
            nightly_rate_vnd=reservation.nightly_rate_vnd,
            total_amount_vnd=reservation.total_amount_vnd,
            created_at=reservation.created_at,
            updated_at=reservation.updated_at,
        )


class ReservationCreate(BaseModel):
    guest_id: int
    room_id: int
    check_in: date
    check_out: date
    nightly_rate_vnd: int | None = Field(
        default=None,
        ge=0,
        description="Override the room type's list price. Defaults to the list price.",
    )

    @model_validator(mode="after")
    def _check_dates(self) -> "ReservationCreate":
        # Rejected here as a 422 before any database work happens; the service
        # and a CHECK constraint enforce the same rule again further down.
        if self.check_out <= self.check_in:
            raise ValueError("check_out must be at least one day after check_in")
        return self


class AvailabilityQuery(BaseModel):
    check_in: date
    check_out: date
    room_type_id: int | None = None
