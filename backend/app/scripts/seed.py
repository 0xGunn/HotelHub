"""Seed the database with a believable demo hotel.

    python -m app.scripts.seed            # seed if empty
    python -m app.scripts.seed --reset    # wipe and reseed

Everything is generated **relative to today**, so the Today / This Week /
This Month filters always have content no matter when the demo is run, and the
generator is seeded so every run produces the same hotel.

The shape mirrors the Phase 1 front-end fixture: 32 rooms over four floors,
two of them out of service, stays laid down room by room with no overlaps, and
demand that ramps up towards today so the occupancy trend has a real slope.
"""

from __future__ import annotations

import argparse
import random
import unicodedata
from uuid import uuid4
from datetime import date, timedelta

from sqlalchemy import delete, func, select
from sqlalchemy.orm import Session

from app.core.database import SessionLocal, engine
from app.core.time import hotel_day_to_utc, hotel_today
from app.models import Guest, HousekeepingTask, Payment, Reservation, Room, RoomType
from app.models.enums import (
    HousekeepingStatus,
    OperationalStatus,
    PaymentMethod,
    PaymentStatus,
    ReservationStatus,
    TaskStatus,
)
from app.services.reservation_service import build_confirmation_code

SEED = 20261111

ROOM_TYPES = [
    # (name, base price per night in VND, capacity)
    ("Standard", 850_000, 2),
    ("Deluxe", 1_450_000, 2),
    ("Executive", 2_200_000, 3),
    ("Suite", 3_600_000, 4),
]

#: Lower floors are standard rooms; the top floor holds the suites.
FLOOR_PLAN = [
    ["Standard"] * 6 + ["Deluxe"] * 2,
    ["Standard"] * 2 + ["Deluxe"] * 6,
    ["Deluxe"] * 3 + ["Executive"] * 5,
    ["Executive"] * 4 + ["Suite"] * 4,
]

#: Rooms that are out of service, so the rentable inventory is not the full 32.
CLOSED_ROOMS = {"205", "408"}

FAMILY_NAMES = [
    "Nguyễn", "Trần", "Lê", "Phạm", "Hoàng", "Huỳnh", "Phan", "Vũ", "Đặng",
    "Bùi", "Đỗ", "Hồ", "Ngô", "Dương", "Lý",
]
MIDDLE_NAMES = ["Văn", "Thị", "Minh", "Quốc", "Hữu", "Thanh", "Ngọc", "Gia", "Khánh", "Thu"]
GIVEN_NAMES = [
    "An", "Bình", "Chi", "Dũng", "Giang", "Hà", "Hải", "Hạnh", "Hiếu", "Hoa",
    "Huy", "Khoa", "Lan", "Linh", "Long", "Mai", "Nam", "Nga", "Nhung", "Phúc",
    "Quân", "Quyên", "Sơn", "Tâm", "Thảo", "Trang", "Trung", "Tuấn", "Vy", "Yến",
]
NOTES = ["Khách công ty", "Yêu cầu phòng tầng cao", "Khách quen", "Đi cùng trẻ nhỏ"]

#: Roughly a fifth of bookings come from a guest who has stayed before. Drawing
#: every booking from a small pool would push the repeat-guest KPI to ~100 %,
#: which would look impressive and mean nothing.
REPEAT_BOOKING_SHARE = 0.22

#: The generated calendar: two and a half months back, three weeks forward.
DAYS_BACK = 75
DAYS_FORWARD = 24


def ascii_slug(name: str) -> str:
    """`Nguyễn Minh Hà` -> `nguyen.minh.ha`, for demo e-mail addresses."""
    decomposed = unicodedata.normalize("NFD", name.replace("đ", "d").replace("Đ", "D"))
    stripped = "".join(ch for ch in decomposed if unicodedata.category(ch) != "Mn")
    return ".".join(stripped.lower().split())


