"""`/reservations` — the booking lifecycle.

Every status change goes through `reservation_service.transition`, so the state
machine and the overlap check are enforced identically no matter which endpoint
is called. A clash returns **HTTP 409**, exactly as the contract promises.
"""

from __future__ import annotations

from datetime import date
from typing import Annotated

from fastapi import APIRouter, Query, status

from app.api.deps import DbSession, PaginationDep, paginate
from app.models.enums import ReservationStatus
from app.schemas.common import ErrorResponse, Page
from app.schemas.reservation import (
    ReservationCreate,
    ReservationRead,
    ReservationStatusLiteral,
)
from app.services import reservation_service

router = APIRouter(prefix="/reservations", tags=["reservations"])

CONFLICT_RESPONSE = {
    status.HTTP_409_CONFLICT: {
        "model": ErrorResponse,
        "description": "The room is already held for those dates.",
    },
    status.HTTP_422_UNPROCESSABLE_CONTENT: {
        "model": ErrorResponse,
        "description": "The dates, the room or the requested transition are not acceptable.",
    },
}


@router.get("", response_model=Page[ReservationRead], summary="List reservations")
def list_reservations(
    db: DbSession,
    pagination: PaginationDep,
    search: Annotated[str | None, Query(description="Booking code, guest or room.")] = None,
    reservation_status: Annotated[
        ReservationStatusLiteral | None, Query(alias="status")
    ] = None,
    date_from: Annotated[
        date | None, Query(alias="from", description="Show stays that touch this day onwards.")
    ] = None,
    date_to: Annotated[
        date | None, Query(alias="to", description="Show stays starting on or before this day.")
    ] = None,
    room_id: int | None = None,
    guest_id: int | None = None,
) -> Page[ReservationRead]:
    query = reservation_service.list_reservations_query(
        search=search,
        status=reservation_status,
        date_from=date_from,
        date_to=date_to,
        room_id=room_id,
        guest_id=guest_id,
    )
    rows, total = paginate(db, query, pagination)
    return Page[ReservationRead](
        items=[ReservationRead.from_model(reservation) for reservation in rows],
        total=total,
        page=pagination.page,
        page_size=pagination.page_size,
    )


@router.get("/{reservation_id}", response_model=ReservationRead, summary="Reservation detail")
def get_reservation(db: DbSession, reservation_id: int) -> ReservationRead:
    return ReservationRead.from_model(reservation_service.get_reservation(db, reservation_id))


@router.post(
    "",
    response_model=ReservationRead,
    status_code=status.HTTP_201_CREATED,
    responses=CONFLICT_RESPONSE,
    summary="Create a pending reservation",
    description=(
        "Creates the booking in `pending`. Pending does not hold the room — "
        "availability is checked again when the booking is confirmed."
    ),
)
def create_reservation(db: DbSession, payload: ReservationCreate) -> ReservationRead:
    reservation = reservation_service.create_reservation(db, **payload.model_dump())
    db.commit()
    db.refresh(reservation)
    return ReservationRead.from_model(reservation)


def _transition_endpoint(next_status: str):
    def handler(db: DbSession, reservation_id: int) -> ReservationRead:
        reservation = reservation_service.get_reservation(db, reservation_id)
        reservation = reservation_service.transition(db, reservation, next_status)
        db.commit()
        db.refresh(reservation)
        return ReservationRead.from_model(reservation)

    return handler


router.add_api_route(
    "/{reservation_id}/confirm",
    _transition_endpoint(ReservationStatus.CONFIRMED),
    methods=["POST"],
    response_model=ReservationRead,
    responses=CONFLICT_RESPONSE,
    summary="Confirm a booking",
    description="Re-checks availability inside the transaction; returns 409 if the room was taken.",
)

router.add_api_route(
    "/{reservation_id}/check-in",
    _transition_endpoint(ReservationStatus.CHECKED_IN),
    methods=["POST"],
    response_model=ReservationRead,
    responses=CONFLICT_RESPONSE,
    summary="Check the guest in",
    description="Only from `confirmed`, and only on or after the arrival day.",
)

router.add_api_route(
    "/{reservation_id}/check-out",
    _transition_endpoint(ReservationStatus.CHECKED_OUT),
    methods=["POST"],
    response_model=ReservationRead,
    responses=CONFLICT_RESPONSE,
    summary="Check the guest out",
    description="Marks the room dirty, raises a housekeeping task and settles the folio.",
)

router.add_api_route(
    "/{reservation_id}/cancel",
    _transition_endpoint(ReservationStatus.CANCELLED),
    methods=["POST"],
    response_model=ReservationRead,
    responses=CONFLICT_RESPONSE,
    summary="Cancel a booking",
    description="Allowed from `pending` and `confirmed`; releases the room for those dates.",
)
