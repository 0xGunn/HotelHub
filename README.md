# HotelHub — Hotel Reservation & Performance Dashboard

A hotel booking and business-analytics web app, built for the Python coursework brief in
[`HotelHub_GUIDE.md`](HotelHub_GUIDE.md). The visual design follows the reference in
[`reference/hotelhub-dashboard-reference.png`](reference/hotelhub-dashboard-reference.png).

**Status: Phases 1, 2 and 4 are complete and runnable** — the React frontend, the FastAPI
backend, and the Pandas/NumPy/Matplotlib reporting. The two tiers do not talk to each other
yet; Phase 3 wires them together. See [Roadmap](#roadmap).

---

## MySQL setup (current local configuration)

Start Docker Desktop, then run `docker compose up -d --wait` from the project root.
In `backend`, use the `.venv` interpreter to install `requirements.txt`, copy
`.env.example` to `.env` if missing, and run `python -m alembic upgrade head`.
Start the API with `python -m uvicorn app.main:app --host 127.0.0.1 --port 8000`.
In a second terminal, run `npm.cmd run dev` from `frontend`.

Existing SQLite data on this machine has already been copied to MySQL; do not reseed.
For a fresh empty database only, run `python -m app.scripts.seed` after migrations.
To copy SQLite into an empty migrated MySQL database, run
`python -m app.scripts.migrate_sqlite`. This preserves IDs, verifies row counts,
and refuses to overwrite existing data. The SQLite file is retained as a backup.
MySQL data persists in the Docker volume `mysql-data`.
Development connection settings are in `backend/.env.example`.

The interface includes a light/dark mode toggle that remembers the selection.

## Sign-in

Accounts and revocable eight-hour sessions are stored in MySQL. Passwords use
scrypt; the browser receives an HttpOnly, SameSite=Strict session cookie.
All management API endpoints require a session. Five failed attempts temporarily
lock an account for 15 minutes. There is no public sign-up.

After upgrading the schema, create an operator from the backend directory:

```powershell
.\.venv\Scripts\python.exe -m alembic upgrade head
.\.venv\Scripts\python.exe -m app.scripts.create_admin --email admin@hotelhub.local
```

The command prompts for a password of at least 12 characters and never replaces
an existing account. The initial account for this machine was created separately;
its password is not stored in source code. Enable SESSION_COOKIE_SECURE when
deploying behind HTTPS. The logo is an SVG recreation based on the supplied reference.

## Quick start (SQLite alternative)

Two terminals. The backend needs no database server; SQLite is the default.

**Backend — http://localhost:8000, docs at `/docs`**

```bash
cd backend
python -m venv .venv
# Windows PowerShell:  .venv\Scripts\Activate.ps1
# Linux/macOS:         source .venv/bin/activate
pip install -r requirements.txt
cp .env.example .env            # optional; every value has a working default
alembic upgrade head            # create the schema
python -m app.scripts.seed      # 32 rooms, ~600 guests, ~780 bookings
uvicorn app.main:app --reload --port 8000
```

**Frontend — http://localhost:5173**

```bash
cd frontend
npm install
cp .env.example .env
npm run dev
```

| Where | Command | What it does |
|---|---|---|
| backend | `pytest` | 139 tests: booking rules, status machine, KPI formulas, analytics, HTTP contract |
| backend | `python -m app.scripts.seed --reset` | Wipe and reseed |
| backend | `alembic revision --autogenerate -m "..."` | New migration from model changes |
| frontend | `npm test` | 40 tests: booking rules and KPI formulas |
| frontend | `npm run build` | Typecheck, then build to `dist/` |
| frontend | `npm run smoke` | End-to-end browser test of the reservation flow |
| frontend | `npm run screenshots <dir>` | Capture every page at 1440 / 1280 / 1024 / 390 px |

`npm run smoke` and `npm run screenshots` drive a real Chromium through Playwright, so a
server has to be running: `npm run preview`, or `npm run dev` with
`HH_BASE=http://localhost:5173`.

---

## The API

31 endpoints under `/api/v1`, documented interactively at
**http://localhost:8000/docs**. The ones that carry the rules:

| Method | Endpoint | Notes |
|---|---|---|
| `GET` | `/rooms/available?check_in=&check_out=` | Derived from booking overlap, never a static flag |
| `POST` | `/reservations` | Creates `pending`; **409** if the room is already held |
| `POST` | `/reservations/{id}/confirm` | Re-checks availability; **409** if taken meanwhile |
| `POST` | `/reservations/{id}/check-in` | Only from `confirmed`, only on or after the arrival day |
| `POST` | `/reservations/{id}/check-out` | Marks the room dirty, raises a task, settles the folio |
| `POST` | `/reservations/{id}/cancel` | From `pending` or `confirmed`; releases the dates |
| `GET` | `/dashboard/summary?range=today\|week\|month` | The four KPI cards, each with its previous period |
| `GET` | `/dashboard/occupancy`, `/revenue-by-room-type`, `/performance` | Chart and table data |
| `GET` | `/payments`, `/payments/totals` | Money received, kept apart from booked value |
| `GET` | `/analytics/summary?from=&to=` | Full report: trend, room-type split, weekday profile, spread |
| `GET` | `/analytics/occupancy-chart.png` | Matplotlib PNG, rendered server-side |
| `GET` | `/analytics/revenue-chart.png` | Matplotlib PNG, rendered server-side |
| `GET` | `/analytics/export.csv` | The dataset behind the charts, UTF-8 with a BOM for Excel |

Errors come back in one shape, so a client can switch on `error_code`:

```json
{
  "error_code": "conflict",
  "detail": "Room 101 is already booked from 2026-12-21 to 2026-12-23 (HH-10778).",
  "context": { "room_number": "101", "conflicting_codes": ["HH-10778"] }
}
```

**409** means contention (a double booking). **422** means a rule refused the request —
bad dates, a closed room, an illegal status change. **404** means the record is unknown.

---

## What the frontend does today

Every screen is interactive, currently against a generated in-browser dataset of the same
shape the API returns. Phase 3 swaps the data source; the components do not change.

| Route | What it does |
|---|---|
| `/dashboard` | KPI cards, occupancy trend, revenue by room type, performance review, guest insights, upcoming arrivals |
| `/rooms` | Inventory with search and type / status / housekeeping filters; create and edit |
| `/reservations` | Booking table with filters; create, confirm, check in, check out, cancel |
| `/guests` | Guest CRUD, search by name / phone / e-mail, booking history |
| `/analytics` | Occupancy, ADR and RevPAR over any date range, per-type breakdown, CSV export |
| `/revenue` | Payments received, by settlement date and method |
| `/housekeeping` | Clean / dirty / cleaning / maintenance queue with turnover actions |
| `/settings/profile`, `/settings/general` | Demo operator profile and the app's conventions |

Global search (press `/`) spans guests, bookings and rooms. The notification bell summarises
real state: pending confirmations, today's arrivals, rooms awaiting cleaning, rooms still
sellable tonight. Nothing in the navigation is decorative except `/settings/integration`,
which is marked **Soon** and says plainly on the page that it is out of scope.

---

## How the numbers are defined

GUIDE.md §8, implemented once per tier and tested on both:
[`backend/app/services/kpi_service.py`](backend/app/services/kpi_service.py) (Pandas/NumPy)
and [`frontend/src/mocks/metrics.ts`](frontend/src/mocks/metrics.ts). Every window is
half-open `[from, to)` over `Asia/Ho_Chi_Minh` local days.

| Metric | Definition |
|---|---|
| Occupancy rate | `sold_room_nights / rentable_room_nights × 100` |
| Rentable room nights | Listed, non-maintenance rooms × days in the window |
| Sold room nights | Nights of `confirmed`, `checked_in` and `checked_out` stays inside the window |
| Available rooms | Snapshot for one day: rentable rooms with no stay covering that day |
| Reservations created | Bookings whose `created_at` falls in the window |
| Check-ins | Bookings whose `check_in` day falls in the window (scheduled, not actual) |
| ADR | `room_revenue / sold_room_nights` |
| RevPAR | `room_revenue / rentable_room_nights` |
| Average stay | Mean nights over stays arriving in the window |
| Repeat guest rate | In-window guests with ≥ 2 non-cancelled bookings ÷ in-window guests |

**Room revenue is recognised per night stayed**: a booking contributes
`nightly_rate × nights_inside_the_window`, never its whole value on the check-in date. A
booking nobody has stayed in yet is not revenue. `/revenue` reports something different
again — payments actually settled — and the two are never added together.

Money is a whole number of VND everywhere; no float ever touches a total.

## Booking rules

Defined in [`backend/app/services/availability.py`](backend/app/services/availability.py)
and mirrored in [`frontend/src/lib/availability.ts`](frontend/src/lib/availability.ts).
The backend is the authority — the browser copy only saves a round trip.

- A stay is `[check_in, check_out)`. A booking checking out on the 14th and another
  checking in on the 14th **do not** clash.
- Only `confirmed` and `checked_in` hold a room. `pending` is a request, so availability is
  re-checked when it is confirmed — that is where a conflict surfaces as a 409.
- Status moves only along `pending → confirmed → checked_in → checked_out`; cancellation is
  allowed from `pending` and `confirmed`.
- Check-in opens on the arrival day, not before.
- Rooms under maintenance are not bookable and leave the rentable inventory entirely, so
  they also drop out of occupancy, ADR and RevPAR.
- Rooms are never deleted — there is no `DELETE /rooms/{id}`. A room is taken out of
  service instead, and closing one that still holds a future booking is refused.
- The availability check and the write happen in one transaction, behind a row lock on the
  room (`SELECT … FOR UPDATE` on MySQL). SQLite has no row locks and serialises writes at
  the database level: fine for a single-process demo, not a production concurrency story.

---

## Project layout

```text
HotelHub/
├── README.md
├── HotelHub_GUIDE.md           # the coursework brief
├── docker-compose.yml          # optional MySQL, for the upgrade path
├── reference/                  # design reference image
├── screenshots/                # captured UI, all four breakpoints
├── backend/
│   ├── requirements.txt
│   ├── alembic/versions/       # schema migrations
│   ├── app/
│   │   ├── main.py             # app, CORS, error handlers
│   │   ├── core/               # settings, engine/session, timezone helpers
│   │   ├── models/             # SQLAlchemy tables + status vocabularies
│   │   ├── schemas/            # Pydantic request/response contracts
│   │   ├── services/           # availability, reservations, rooms, guests, KPIs
│   │   ├── api/v1/             # one router per resource
│   │   └── scripts/seed.py     # the demo hotel
│   └── tests/                  # 103 pytest tests
└── frontend/
    ├── src/
    │   ├── components/{layout,dashboard,forms,ui}/
    │   ├── pages/              # one file per route
    │   ├── store/              # in-memory hotel (Phase 3 replaces this)
    │   ├── mocks/              # dataset generator + KPI formulas
    │   ├── lib/                # booking rules, currency, dates, search
    │   └── types/
    ├── tests/                  # node:test suites
    └── scripts/                # smoke test and screenshot capture
```

### Database

SQLite by default, so the project runs with no server. Point `DATABASE_URL` at MySQL to
switch — no query in the codebase is vendor-specific, and `docker-compose.yml` brings up a
suitable server. SQLite has no native `ENUM`, so statuses are short strings guarded by
`CHECK` constraints; migrations run in Alembic batch mode so the same migration applies to
both engines.

Timestamps (`created_at`, `paid_at`) are stored as **naive UTC**. SQLite has no
timezone-aware type and silently drops `tzinfo`, which would turn an aware value into
whatever wall clock it carried. Days (`check_in`, `check_out`) are hotel-local dates, and
`app/core/time.py` converts between the two.

---

## Design

Tokens come from §3.1 of the guide — brand `#545AF9`, surface `#F8F8FC`, 14px card radius,
Inter, an 8px spacing scale. The app fills the viewport edge to edge: a 248px sidebar that
collapses to an icon rail and becomes a drawer below `lg`, a pinned header, and a tinted
content area where only `main` scrolls. White cards on that tint keep their edges readable
at any window width.

Charts use Recharts with one hue per chart: a single measure does not need four colours.
The occupancy trend is a 2px line with an area wash and a crosshair tooltip; the revenue
chart is a single-hue bar set with the leading room type accented and direct value labels.

States are real, not decorative: skeletons on first load and refresh, empty states that
explain *why* something is empty, inline errors on form failures, toasts on success, and a
confirmation dialog before cancelling a booking. Icon-only buttons carry `aria-label`,
dialogs trap focus and close on Escape, the period filter is a proper tablist with
arrow-key support, and tables expose sort state through `aria-sort`.

Verified at 1440, 1280, 1024 and 390 px with no horizontal overflow — `npm run screenshots`
asserts this on every page.

---

## Roadmap

- [x] **Phase 1 — Frontend.** App shell, dashboard, all routes, interactive data, tests.
- [x] **Phase 2 — Backend.** FastAPI + SQLAlchemy + Alembic, SQLite by default, seed
      script, CRUD endpoints, server-side overlap checks returning 409, 103 pytest tests.
- [ ] **Phase 3 — Integration.** Replace the in-memory store with TanStack Query calls to
      `/api/v1`, keeping the components unchanged, and show the Matplotlib PNGs on
      `/analytics`.
- [x] **Phase 4 — Analytics.** `app/analytics/`: Pandas derivations (rolling average,
      weekday profile, percentile spread, pivoted export) and two Matplotlib PNGs rendered
      on the Agg backend, plus CSV export straight from the database. 36 tests.
- [ ] **Phase 5 — Polish.** Accessibility and responsive pass, demo script, screenshots.

---

## Implementation notes

Decisions worth knowing about, including where they depart from the brief:

- **Room photos** in *Upcoming Bookings* are tinted tiles with an icon rather than stock
  imagery, since the project ships no licensed photography. Guest avatars are initials.
- **"AI Insights"** on the dashboard is labelled **Rule-based**. The panel is arithmetic
  over the booking data, so calling it AI would be misleading.
- **The Available Rooms card** treats a *fall* in free rooms as good (green), because fewer
  unsold rooms means more of the hotel was sold. The reference image shows this in red.
- **Matplotlib runs on the Agg backend through the object API** (`Figure` +
  `FigureCanvasAgg`), not `pyplot`. Under a web server `pyplot`'s global figure registry is
  both a memory leak and a thread-safety hazard.
- **Pandas and NumPy are load-bearing, not decorative**: `kpi_service.py` explodes stays
  into room-nights and groups them, and `analytics/pandas_metrics.py` adds the rolling
  average, the weekday profile, the percentile spread and the pivoted export. `np.divide`
  with a mask is what keeps an empty period at 0 instead of NaN.
- **Frontend tests run on `node:test`, not Vitest.** Vitest 4 and 5 both fail to initialise
  in this environment — even a one-line test errors inside the runner before any test
  executes — so the suites use Node's built-in runner with a small resolver hook
  (`frontend/tests/alias-hooks.mjs`) that teaches Node the `@/` alias.
- **`resolve.dedupe`** in `frontend/vite.config.ts` is load-bearing: without it the bundler
  instantiates two copies of React and of React Router, and every hook call fails at runtime.
- **MySQL is untested.** The code avoids vendor-specific SQL and `docker-compose.yml` is
  provided, but the project has only been run against SQLite.
