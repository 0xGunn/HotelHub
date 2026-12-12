"""FastAPI application entry point.

Run it with:

    uvicorn app.main:app --reload --port 8000

Interactive docs are at http://localhost:8000/docs
"""

from __future__ import annotations

import logging

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from app.api.v1.router import api_router
from app.core.config import settings
from app.core.time import hotel_today
from app.schemas.common import ErrorResponse
from app.services.errors import DomainError

logger = logging.getLogger(__name__)

DESCRIPTION = """
REST API for **HotelHub**, a hotel reservation and performance dashboard.

### Conventions

* A stay is the half-open day range `[check_in, check_out)`. Two bookings that
  touch at a single day — one leaving, one arriving — do **not** clash.
* Only `confirmed` and `checked_in` hold a room. A `pending` booking is a
  request, so availability is re-checked when it is confirmed.
* Money is a whole number of VND. No amount is ever a float.
* Day boundaries are resolved in the hotel's timezone; stored timestamps are UTC.
* A double booking returns **409**; a rule violation returns **422**.
"""

app = FastAPI(
    title=settings.app_name,
    description=DESCRIPTION,
    version="0.2.0",
    openapi_tags=[
        {"name": "dashboard", "description": "KPI figures for the Overview screen."},
        {
            "name": "analytics",
            "description": (
                "Pandas/NumPy reporting over any date range, plus Matplotlib PNGs "
                "and a CSV export."
            ),
        },
        {"name": "rooms", "description": "Room inventory and date-range availability."},
        {"name": "reservations", "description": "Booking lifecycle and overlap rules."},
        {"name": "guests", "description": "Guest records and booking history."},
        {"name": "payments", "description": "Money actually received."},
        {"name": "housekeeping", "description": "Room turnover state."},
    ],
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origin_list,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.exception_handler(DomainError)
async def domain_error_handler(_request: Request, error: DomainError) -> JSONResponse:
    """Turn a business-rule failure into the status the contract promises.

    This is the single place HTTP status codes are attached, so services stay
    free of web concerns and every endpoint reports a clash the same way.
    """
    body = ErrorResponse(
        error_code=error.error_code,
        detail=error.detail,
        context={key: value for key, value in error.context.items()},
    )
    return JSONResponse(status_code=error.status_code, content=body.model_dump())


@app.get("/health", tags=["meta"], summary="Liveness and configuration check")
def health() -> dict:
    return {
        "status": "ok",
        "timezone": settings.hotel_timezone,
        "hotel_today": hotel_today().isoformat(),
        "database": "sqlite" if settings.is_sqlite else "mysql",
    }


app.include_router(api_router, prefix=settings.api_v1_prefix)
