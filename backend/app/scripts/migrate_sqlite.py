"""Copy the existing SQLite data into an empty, migrated MySQL database.
Run from backend: python -m app.scripts.migrate_sqlite
The source is read-only and target inserts run in one transaction.
"""
from sqlalchemy import create_engine, select, func, inspect
from app.core.database import Base, engine
import app.models  # register tables


def main():
    if engine.dialect.name != "mysql":
        raise SystemExit("Set DATABASE_URL to MySQL before copying.")
    source = create_engine("sqlite:///file:hotelhub.db?mode=ro&uri=true")
    with source.connect() as src, engine.begin() as dst:
        tables = [t for t in Base.metadata.sorted_tables if t.name in inspect(src).get_table_names()]
        if any(dst.scalar(select(func.count()).select_from(t)) for t in tables):
            raise SystemExit("Target is not empty; no data was changed.")
        for table in tables:
            rows = [dict(row) for row in src.execute(select(table)).mappings()]
            if rows:
                dst.execute(table.insert(), rows)
            count = dst.scalar(select(func.count()).select_from(table))
            if count != len(rows):
                raise RuntimeError(f"Count mismatch: {table.name}")
            print(f"{table.name}: {count} rows verified")
    source.dispose()


if __name__ == "__main__":
    main()
