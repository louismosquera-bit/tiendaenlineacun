"""Punto de entrada de la API FastAPI de Avícola Los Andes."""

from collections.abc import AsyncIterator
from contextlib import asynccontextmanager

from fastapi import Depends, FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from sqlalchemy import text
from sqlalchemy.orm import Session

from app.config import Settings, get_settings, validate_runtime_security
from app.database import SessionLocal, get_db, init_db
from app.exceptions import register_exception_handlers
from app.models import utc_now
from app.routers import admin, categories, orders, products
from app.schemas import ErrorEnvelope, HealthOut, serialize_utc_datetime
from app.seed_data import seed_db

SERVICE_NAME = "avicola-los-andes-api"


def create_app(custom_settings: Settings | None = None) -> FastAPI:
    """Fábrica de aplicación FastAPI con configuración, CORS, lifespan y routers."""
    active_settings = custom_settings or get_settings()
    validate_runtime_security(active_settings)

    @asynccontextmanager
    async def lifespan(_app: FastAPI) -> AsyncIterator[None]:
        validate_runtime_security(active_settings)
        if active_settings.environment != "test":
            init_db()
            with SessionLocal() as db:
                seed_db(db)
        yield

    fastapi_app = FastAPI(
        title="Avícola Los Andes API",
        version="1.0.0",
        description=(
            "API RESTful para catálogo de cortes de pollo, pedidos directos sin carrito "
            "y gestión administrativa de inventario (FastAPI + PostgreSQL/Supabase)."
        ),
        lifespan=lifespan,
        responses={
            400: {"model": ErrorEnvelope, "description": "Error de validación o dominio"},
            401: {"model": ErrorEnvelope, "description": "Falta cabecera X-Admin-Key"},
            403: {"model": ErrorEnvelope, "description": "Clave X-Admin-Key inválida"},
            404: {"model": ErrorEnvelope, "description": "Recurso no encontrado"},
            500: {"model": ErrorEnvelope, "description": "Error interno del servidor"},
        },
    )

    fastapi_app.add_middleware(
        CORSMiddleware,
        allow_origins=active_settings.cors_origins_list,
        allow_credentials=False,
        allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
        allow_headers=["Content-Type", "X-Admin-Key"],
    )

    register_exception_handlers(fastapi_app)

    if custom_settings is not None:
        fastapi_app.dependency_overrides[get_settings] = lambda: active_settings

    @fastapi_app.get(
        "/health",
        response_model=HealthOut,
        tags=["Health"],
        responses={
            503: {"model": HealthOut, "description": "Base de datos desconectada"}
        },
    )
    def health_check(db: Session = Depends(get_db)) -> JSONResponse:
        timestamp = serialize_utc_datetime(utc_now())
        try:
            db.execute(text("SELECT 1"))
            return JSONResponse(
                status_code=200,
                content={
                    "status": "ok",
                    "service": SERVICE_NAME,
                    "database": "connected",
                    "timestamp": timestamp,
                },
            )
        except Exception:
            return JSONResponse(
                status_code=503,
                content={
                    "status": "error",
                    "service": SERVICE_NAME,
                    "database": "disconnected",
                    "timestamp": timestamp,
                },
            )

    fastapi_app.include_router(admin.router, prefix="/api/v1")
    fastapi_app.include_router(categories.router, prefix="/api/v1")
    fastapi_app.include_router(products.router, prefix="/api/v1")
    fastapi_app.include_router(orders.router, prefix="/api/v1")

    return fastapi_app


app = create_app()
