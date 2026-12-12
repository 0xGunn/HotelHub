"""Payment and housekeeping-task schemas."""

from __future__ import annotations

from datetime import datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field

PaymentStatusLiteral = Literal["pending", "paid", "refunded"]
PaymentMethodLiteral = Literal["card", "cash", "transfer"]
TaskStatusLiteral = Literal["todo", "in_progress", "done"]


class PaymentRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    reservation_id: int
    confirmation_code: str
    guest_name: str
    room_type: str
    amount_vnd: int
    method: PaymentMethodLiteral
    status: PaymentStatusLiteral
    paid_at: datetime | None = Field(description="UTC instant the money cleared.")

    @classmethod
    def from_model(cls, payment) -> "PaymentRead":
        reservation = payment.reservation
        return cls(
            id=payment.id,
            reservation_id=payment.reservation_id,
            confirmation_code=reservation.confirmation_code,
            guest_name=reservation.guest.full_name,
            room_type=reservation.room.room_type.name,
            amount_vnd=payment.amount_vnd,
            method=payment.method,
            status=payment.status,
            paid_at=payment.paid_at,
        )


class PaymentCreate(BaseModel):
    reservation_id: int
    amount_vnd: int = Field(ge=0)
    method: PaymentMethodLiteral = "card"
    status: PaymentStatusLiteral = "paid"


class RevenueTotals(BaseModel):
    received_vnd: int = Field(description="Settled payments inside the window.")
    outstanding_vnd: int = Field(description="Folios opened but not yet settled.")
    settled_count: int


class HousekeepingTaskRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    room_id: int
    room_number: str
    room_type: str
    floor: int
    status: TaskStatusLiteral
    housekeeping_status: str
    assigned_to: str | None
    scheduled_at: datetime
    completed_at: datetime | None

    @classmethod
    def from_model(cls, task) -> "HousekeepingTaskRead":
        return cls(
            id=task.id,
            room_id=task.room_id,
            room_number=task.room.room_number,
            room_type=task.room.room_type.name,
            floor=task.room.floor,
            status=task.status,
            housekeeping_status=task.room.housekeeping_status,
            assigned_to=task.assigned_to,
            scheduled_at=task.scheduled_at,
            completed_at=task.completed_at,
        )
