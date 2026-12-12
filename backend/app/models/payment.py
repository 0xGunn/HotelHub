"""Payments against a reservation's folio."""

from __future__ import annotations

from datetime import datetime
from typing import TYPE_CHECKING

from sqlalchemy import CheckConstraint, DateTime, ForeignKey, Index, Integer, String
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.database import Base
from app.models.enums import PaymentMethod, PaymentStatus, sql_in_list

if TYPE_CHECKING:
    from app.models.reservation import Reservation


class Payment(Base):
    """Money actually taken for a stay.

    Kept deliberately separate from the booking's value: a confirmed booking
    that has not been settled is not revenue received. `/revenue` reports these
    rows; occupancy, ADR and RevPAR use recognised stay revenue instead.
    """

    __tablename__ = "payments"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    reservation_id: Mapped[int] = mapped_column(
        ForeignKey("reservations.id", ondelete="CASCADE"), nullable=False, index=True
    )

    amount_vnd: Mapped[int] = mapped_column(Integer, nullable=False)
    method: Mapped[str] = mapped_column(String(20), nullable=False, default=PaymentMethod.CARD)
    status: Mapped[str] = mapped_column(String(20), nullable=False, default=PaymentStatus.PENDING)

    #: When the money cleared, UTC. Null while the folio is still open.
    paid_at: Mapped[datetime | None] = mapped_column(DateTime, nullable=True)

    reservation: Mapped["Reservation"] = relationship(back_populates="payments", lazy="joined")

    __table_args__ = (
        CheckConstraint(f"status IN ({sql_in_list(PaymentStatus.ALL)})", name="ck_payments_status"),
        CheckConstraint(f"method IN ({sql_in_list(PaymentMethod.ALL)})", name="ck_payments_method"),
        CheckConstraint("amount_vnd >= 0", name="ck_payments_amount_non_negative"),
        Index("ix_payments_paid_at", "paid_at"),
    )

    def __repr__(self) -> str:  # pragma: no cover - debugging aid
        return f"<Payment {self.amount_vnd} VND {self.status}>"
