"""Room and room-type schemas."""

from __future__ import annotations

from typing import Literal

from pydantic import BaseModel, ConfigDict, Field

OperationalStatusLiteral = Literal["available", "maintenance"]
HousekeepingStatusLiteral = Literal["clean", "dirty", "cleaning", "maintenance"]


class RoomTypeRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    name: str
    base_price_vnd: int = Field(description="List price per night, whole VND.")
    capacity: int


class RoomRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    room_number: str
    floor: int
    is_active: bool
    operational_status: OperationalStatusLiteral
    housekeeping_status: HousekeepingStatusLiteral

    room_type_id: int
    room_type: str = Field(description="Room type name, flattened for convenience.")
    base_price_vnd: int
    capacity: int

    @classmethod
    def from_model(cls, room) -> "RoomRead":
        return cls(
            id=room.id,
            room_number=room.room_number,
            floor=room.floor,
            is_active=room.is_active,
            operational_status=room.operational_status,
            housekeeping_status=room.housekeeping_status,
            room_type_id=room.room_type_id,
            room_type=room.room_type.name,
            base_price_vnd=room.room_type.base_price_vnd,
            capacity=room.room_type.capacity,
        )


class RoomCreate(BaseModel):
    room_number: str = Field(min_length=1, max_length=20, examples=["501"])
    room_type_id: int
    floor: int = Field(default=1, ge=1)
    is_active: bool = True
    operational_status: OperationalStatusLiteral = "available"
    housekeeping_status: HousekeepingStatusLiteral = "clean"


class RoomUpdate(BaseModel):
    """Every field optional — only what is sent gets changed."""

    room_number: str | None = Field(default=None, min_length=1, max_length=20)
    room_type_id: int | None = None
    floor: int | None = Field(default=None, ge=1)
    is_active: bool | None = None
    operational_status: OperationalStatusLiteral | None = None
    housekeeping_status: HousekeepingStatusLiteral | None = None


class HousekeepingUpdate(BaseModel):
    housekeeping_status: HousekeepingStatusLiteral
