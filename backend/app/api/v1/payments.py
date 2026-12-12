"""`/payments` — money actually received.

Deliberately separate from booked value. A confirmed booking that has not been
settled is not revenue, and the two totals are never added together.
"""

from __future__ import annotations

from datetime import date
from typing import Annotated

from fastapi import APIRouter, Query, status
from sqlalchemy import func, select

from app.api.deps import DbSession, PaginationDep, paginate
from app.core.time import hotel_bounds_utc, utc_now
from app.models.enums import PaymentStatus
from app.models.payment import Payment
from app.schemas.common import Page
from app.schemas.payment import (
    PaymentCreate,
    PaymentMethodLiteral,
    PaymentRead,
    RevenueTotals,
)
from app.services import reservation_service

router = APIRouter(prefix="/payments", tags=["payments"])


def _settled_filter(date_from: date | None, date_to: date | None):
    conditions = [Payment.status == PaymentStatus.PAID, Payment.paid_at.is_not(None)]
    if date_from is not None and date_to is not None:
        # `paid_at` is a UTC instant; the filter is in hotel-local days.
        start, end = hotel_bounds_utc(date_from, date_to)
        conditions += [Payment.paid_at >= start, Payment.paid_at < end]
    elif date_from is not None:
        start, _ = hotel_bounds_utc(date_from, date_from)
        conditions.append(Payment.paid_at >= start)
    elif date_to is not None:
        _, end = hotel_bounds_utc(date_to, date_to)
        conditions.append(Payment.paid_at < end)
    return conditions


@router.get("", response_model=Page[PaymentRead], summary="List settled payments")
def list_payments(
    db: DbSession,
    pagination: PaginationDep,
    date_from: Annotated[
        date | None, Query(alias="from", description="Settled on or after this local day.")
    ] = None,
    date_to: Annotated[
        date | None, Query(alias="to", description="Settled before this local day (exclusive).")
    ] = None,
    method: PaymentMethodLiteral | None = None,
    search: Annotated[str | None, Query(description="Booking code or guest name.")] = None,
) -> Page[PaymentRead]:
    from app.models.guest import Guest
    from app.models.reservation import Reservation

    query = select(Payment).where(*_settled_filter(date_from, date_to))

    if method:
        query = query.where(Payment.method == method)
    if search:
        pattern = f"%{search.strip()}%"
        query = (
            query.join(Reservation, Payment.reservation_id == Reservation.id)
            .join(Guest, Reservation.guest_id == Guest.id)
            .where(Reservation.confirmation_code.ilike(pattern) | Guest.full_name.ilike(pattern))
        )

    query = query.order_by(Payment.paid_at.desc(), Payment.id.desc())
    rows, total = paginate(db, query, pagination)
    return Page[PaymentRead](
        items=[PaymentRead.from_model(payment) for payment in rows],
        total=total,
        page=pagination.page,
        page_size=pagination.page_size,
    )


@router.get("/totals", response_model=RevenueTotals, summary="Received and outstanding")
def totals(
    db: DbSession,
    date_from: Annotated[date | None, Query(alias="from")] = None,
    date_to: Annotated[date | None, Query(alias="to")] = None,
) -> RevenueTotals:
    received = db.execute(
        select(func.coalesce(func.sum(Payment.amount_vnd), 0), func.count()).where(
            *_settled_filter(date_from, date_to)
        )
    ).one()

    outstanding = db.execute(
        select(func.coalesce(func.sum(Payment.amount_vnd), 0)).where(
            Payment.status == PaymentStatus.PENDING
        )
    ).scalar_one()

    return RevenueTotals(
        received_vnd=int(received[0]),
        settled_count=int(received[1]),
        outstanding_vnd=int(outstanding),
    )


@router.post(
    "", response_model=PaymentRead, status_code=status.HTTP_201_CREATED, summary="Record a payment"
)
def create_payment(db: DbSession, payload: PaymentCreate) -> PaymentRead:
    reservation = reservation_service.get_reservation(db, payload.reservation_id)

    payment = Payment(
        reservation_id=reservation.id,
        amount_vnd=payload.amount_vnd,
        method=payload.method,
        status=payload.status,
        paid_at=utc_now() if payload.status == PaymentStatus.PAID else None,
    )
    db.add(payment)
    db.commit()
    db.refresh(payment)
    return PaymentRead.from_model(payment)
