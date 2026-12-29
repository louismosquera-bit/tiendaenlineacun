"""Endpoints CRUD para categorías de cortes avícolas."""

from fastapi import APIRouter, Depends, Query, status
from sqlalchemy import func, or_, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.database import get_db
from app.exceptions import BadRequestError, DomainError, NotFoundError
from app.models import Category, Product
from app.schemas import (
    CategoryCreate,
    CategoryListOut,
    CategoryOut,
    CategoryUpdate,
    DeleteOut,
    generate_slug,
)
from app.security import require_admin

router = APIRouter(prefix="/categories", tags=["Categories"])


def _resolve_category_slug(name: str, explicit_slug: str | None) -> str:
    if explicit_slug:
        return explicit_slug
    try:
        return generate_slug(name)
    except ValueError as exc:
        raise BadRequestError(
            code="VALIDATION_ERROR",
            message="Los datos enviados contienen errores de validación.",
            details=[{"field": "name", "issue": str(exc)}],
        ) from exc


def _ensure_unique_category(
    db: Session,
    name: str,
    slug: str,
    exclude_id: int | None = None,
) -> None:
    stmt = select(Category).where(or_(Category.name == name, Category.slug == slug))
    if exclude_id is not None:
        stmt = stmt.where(Category.id != exclude_id)
    existing = db.scalar(stmt)
    if existing is not None:
        raise DomainError(
            code="DUPLICATE_CATEGORY",
            message="Ya existe una categoría con ese nombre o slug.",
        )


@router.get("", response_model=CategoryListOut)
def list_categories(
    active_only: bool = Query(default=False),
    db: Session = Depends(get_db),
) -> CategoryListOut:
    """Lista todas las categorías o únicamente las activas."""
    stmt = select(Category)
    if active_only:
        stmt = stmt.where(Category.is_active.is_(True))
    stmt = stmt.order_by(Category.id.asc())
    items = list(db.scalars(stmt).all())
    return CategoryListOut(
        items=[CategoryOut.model_validate(item) for item in items],
        total=len(items),
    )


@router.get("/{category_id}", response_model=CategoryOut)
def get_category(category_id: int, db: Session = Depends(get_db)) -> CategoryOut:
    """Obtiene el detalle de una categoría por ID."""
    category = db.get(Category, category_id)
    if category is None:
        raise NotFoundError(f"La categoría con id {category_id} no existe.")
    return CategoryOut.model_validate(category)


@router.post(
    "",
    response_model=CategoryOut,
    status_code=status.HTTP_201_CREATED,
    dependencies=[Depends(require_admin)],
)
def create_category(
    payload: CategoryCreate,
    db: Session = Depends(get_db),
) -> CategoryOut:
    """Crea una nueva categoría (requiere X-Admin-Key)."""
    resolved_slug = _resolve_category_slug(payload.name, payload.slug)
    _ensure_unique_category(db, payload.name, resolved_slug)

    category = Category(
        name=payload.name,
        slug=resolved_slug,
        description=payload.description,
        is_active=payload.is_active,
    )
    db.add(category)
    try:
        db.commit()
    except IntegrityError as exc:
        db.rollback()
        raise DomainError(
            code="DUPLICATE_CATEGORY",
            message="Ya existe una categoría con ese nombre o slug.",
        ) from exc
    db.refresh(category)
    return CategoryOut.model_validate(category)


@router.put(
    "/{category_id}",
    response_model=CategoryOut,
    dependencies=[Depends(require_admin)],
)
def replace_category(
    category_id: int,
    payload: CategoryCreate,
    db: Session = Depends(get_db),
) -> CategoryOut:
    """Reemplaza completamente una categoría existente (requiere X-Admin-Key)."""
    category = db.get(Category, category_id)
    if category is None:
        raise NotFoundError(f"La categoría con id {category_id} no existe.")

    resolved_slug = _resolve_category_slug(payload.name, payload.slug)
    _ensure_unique_category(db, payload.name, resolved_slug, exclude_id=category_id)

    category.name = payload.name
    category.slug = resolved_slug
    category.description = payload.description
    category.is_active = payload.is_active

    try:
        db.commit()
    except IntegrityError as exc:
        db.rollback()
        raise DomainError(
            code="DUPLICATE_CATEGORY",
            message="Ya existe una categoría con ese nombre o slug.",
        ) from exc
    db.refresh(category)
    return CategoryOut.model_validate(category)


@router.patch(
    "/{category_id}",
    response_model=CategoryOut,
    dependencies=[Depends(require_admin)],
)
def update_category(
    category_id: int,
    payload: CategoryUpdate,
    db: Session = Depends(get_db),
) -> CategoryOut:
    """Actualiza parcialmente una categoría existente (requiere X-Admin-Key)."""
    category = db.get(Category, category_id)
    if category is None:
        raise NotFoundError(f"La categoría con id {category_id} no existe.")

    updates = payload.model_dump(exclude_unset=True)
    for field, value in updates.items():
        if value is None:
            raise DomainError(
                code="VALIDATION_ERROR",
                message="Los datos enviados contienen errores de validación.",
                details=[{"field": field, "issue": "El campo no puede ser nulo."}],
            )

    new_name = updates.get("name", category.name)
    new_slug = updates.get("slug", category.slug)
    _ensure_unique_category(db, new_name, new_slug, exclude_id=category_id)

    for field, value in updates.items():
        setattr(category, field, value)

    try:
        db.commit()
    except IntegrityError as exc:
        db.rollback()
        raise DomainError(
            code="DUPLICATE_CATEGORY",
            message="Ya existe una categoría con ese nombre o slug.",
        ) from exc
    db.refresh(category)
    return CategoryOut.model_validate(category)


@router.delete(
    "/{category_id}",
    response_model=DeleteOut,
    dependencies=[Depends(require_admin)],
)
def delete_category(
    category_id: int,
    db: Session = Depends(get_db),
) -> DeleteOut:
    """Elimina una categoría si no tiene productos asociados (requiere X-Admin-Key)."""
    category = db.get(Category, category_id)
    if category is None:
        raise NotFoundError(f"La categoría con id {category_id} no existe.")

    linked_products = (
        db.scalar(
            select(func.count(Product.id)).where(Product.category_id == category_id)
        )
        or 0
    )
    if linked_products > 0:
        raise DomainError(
            code="CATEGORY_IN_USE",
            message="No se puede eliminar la categoría porque tiene productos asociados.",
        )

    db.delete(category)
    try:
        db.commit()
    except IntegrityError as exc:
        db.rollback()
        raise DomainError(
            code="CATEGORY_IN_USE",
            message="No se puede eliminar la categoría porque tiene productos asociados.",
        ) from exc

    return DeleteOut(deleted=True, id=category_id)
