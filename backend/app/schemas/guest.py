"""Guest schemas."""

from __future__ import annotations

from datetime import date, datetime

from pydantic import BaseModel, ConfigDict, Field


class GuestRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    full_name: str
    email: str | None
    phone: str | None
    note: str | None
    created_at: datetime = Field(description="UTC timestamp.")


class GuestDetail(GuestRead):
    """A guest plus the aggregates the Guests screen shows."""

    total_bookings: int = Field(description="Non-cancelled bookings on record.")
    last_stay: date | None = Field(description="Check-out date of the most recent completed stay.")
    lifetime_value_vnd: int = Field(description="Total of completed stays, whole VND.")


class GuestCreate(BaseModel):
    full_name: str = Field(min_length=2, max_length=120, examples=["Nguyễn Văn An"])
    email: str | None = Field(default=None, max_length=160, examples=["an@example.com"])
    phone: str | None = Field(default=None, max_length=32, examples=["0901234567"])
    note: str | None = None


class GuestUpdate(BaseModel):
    full_name: str | None = Field(default=None, min_length=2, max_length=120)
    email: str | None = Field(default=None, max_length=160)
    phone: str | None = Field(default=None, max_length=32)
    note: str | None = None