class Seeder:
    def __init__(self, db: Session, rng: random.Random) -> None:
        self.db = db
        self.rng = rng
        self.today = hotel_today()
        self.window_start = self.today - timedelta(days=DAYS_BACK)
        self.window_end = self.today + timedelta(days=DAYS_FORWARD)
        self.guests: list[Guest] = []
        self.used_names: set[str] = set()

    # -- room inventory ---------------------------------------------------

    def create_room_types(self) -> dict[str, RoomType]:
        types: dict[str, RoomType] = {}
        for name, price, capacity in ROOM_TYPES:
            room_type = RoomType(name=name, base_price_vnd=price, capacity=capacity)
            self.db.add(room_type)
            types[name] = room_type
        self.db.flush()
        return types

    def create_rooms(self, types: dict[str, RoomType]) -> list[Room]:
        rooms: list[Room] = []
        for floor_index, plan in enumerate(FLOOR_PLAN, start=1):
            for position, type_name in enumerate(plan, start=1):
                number = f"{floor_index}{position:02d}"
                closed = number in CLOSED_ROOMS
                room = Room(
                    room_number=number,
                    room_type_id=types[type_name].id,
                    floor=floor_index,
                    is_active=True,
                    operational_status=(
                        OperationalStatus.MAINTENANCE if closed else OperationalStatus.AVAILABLE
                    ),
                    housekeeping_status=(
                        HousekeepingStatus.MAINTENANCE if closed else HousekeepingStatus.CLEAN
                    ),
                )
                self.db.add(room)
                rooms.append(room)
        self.db.flush()
        return rooms

    # -- guests -----------------------------------------------------------

    def mint_guest(self) -> Guest:
        while True:
            name = (
                f"{self.rng.choice(FAMILY_NAMES)} "
                f"{self.rng.choice(MIDDLE_NAMES)} "
                f"{self.rng.choice(GIVEN_NAMES)}"
            )
            if name not in self.used_names:
                break
            if len(self.used_names) > len(FAMILY_NAMES) * len(MIDDLE_NAMES) * len(GIVEN_NAMES) / 2:
                name = f"{name} {len(self.used_names) + 1}"
                break
        self.used_names.add(name)

        slug = ascii_slug(name)
        guest = Guest(
            full_name=name,
            # Demo-only contact details, on the reserved `example.com` domain.
            email=f"{slug}@example.com" if self.rng.random() > 0.08 else None,
            phone=(
                f"09{self.rng.randint(10, 89)}{self.rng.randint(100, 999)}"
                f"{self.rng.randint(100, 999)}"
                if self.rng.random() > 0.05
                else None
            ),
            note=self.rng.choice(NOTES) if self.rng.random() > 0.88 else None,
            created_at=hotel_day_to_utc(
                self.window_start - timedelta(days=self.rng.randint(0, 120))
            ),
        )
        self.db.add(guest)
        self.guests.append(guest)
        return guest

    def pick_guest(self) -> Guest:
        if len(self.guests) > 12 and self.rng.random() < REPEAT_BOOKING_SHARE:
            return self.rng.choice(self.guests)
        return self.mint_guest()

    # -- reservations -----------------------------------------------------

    def status_for(self, check_in: date, check_out: date) -> str:
        if check_out <= self.today:
            # A small share of past stays never happened.
            return (
                ReservationStatus.CANCELLED
                if self.rng.random() < 0.06
                else ReservationStatus.CHECKED_OUT
            )
        if check_in <= self.today:
            return ReservationStatus.CHECKED_IN
        roll = self.rng.random()
        if roll < 0.18:
            return ReservationStatus.PENDING
        if roll < 0.26:
            return ReservationStatus.CANCELLED
        return ReservationStatus.CONFIRMED

    def create_reservations(self, rooms: list[Room], types: dict[str, RoomType]) -> list[Reservation]:
        """Walk each room's calendar laying down non-overlapping stays."""
        by_id = {room_type.id: room_type for room_type in types.values()}
        total_days = (self.window_end - self.window_start).days
        reservations: list[Reservation] = []

        for room in rooms:
            if room.operational_status == OperationalStatus.MAINTENANCE:
                continue

            cursor = self.window_start + timedelta(days=self.rng.randint(0, 3))
            while (self.window_end - cursor).days > 1:
                progress = (cursor - self.window_start).days / total_days
                # Demand ramps up: long gaps early, short gaps near today.
                gap_ceiling = 4 if progress < 0.4 else (2 if progress < 0.75 else 1)
                check_in = cursor + timedelta(days=self.rng.randint(0, gap_ceiling))
                if (self.window_end - check_in).days <= 1:
                    break

                max_nights = min(6, (self.window_end - check_in).days)
                nights = max(1, min(max_nights, self.rng.randint(1, 4)))
                check_out = check_in + timedelta(days=nights)

                guest = self.pick_guest()
                self.db.flush()  # the guest needs an id

                base_price = by_id[room.room_type_id].base_price_vnd
                premium = self.rng.choice([0, 0, 0, 50_000, 100_000, 150_000])
                rate = base_price + premium
                status = self.status_for(check_in, check_out)

                booked_on = max(
                    self.window_start, check_in - timedelta(days=self.rng.randint(1, 28))
                )
                created_at = hotel_day_to_utc(booked_on) + timedelta(
                    hours=self.rng.randint(0, 23), minutes=self.rng.randint(0, 59)
                )

                reservation = Reservation(
                    guest_id=guest.id,
                    room_id=room.id,
                    check_in=check_in,
                    check_out=check_out,
                    status=status,
                    nightly_rate_vnd=rate,
                    total_amount_vnd=rate * nights,
                    created_at=created_at,
                    updated_at=created_at,
                    # Unique placeholder: the real code needs the primary key,
                    # but the column is UNIQUE so blanks would collide on flush.
                    confirmation_code=f"TMP-{uuid4().hex}",
                )
                self.db.add(reservation)
                reservations.append(reservation)
                cursor = check_out

        self.db.flush()
        for reservation in reservations:
            reservation.confirmation_code = build_confirmation_code(reservation.id)
        self.db.flush()
        return reservations

    # -- payments and housekeeping ---------------------------------------

    def create_payments(self, reservations: list[Reservation]) -> int:
        count = 0
        for reservation in reservations:
            if reservation.status in (ReservationStatus.CANCELLED, ReservationStatus.PENDING):
                continue
            settled = reservation.status == ReservationStatus.CHECKED_OUT
            self.db.add(
                Payment(
                    reservation_id=reservation.id,
                    amount_vnd=reservation.total_amount_vnd,
                    method=self.rng.choice(list(PaymentMethod.ALL)),
                    status=PaymentStatus.PAID if settled else PaymentStatus.PENDING,
                    paid_at=hotel_day_to_utc(reservation.check_out) if settled else None,
                )
            )
            count += 1
        self.db.flush()
        return count

    def create_housekeeping(self, rooms: list[Room], reservations: list[Reservation]) -> int:
        """Derive turnover state from the live calendar."""
        departures_today = {
            r.room_id
            for r in reservations
            if r.check_out == self.today and r.status != ReservationStatus.CANCELLED
        }
        occupied_tonight = {
            r.room_id
            for r in reservations
            if r.check_in <= self.today < r.check_out
            and r.status in ReservationStatus.BLOCKING
        }

        tasks = 0
        for room in rooms:
            if room.operational_status == OperationalStatus.MAINTENANCE:
                self.db.add(
                    HousekeepingTask(
                        room_id=room.id,
                        status=TaskStatus.IN_PROGRESS,
                        assigned_to="Kỹ thuật",
                    )
                )
                tasks += 1
                continue

            if room.id in departures_today:
                roll = self.rng.random()
                state = (
                    HousekeepingStatus.DIRTY
                    if roll < 0.45
                    else (HousekeepingStatus.CLEANING if roll < 0.75 else HousekeepingStatus.CLEAN)
                )
            elif room.id not in occupied_tonight and self.rng.random() < 0.12:
                state = HousekeepingStatus.DIRTY
            else:
                state = HousekeepingStatus.CLEAN

            room.housekeeping_status = state
            if state == HousekeepingStatus.CLEAN:
                continue

            self.db.add(
                HousekeepingTask(
                    room_id=room.id,
                    status=(
                        TaskStatus.TODO
                        if state == HousekeepingStatus.DIRTY
                        else TaskStatus.IN_PROGRESS
                    ),
                    assigned_to=self.rng.choice(["Tổ A", "Tổ B", "Tổ C"]),
                )
            )
            tasks += 1

        self.db.flush()
        return tasks


