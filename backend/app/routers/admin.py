"""Router de verificación administrativa."""

from fastapi import APIRouter, Depends

from app.schemas import AdminVerifyOut
from app.security import require_admin

router = APIRouter(prefix="/admin", tags=["Admin"])


@router.get("/verify", response_model=AdminVerifyOut)
def verify_admin_key(_: bool = Depends(require_admin)) -> AdminVerifyOut:
    """Confirma que la cabecera X-Admin-Key enviada es válida."""
    return AdminVerifyOut(authenticated=True)
