"""Configuración de la aplicación mediante variables de entorno."""

from functools import lru_cache
from typing import Literal

from pydantic_settings import BaseSettings, SettingsConfigDict

DEFAULT_DEV_ADMIN_KEY = "cun-avicola-admin-2026"
DEFAULT_SQLITE_URL = "sqlite:///./avicola_dev.db"
DEFAULT_CORS_ORIGINS = "http://localhost:5173,http://127.0.0.1:5173"


class Settings(BaseSettings):
    """Configuración tipada para desarrollo, pruebas y producción (Cloud Run)."""

    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
        case_sensitive=False,
    )

    environment: Literal["development", "test", "production"] = "development"
    admin_api_key: str | None = None
    database_url: str = DEFAULT_SQLITE_URL
    cors_origins: str = DEFAULT_CORS_ORIGINS
    port: int = 8000

    def model_post_init(self, __context: object) -> None:
        # Fail-closed en producción: impide exponer endpoints admin sin clave configurada.
        if self.environment == "production":
            if self.admin_api_key is None or not self.admin_api_key.strip():
                raise RuntimeError(
                    "ADMIN_API_KEY es obligatorio cuando ENVIRONMENT='production'."
                )
        elif self.admin_api_key is None or not self.admin_api_key.strip():
            self.admin_api_key = DEFAULT_DEV_ADMIN_KEY

        # Normalizar URI PostgreSQL si viene sin el driver psycopg explícito
        if self.database_url.startswith("postgres://"):
            self.database_url = self.database_url.replace(
                "postgres://", "postgresql+psycopg://", 1
            )
        elif self.database_url.startswith("postgresql://"):
            self.database_url = self.database_url.replace(
                "postgresql://", "postgresql+psycopg://", 1
            )

    @property
    def cors_origins_list(self) -> list[str]:
        """Retorna la lista limpia de orígenes CORS permitidos."""
        return [
            origin.strip().rstrip("/")
            for origin in self.cors_origins.split(",")
            if origin.strip()
        ]


def validate_runtime_security(settings: Settings) -> None:
    """Validación explícita de arranque para garantizar fail-closed en producción."""
    if settings.environment == "production" and (
        not settings.admin_api_key or not settings.admin_api_key.strip()
    ):
        raise RuntimeError(
            "ADMIN_API_KEY es obligatorio cuando ENVIRONMENT='production'."
        )


@lru_cache
def get_settings() -> Settings:
    """Retorna la instancia cacheada de configuración."""
    settings = Settings()
    validate_runtime_security(settings)
    return settings
