"""Guest records: normalisation, duplicate detection and search."""

from __future__ import annotations

import re

from sqlalchemy import Select, func, select
from sqlalchemy.orm import Session

from app.models.guest import Guest
from app.services.errors import NotFoundError, ValidationError


def normalise_email(email: str | None) -> str | None:
    """Lowercase and trim, or `None` when nothing usable was given."""
    if email is None:
        return None
    cleaned = email.strip().lower()
    return cleaned or None


def normalise_phone(phone: str | None) -> str | None:
    """Keep digits and a leading `+` only, so `090 123 45 67` matches `0901234567`."""
    if phone is None:
        return None
    cleaned = re.sub(r"[^\d+]", "", phone.strip())
    return cleaned or None


def get_guest(db: Session, guest_id: int) -> Guest:
    guest = db.get(Guest, guest_id)
    if guest is None:
        raise NotFoundError(f"Guest {guest_id} does not exist.")
    return guest


def _assert_email_available(db: Session, email: str | None, exclude_id: int | None = None) -> None:
    if email is None:
        return
    query = select(Guest).where(func.lower(Guest.email) == email)
    if exclude_id is not None:
        query = query.where(Guest.id != exclude_id)
    if db.scalars(query).first() is not None:
        raise ValidationError(f"Another guest already uses {email}.", email=email)


def create_guest(
    db: Session,
    *,
    full_name: str,
    email: str | None = None,
    phone: str | None = None,
    note: str | None = None,
) -> Guest:
    name = (full_name or "").strip()
    if len(name) < 2:
        raise ValidationError("full_name must be at least 2 characters.")

    email = normalise_email(email)
    _assert_email_available(db, email)

    guest = Guest(
        full_name=name,
        email=email,
        phone=normalise_phone(phone),
        note=(note or "").strip() or None,
    )
    db.add(guest)
    db.flush()
    return guest


def update_guest(db: Session, guest: Guest, **changes: object) -> Guest:
    """Apply a partial update. Only keys that were supplied are touched."""
    if "full_name" in changes:
        name = str(changes["full_name"] or "").strip()
        if len(name) < 2:
            raise ValidationError("full_name must be at least 2 characters.")
        guest.full_name = name

    if "email" in changes:
        email = normalise_email(changes["email"])  # type: ignore[arg-type]
        _assert_email_available(db, email, exclude_id=guest.id)
        guest.email = email

    if "phone" in changes:
        guest.phone = normalise_phone(changes["phone"])  # type: ignore[arg-type]

    if "note" in changes:
        note = str(changes["note"] or "").strip()
        guest.note = note or None

    db.flush()
    return guest


def list_guests_query(search: str | None = None) -> Select[tuple[Guest]]:
    """Search by name, phone or e-mail.

    The phone term is normalised the same way stored numbers are, so typing
    `090 123 4567` finds `0901234567`.
    """
    query = select(Guest)
    if search:
        term = search.strip()
        pattern = f"%{term}%"
        conditions = Guest.full_name.ilike(pattern) | Guest.email.ilike(pattern)

        digits = normalise_phone(term)
        if digits:
            conditions = conditions | Guest.phone.ilike(f"%{digits}%")

        query = query.where(conditions)

    return query.order_by(Guest.full_name)
