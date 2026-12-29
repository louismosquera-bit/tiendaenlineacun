"""Excepciones de dominio y manejadores HTTP con formato ErrorEnvelope unificado."""

from typing import Any

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from starlette.exceptions import HTTPException as StarletteHTTPException


def build_error_payload(
    code: str,
    message: str,
    details: list[dict[str, str]] | None = None,
) -> dict[str, Any]:
    """Construye el sobre estándar de error exigido por el contrato RESTful."""
    return {
        "error": {
            "code": code,
            "message": message,
            "details": details or [],
        }
    }


class AppError(Exception):
    """Excepción base estructurada de la aplicación."""

    def __init__(
        self,
        status_code: int,
        code: str,
        message: str,
        details: list[dict[str, str]] | None = None,
    ) -> None:
        super().__init__(message)
        self.status_code = status_code
        self.code = code
        self.message = message
        self.details = details or []


class DomainError(AppError):
    """Error de regla de negocio o solicitud inválida (HTTP 400)."""

    def __init__(
        self,
        code: str,
        message: str,
        details: list[dict[str, str]] | None = None,
    ) -> None:
        super().__init__(status_code=400, code=code, message=message, details=details)


class BadRequestError(DomainError):
    """Alias semántico para errores HTTP 400."""


class NotFoundError(AppError):
    """Recurso no encontrado (HTTP 404)."""

    def __init__(
        self,
        message: str = "El recurso solicitado no fue encontrado.",
        code: str = "NOT_FOUND",
        details: list[dict[str, str]] | None = None,
    ) -> None:
        super().__init__(status_code=404, code=code, message=message, details=details)


class AuthError(AppError):
    """Error de autenticación o autorización administrativa (HTTP 401/403)."""

    def __init__(
        self,
        status_code: int,
        code: str,
        message: str,
        details: list[dict[str, str]] | None = None,
    ) -> None:
        super().__init__(
            status_code=status_code, code=code, message=message, details=details
        )


def _format_validation_field(loc: tuple[Any, ...] | list[Any]) -> str:
    filtered = [str(part) for part in loc if part not in {"body", "query", "path", "header"}]
    return ".".join(filtered) if filtered else "body"


def register_exception_handlers(app: FastAPI) -> None:
    """Registra los manejadores globales de excepciones en la instancia FastAPI."""

    @app.exception_handler(AppError)
    async def handle_app_error(_request: Request, exc: AppError) -> JSONResponse:
        return JSONResponse(
            status_code=exc.status_code,
            content=build_error_payload(exc.code, exc.message, exc.details),
        )

    @app.exception_handler(RequestValidationError)
    async def handle_validation_error(
        _request: Request, exc: RequestValidationError
    ) -> JSONResponse:
        # Sobrescribe el 422 por defecto de FastAPI a 400 VALIDATION_ERROR según SPEC §4.
        details = [
            {
                "field": _format_validation_field(err.get("loc", ())),
                "issue": str(err.get("msg", "Valor inválido")),
            }
            for err in exc.errors()
        ]
        return JSONResponse(
            status_code=400,
            content=build_error_payload(
                code="VALIDATION_ERROR",
                message="Los datos enviados contienen errores de validación.",
                details=details,
            ),
        )

    @app.exception_handler(StarletteHTTPException)
    async def handle_http_exception(
        _request: Request, exc: StarletteHTTPException
    ) -> JSONResponse:
        code_map = {
            400: "BAD_REQUEST",
            401: "UNAUTHORIZED",
            403: "FORBIDDEN",
            404: "NOT_FOUND",
            405: "METHOD_NOT_ALLOWED",
        }
        code = code_map.get(exc.status_code, "HTTP_ERROR")
        message = exc.detail if isinstance(exc.detail, str) else "Error en la solicitud."
        return JSONResponse(
            status_code=exc.status_code,
            content=build_error_payload(code=code, message=message, details=[]),
        )

    @app.exception_handler(Exception)
    async def handle_unexpected_error(
        _request: Request, _exc: Exception
    ) -> JSONResponse:
        return JSONResponse(
            status_code=500,
            content=build_error_payload(
                code="INTERNAL_SERVER_ERROR",
                message="Ocurrió un error interno inesperado en el servidor.",
                details=[],
            ),
        )
