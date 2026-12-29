"""Conexión SQLAlchemy 2.0 compatible con PostgreSQL (Supabase) y SQLite local."""

from collections.abc import Generator
from typing import Any

from sqlalchemy import Engine, create_engine, event
from sqlalchemy.orm import DeclarativeBase, Session, sessionmaker
from sqlalchemy.pool import StaticPool

from app.config import get_settings


class Base(DeclarativeBase):
    """Clase base declarativa para los modelos ORM."""


def create_db_engine(database_url: str) -> Engine:
    """Crea el motor SQLAlchemy aplicando PRAGMA FK en SQLite o pre-ping en PostgreSQL."""
    if database_url.startswith("sqlite"):
        kwargs: dict[str, Any] = {
            "connect_args": {"check_same_thread": False},
        }
        if database_url in {"sqlite://", "sqlite:///:memory:"}:
            kwargs["poolclass"] = StaticPool

        db_engine = create_engine(database_url, **kwargs)

        @event.listens_for(db_engine, "connect")
        def _set_sqlite_pragma(dbapi_connection: Any, _connection_record: Any) -> None:
            cursor = dbapi_connection.cursor()
            cursor.execute("PRAGMA foreign_keys=ON")
            cursor.close()

        return db_engine

    return create_engine(database_url, pool_pre_ping=True)


_settings = get_settings()
engine: Engine = create_db_engine(_settings.database_url)
SessionLocal = sessionmaker(
    autocommit=False,
    autoflush=False,
    bind=engine,
    expire_on_commit=False,
)


def init_db(bind_engine: Engine | None = None) -> None:
    """Crea las tablas si no existen (usado en desarrollo local y pruebas)."""
    # Importar modelos antes de create_all para registrar metadatos completos.
    import app.models  # noqa: F401

    Base.metadata.create_all(bind=bind_engine or engine)


def get_db() -> Generator[Session, None, None]:
    """Provee una sesión transaccional por petición HTTP."""
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()
