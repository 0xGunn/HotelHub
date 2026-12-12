"""Shared response envelopes."""

from __future__ import annotations

from typing import Generic, TypeVar

from pydantic import BaseModel, Field

T = TypeVar("T")


class Page(BaseModel, Generic[T]):
    """A page of results, with enough metadata to render a pager."""

    items: list[T]
    total: int = Field(description="Total rows matching the filters, ignoring pagination.")
    page: int = Field(ge=1)
    page_size: int = Field(ge=1)

    @property
    def pages(self) -> int:
        return max(1, -(-self.total // self.page_size))


class ErrorResponse(BaseModel):
    """The body returned for every handled error.

    `error_code` is stable and meant to be switched on by the client;
    `detail` is a human-readable sentence safe to show in the UI.
    """

    error_code: str = Field(examples=["conflict"])
    detail: str = Field(examples=["Room 101 is already booked from 2026-11-12 to 2026-11-16."])
    context: dict = Field(default_factory=dict)


class Message(BaseModel):
    message: str
