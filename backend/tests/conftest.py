"""Test fixtures.

Each test gets a brand new in-memory SQLite database, so suites never see one
another's rows and order never matters. `StaticPool` keeps every connection
pointed at the *same* in-memory database — without it each connection would get
its own empty one.
"""

from __future__ import annotations

from collections.abc import Generator
from datetime import date, timedelta

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import Session, sessionmaker
from sqlalchemy.pool import StaticPool

import app.models  # noqa: F401  (registers every table on Base.metadata)
from app.core.database import Base, get_db
from app.core.time import hotel_today
from app.main import app
from app.core.auth import current_user
from types import SimpleNamespace
from app.models.enums import HousekeepingStatus, OperationalStatus
from app.models.guest import Guest
from app.models.room import Room, RoomType


@pytest.fixture
def db() -> Generator[Session, None, None]:
    engine = create_engine(
        "sqlite://",
        connect_args={"check_same_thread": False},
        poolclass=StaticPool,
    )
    Base.metadata.create_all(engine)
    TestingSession = sessionmaker(bind=engine, autoflush=False, expire_on_commit=False)

    session = TestingSession()
    try:
        yield session
    finally:
        session.close()
        Base.metadata.drop_all(engine)
        engine.dispose()


@pytest.fixture
def client(db: Session) -> Generator[TestClient, None, None]:
    """A TestClient wired to the same session the test holds.

    The override yields the *existing* session rather than opening a new one,
    so a row the test created is visible to the request and vice versa.
    """

    def override_get_db() -> Generator[Session, None, None]:
        yield db

    app.dependency_overrides[get_db] = override_get_db
    app.dependency_overrides[current_user] = lambda: SimpleNamespace(id=1, name="Test Operator", email="test@hotelhub.local")
    with TestClient(app) as test_client:
        yield test_client
    app.dependency_overrides.clear()


@pytest.fixture
def room_types(db: Session) -> dict[str, RoomType]:
    types = {
        "Standard": RoomType(name="Standard", base_price_vnd=850_000, capacity=2),
        "Deluxe": RoomType(name="Deluxe", base_price_vnd=1_450_000, capacity=2),
        "Suite": RoomType(name="Suite", base_price_vnd=3_600_000, capacity=4),
    }
    db.add_all(types.values())
    db.commit()
    return types


@pytest.fixture
def rooms(db: Session, room_types: dict[str, RoomType]) -> list[Room]:
    """Three sellable rooms and one closed for maintenance."""
    created = [
        Room(room_number="101", room_type_id=room_types["Standard"].id, floor=1),
        Room(room_number="102", room_type_id=room_types["Standard"].id, floor=1),
        Room(room_number="201", room_type_id=room_types["Deluxe"].id, floor=2),
        Room(
            room_number="301",
            room_type_id=room_types["Suite"].id,
            floor=3,
            operational_status=OperationalStatus.MAINTENANCE,
            housekeeping_status=HousekeepingStatus.MAINTENANCE,
        ),
    ]
    db.add_all(created)
    db.commit()
    return created


@pytest.fixture
def room(rooms: list[Room]) -> Room:
    """The first sellable room."""
    return rooms[0]


@pytest.fixture
def closed_room(rooms: list[Room]) -> Room:
    return rooms[-1]


@pytest.fixture
def guest(db: Session) -> Guest:
    created = Guest(full_name="Nguyễn Văn An", email="an@example.com", phone="0901234567")
    db.add(created)
    db.commit()
    return created


@pytest.fixture
def other_guest(db: Session) -> Guest:
    created = Guest(full_name="Trần Thị Bình", email="binh@example.com", phone="0907654321")
    db.add(created)
    db.commit()
    return created


@pytest.fixture
def today() -> date:
    return hotel_today()


@pytest.fixture
def soon(today: date) -> date:
    """A future arrival date, safely clear of today."""
    return today + timedelta(days=10)
