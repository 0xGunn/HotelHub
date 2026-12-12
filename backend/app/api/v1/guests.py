"""`/guests` — guest CRUD, search and booking history."""

from __future__ import annotations

from typing import Annotated

from fastapi import APIRouter, Query, status
from sqlalchemy import select

from app.api.deps import DbSession, PaginationDep, paginate
from app.models.enums import ReservationStatus
from app.models.reservation import Reservation
from app.schemas.common import Page
from app.schemas.guest import GuestCreate, GuestDetail, GuestRead, GuestUpdate
from app.schemas.reservation import ReservationRead
from app.services import guest_service

router = APIRouter(prefix="/guests", tags=["guests"])


def _to_detail(db: DbSession, guest) -> GuestDetail:
    """Attach the aggregates the Guests screen shows."""
    bookings = list(
        db.scalars(
            select(Reservation).where(
                Reservation.guest_id == guest.id,
                Reservation.status != ReservationStatus.CANCELLED,
            )
        ).unique()
    )
    completed = [r for r in bookings if r.status == ReservationStatus.CHECKED_OUT]

    return GuestDetail(
        id=guest.id,
        full_name=guest.full_name,
        email=guest.email,
        phone=guest.phone,
        note=guest.note,
        created_at=guest.created_at,
        total_bookings=len(bookings),
        last_stay=max((r.check_out for r in completed), default=None),
        # Only completed stays count as value realised.
        lifetime_value_vnd=sum(r.total_amount_vnd for r in completed),
    )


@router.get("", response_model=Page[GuestDetail], summary="List guests")
def list_guests(
    db: DbSession,
    pagination: PaginationDep,
    search: Annotated[str | None, Query(description="Name, phone or e-mail.")] = None,
) -> Page[GuestDetail]:
    query = guest_service.list_guests_query(search)
    rows, total = paginate(db, query, pagination)
    return Page[GuestDetail](
        items=[_to_detail(db, guest) for guest in rows],
        total=total,
        page=pagination.page,
        page_size=pagination.page_size,
    )


@router.get("/{guest_id}", response_model=GuestDetail, summary="Guest detail")
def get_guest(db: DbSession, guest_id: int) -> GuestDetail:
    return _to_detail(db, guest_service.get_guest(db, guest_id))


@router.get(
    "/{guest_id}/reservations",
    response_model=list[ReservationRead],
    summary="A guest's booking history",
)
def guest_reservations(db: DbSession, guest_id: int) -> list[ReservationRead]:
    guest_service.get_guest(db, guest_id)  # 404 if the guest is unknown
    rows = db.scalars(
        select(Reservation)
        .where(Reservation.guest_id == guest_id)
        .order_by(Reservation.check_in.desc())
    ).unique()
    return [ReservationRead.from_model(reservation) for reservation in rows]


@router.post(
    "", response_model=GuestRead, status_code=status.HTTP_201_CREATED, summary="Create a guest"
)
def create_guest(db: DbSession, payload: GuestCreate) -> GuestRead:
    guest = guest_service.create_guest(db, **payload.model_dump())
    db.commit()
    db.refresh(guest)
    return GuestRead.model_validate(guest)


@router.patch("/{guest_id}", response_model=GuestRead, summary="Update a guest")
def update_guest(db: DbSession, guest_id: int, payload: GuestUpdate) -> GuestRead:
    guest = guest_service.get_guest(db, guest_id)
    guest = guest_service.update_guest(db, guest, **payload.model_dump(exclude_unset=True))
    db.commit()
    db.refresh(guest)
    return GuestRead.model_validate(guest)
