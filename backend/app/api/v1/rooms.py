"""`/rooms` — inventory CRUD and date-range availability."""

from __future__ import annotations

from datetime import date
from typing import Annotated

from fastapi import APIRouter, Query, status

from app.api.deps import DbSession, PaginationDep, paginate
from app.schemas.common import Page
from app.schemas.room import (
    HousekeepingStatusLiteral,
    HousekeepingUpdate,
    OperationalStatusLiteral,
    RoomCreate,
    RoomRead,
    RoomTypeRead,
    RoomUpdate,
)
from app.services import availability, room_service

router = APIRouter(prefix="/rooms", tags=["rooms"])


@router.get("", response_model=Page[RoomRead], summary="List rooms")
def list_rooms(
    db: DbSession,
    pagination: PaginationDep,
    search: Annotated[str | None, Query(description="Room number or type.")] = None,
    room_type_id: int | None = None,
    operational_status: OperationalStatusLiteral | None = None,
    housekeeping_status: HousekeepingStatusLiteral | None = None,
    is_active: bool | None = None,
) -> Page[RoomRead]:
    query = room_service.list_rooms_query(
        search=search,
        room_type_id=room_type_id,
        operational_status=operational_status,
        housekeeping_status=housekeeping_status,
        is_active=is_active,
    )
    rows, total = paginate(db, query, pagination)
    return Page[RoomRead](
        items=[RoomRead.from_model(room) for room in rows],
        total=total,
        page=pagination.page,
        page_size=pagination.page_size,
    )


@router.get(
    "/available",
    response_model=list[RoomRead],
    summary="Rooms free for a date range",
    description=(
        "Availability is derived from booking overlap over `[check_in, check_out)`, "
        "never from a static flag on the room. Rooms out of service are excluded."
    ),
)
def rooms_available(
    db: DbSession,
    check_in: Annotated[date, Query(description="First night, inclusive.")],
    check_out: Annotated[date, Query(description="Departure day, exclusive.")],
    room_type_id: int | None = None,
) -> list[RoomRead]:
    rooms = availability.available_rooms(db, check_in, check_out, room_type_id)
    return [RoomRead.from_model(room) for room in rooms]


@router.get("/types", response_model=list[RoomTypeRead], summary="List room types")
def list_room_types(db: DbSession) -> list[RoomTypeRead]:
    from sqlalchemy import select

    from app.models.room import RoomType

    types = db.scalars(select(RoomType).order_by(RoomType.id)).all()
    return [RoomTypeRead.model_validate(room_type) for room_type in types]


@router.get("/{room_id}", response_model=RoomRead, summary="Room detail")
def get_room(db: DbSession, room_id: int) -> RoomRead:
    return RoomRead.from_model(room_service.get_room(db, room_id))


@router.post("", response_model=RoomRead, status_code=status.HTTP_201_CREATED, summary="Create a room")
def create_room(db: DbSession, payload: RoomCreate) -> RoomRead:
    room = room_service.create_room(db, **payload.model_dump())
    db.commit()
    db.refresh(room)
    return RoomRead.from_model(room)


@router.patch("/{room_id}", response_model=RoomRead, summary="Update a room")
def update_room(db: DbSession, room_id: int, payload: RoomUpdate) -> RoomRead:
    room = room_service.get_room(db, room_id)
    # `exclude_unset` is what makes this a true partial update: a field the
    # client did not send is left alone rather than reset to its default.
    room = room_service.update_room(db, room, **payload.model_dump(exclude_unset=True))
    db.commit()
    db.refresh(room)
    return RoomRead.from_model(room)


@router.post(
    "/{room_id}/housekeeping",
    response_model=RoomRead,
    summary="Set a room's housekeeping state",
)
def set_housekeeping(db: DbSession, room_id: int, payload: HousekeepingUpdate) -> RoomRead:
    room = room_service.get_room(db, room_id)
    room = room_service.set_housekeeping(db, room, payload.housekeeping_status)
    db.commit()
    db.refresh(room)
    return RoomRead.from_model(room)
