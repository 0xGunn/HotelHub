"""Engine, session factory and the declarative base.

Nothing here is vendor-specific: the same models and queries run on SQLite and
on MySQL. Only the connection arguments differ.
"""

from collections.abc import Generator

from sqlalchemy import create_engine, event
from sqlalchemy.engine import Engine
from sqlalchemy.orm import DeclarativeBase, Session, sessionmaker

from app.core.config import settings


class Base(DeclarativeBase):
    """Declarative base for every ORM model."""


def _engine_kwargs() -> dict:
    if settings.is_sqlite:
        return {
            # FastAPI serves requests from a thread pool, and SQLite objects
            # are otherwise pinned to the thread that created them.
            "connect_args": {"check_same_thread": False},
        }
    # MySQL: recycle connections before the server's `wait_timeout` drops them.
    return {"pool_pre_ping": True, "pool_recycle": 3600}


engine: Engine = create_engine(
    settings.database_url,
    echo=settings.sql_echo,
    **_engine_kwargs(),
)


@event.listens_for(Engine, "connect")
def _configure_sqlite(dbapi_connection, _connection_record) -> None:
    """SQLite ignores foreign keys unless they are switched on per connection."""
    if not settings.is_sqlite:
        return
    cursor = dbapi_connection.cursor()
    cursor.execute("PRAGMA foreign_keys=ON")
    cursor.close()


SessionLocal = sessionmaker(bind=engine, autoflush=False, autocommit=False, expire_on_commit=False)


def get_db() -> Generator[Session, None, None]:
    """FastAPI dependency: one session per request, always closed."""
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()
