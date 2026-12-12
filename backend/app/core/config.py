"""Application settings, read from the environment (or `backend/.env`)."""

from functools import lru_cache

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """Every value has a working default so the demo runs with no setup."""

    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        case_sensitive=False,
        extra="ignore",
    )

    app_name: str = "HotelHub API"
    api_v1_prefix: str = "/api/v1"

    # SQLite by default so the project runs with no database server.
    # Point this at MySQL to switch:
    #   mysql+pymysql://user:password@localhost:3306/hotelhub
    database_url: str = "sqlite:///./hotelhub.db"

    # Comma-separated list of origins allowed to call the API.
    cors_origins: str = "http://localhost:5173,http://localhost:4173"

    # The hotel's operating timezone. All day boundaries — KPI windows, the
    # "today" snapshot, check-in dates — are resolved in this zone, never UTC.
    hotel_timezone: str = "Asia/Ho_Chi_Minh"

    # Echo SQL to stdout; useful when explaining the ORM during a demo.
    sql_echo: bool = False
    session_cookie_secure: bool = False

    @property
    def cors_origin_list(self) -> list[str]:
        return [origin.strip() for origin in self.cors_origins.split(",") if origin.strip()]

    @property
    def is_sqlite(self) -> bool:
        return self.database_url.startswith("sqlite")


@lru_cache
def get_settings() -> Settings:
    """Cached so the `.env` file is read once per process."""
    return Settings()


settings = get_settings()