def wipe(db: Session) -> None:
    """Delete every row, children first so foreign keys stay satisfied."""
    for model in (HousekeepingTask, Payment, Reservation, Guest, Room, RoomType):
        db.execute(delete(model))
    db.commit()


def is_empty(db: Session) -> bool:
    return db.execute(select(func.count()).select_from(Room)).scalar_one() == 0


def seed(reset: bool = False) -> dict[str, int]:
    with SessionLocal() as db:
        if reset:
            wipe(db)
        elif not is_empty(db):
            raise SystemExit(
                "Database already contains rooms. Re-run with --reset to wipe and reseed."
            )

        rng = random.Random(SEED)
        seeder = Seeder(db, rng)

        types = seeder.create_room_types()
        rooms = seeder.create_rooms(types)
        reservations = seeder.create_reservations(rooms, types)
        payments = seeder.create_payments(reservations)
        tasks = seeder.create_housekeeping(rooms, reservations)

        db.commit()

        counts = {
            "room_types": len(types),
            "rooms": len(rooms),
            "guests": len(seeder.guests),
            "reservations": len(reservations),
            "payments": payments,
            "housekeeping_tasks": tasks,
        }
        return counts


def main() -> None:
    parser = argparse.ArgumentParser(description="Seed the HotelHub demo database.")
    parser.add_argument(
        "--reset", action="store_true", help="Delete every existing row before seeding."
    )
    args = parser.parse_args()

    counts = seed(reset=args.reset)

    print(f"Seeded {engine.url.render_as_string(hide_password=True)}")
    for name, count in counts.items():
        print(f"  {name:20} {count:>6}")
    print(f"  {'hotel today':20} {hotel_today()}")


if __name__ == "__main__":
    main()
