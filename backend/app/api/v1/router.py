"""Aggregates every v1 router under a single prefix."""

from fastapi import APIRouter, Depends
from app.core.auth import current_user
from app.api.v1 import auth

from app.api.v1 import (
    analytics,
    dashboard,
    guests,
    housekeeping,
    payments,
    reservations,
    rooms,
)

api_router = APIRouter()
api_router.include_router(auth.router)
protected_router = APIRouter(dependencies=[Depends(current_user)])
protected_router.include_router(dashboard.router)
protected_router.include_router(analytics.router)
protected_router.include_router(rooms.router)
protected_router.include_router(reservations.router)
protected_router.include_router(guests.router)
protected_router.include_router(payments.router)
protected_router.include_router(housekeeping.router)

api_router.include_router(protected_router)
