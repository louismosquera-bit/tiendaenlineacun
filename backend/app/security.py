"""Dependencia de autenticación administrativa mediante cabecera X-Admin-Key."""

import secrets

from fastapi import Depends, Header

from app.config import Settings, get_settings
from app.exceptions import AuthError


def require_admin(
    x_admin_key: str | None = Header(default=None, alias="X-Admin-Key"),
    settings: Settings = Depends(get_settings),
) -> bool:
    """Valida X-Admin-Key en tiempo constante: 401 si falta/vacía, 403 si no coincide."""
    if x_admin_key is None or not x_admin_key.strip():
        raise AuthError(
            status_code=401,
            code="UNAUTHORIZED",
            message="Se requiere la cabecera X-Admin-Key para acceder a este recurso.",
        )

    expected_key = settings.admin_api_key or ""
    if not expected_key or not secrets.compare_digest(
        x_admin_key.encode("utf-8"),
        expected_key.encode("utf-8"),
    ):
        raise AuthError(
            status_code=403,
            code="FORBIDDEN",
            message="La clave administrativa X-Admin-Key es inválida.",
        )

    return True
