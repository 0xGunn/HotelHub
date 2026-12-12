"""Shared dependencies for the API layer."""

from __future__ import annotations

from dataclasses import dataclass
from typing import Annotated, TypeVar

from fastapi import Depends, Query
from sqlalchemy import Select, func, select
from sqlalchemy.orm import Session

from app.core.database import get_db

DbSession = Annotated[Session, Depends(get_db)]

T = TypeVar("T")


@dataclass(frozen=True)
class Pagination:
    page: int
    page_size: int

    @property
    def offset(self) -> int:
        return (self.page - 1) * self.page_size


def pagination_params(
    page: Annotated[int, Query(ge=1, description="1-based page number.")] = 1,
    page_size: Annotated[int, Query(ge=1, le=200, description="Rows per page.")] = 20,
) -> Pagination:
    return Pagination(page=page, page_size=page_size)


PaginationDep = Annotated[Pagination, Depends(pagination_params)]


def count_rows(db: Session, query: Select) -> int:
    """Total rows a query would return, ignoring ordering and pagination.

    Counting over a subquery is a little less efficient than rewriting the
    column list, but it is correct for every query shape — joins, DISTINCT,
    GROUP BY — and portable across SQLite and MySQL.
    """
    subquery = query.order_by(None).subquery()
    return int(db.execute(select(func.count()).select_from(subquery)).scalar_one())


def paginate(db: Session, query: Select, pagination: Pagination) -> tuple[list, int]:
    """Return `(rows, total)` for one page of `query`."""
    total = count_rows(db, query)
    rows = list(
        db.scalars(query.offset(pagination.offset).limit(pagination.page_size)).unique()
    )
    return rows, total
