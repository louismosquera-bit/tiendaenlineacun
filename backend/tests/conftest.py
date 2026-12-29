"""Fixtures de pytest con SQLite aislado, PRAGMA FK activo y TestClient."""

from collections.abc import Generator
from pathlib import Path

import pytest
from fastapi.testclient import TestClient
from sqlalchemy.orm import Session, sessionmaker

from app.config import Settings, get_settings
from app.database import create_db_engine, get_db, init_db
from app.main import create_app
from app.seed_data import seed_db

TEST_ADMIN_KEY = "test-admin-key-2026"


@pytest.fixture()
def test_settings(tmp_path: Path) -> Settings:
    db_file = tmp_path / "test_avicola.db"
    return Settings(
        _env_file=None,  # type: ignore[call-arg]
        environment="test",
        admin_api_key=TEST_ADMIN_KEY,
        database_url=f"sqlite:///{db_file.as_posix()}",
        cors_origins="http://localhost:5173,http://127.0.0.1:5173",
    )


@pytest.fixture()
def db_session_factory(
    test_settings: Settings,
) -> Generator[sessionmaker[Session], None, None]:
    engine = create_db_engine(test_settings.database_url)
    init_db(bind_engine=engine)
    session_factory = sessionmaker(
        autocommit=False,
        autoflush=False,
        bind=engine,
        expire_on_commit=False,
    )
    with session_factory() as db:
        seed_db(db)

    try:
        yield session_factory
    finally:
        engine.dispose()


@pytest.fixture()
def db_session(
    db_session_factory: sessionmaker[Session],
) -> Generator[Session, None, None]:
    with db_session_factory() as session:
        yield session


@pytest.fixture()
def client(
    test_settings: Settings,
    db_session_factory: sessionmaker[Session],
) -> Generator[TestClient, None, None]:
    app = create_app(custom_settings=test_settings)

    def _override_get_db() -> Generator[Session, None, None]:
        db = db_session_factory()
        try:
            yield db
        finally:
            db.close()

    app.dependency_overrides[get_db] = _override_get_db
    app.dependency_overrides[get_settings] = lambda: test_settings

    with TestClient(app) as test_client:
        yield test_client


@pytest.fixture()
def admin_headers() -> dict[str, str]:
    return {"X-Admin-Key": TEST_ADMIN_KEY}
