"""`/housekeeping` — turnover queue."""

from __future__ import annotations

from typing import Annotated

from fastapi import APIRouter, Query
from sqlalchemy import func, select

from app.api.deps import DbSession
from app.models.enums import HousekeepingStatus
from app.models.room import Room
from app.schemas.room import HousekeepingStatusLiteral, HousekeepingUpdate, RoomRead
from app.services import room_service

router = APIRouter(prefix="/housekeeping", tags=["housekeeping"])


@router.get("/rooms", response_model=list[RoomRead], summary="Rooms by turnover state")
def list_rooms(
    db: DbSession,
    housekeeping_status: Annotated[
        HousekeepingStatusLiteral | None, Query(description="Filter by turnover state.")
    ] = None,
) -> list[RoomRead]:
    query = select(Room)
    if housekeeping_status:
        query = query.where(Room.housekeeping_status == housekeeping_status)
    rooms = db.scalars(query.order_by(Room.room_number)).unique()
    return [RoomRead.from_model(room) for room in rooms]


@router.get("/summary", response_model=dict[str, int], summary="Count of rooms per state")
def summary(db: DbSession) -> dict[str, int]:
    rows = db.execute(
        select(Room.housekeeping_status, func.count()).group_by(Room.housekeeping_status)
    ).all()
    counts = {state: 0 for state in HousekeepingStatus.ALL}
    for state, count in rows:
        counts[state] = int(count)
    return counts


@router.post("/rooms/{room_id}", response_model=RoomRead, summary="Update a room's turnover state")
def update_room(db: DbSession, room_id: int, payload: HousekeepingUpdate) -> RoomRead:
    room = room_service.get_room(db, room_id)
    room = room_service.set_housekeeping(db, room, payload.housekeeping_status)
    db.commit()
    db.refresh(room)
    return RoomRead.from_model(room)
