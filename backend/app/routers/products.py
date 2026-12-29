"""Endpoints CRUD para productos y cortes del catálogo avícola."""

from fastapi import APIRouter, Depends, Query, status
from sqlalchemy import func, or_, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session, joinedload

from app.database import get_db
from app.exceptions import BadRequestError, DomainError, NotFoundError
from app.models import Category, Order, Product
from app.schemas import (
    CutType,
    DeleteOut,
    ProductCreate,
    ProductListOut,
    ProductOut,
    ProductUpdate,
    generate_slug,
)
from app.security import require_admin

router = APIRouter(prefix="/products", tags=["Products"])


def _resolve_product_slug(name: str, explicit_slug: str | None) -> str:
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


def _ensure_category_exists(db: Session, category_id: int) -> Category:
    category = db.get(Category, category_id)
    if category is None:
        raise DomainError(
            code="INVALID_CATEGORY",
            message=f"La categoría con id {category_id} no existe.",
        )
    return category


def _ensure_unique_product_slug(
    db: Session,
    slug: str,
    exclude_id: int | None = None,
) -> None:
    stmt = select(Product).where(Product.slug == slug)
    if exclude_id is not None:
        stmt = stmt.where(Product.id != exclude_id)
    if db.scalar(stmt) is not None:
        raise DomainError(
            code="DUPLICATE_SLUG",
            message="Ya existe un producto con ese slug.",
        )


def _get_product_with_category(db: Session, product_id: int) -> Product:
    stmt = (
        select(Product)
        .options(joinedload(Product.category))
        .where(Product.id == product_id)
    )
    product = db.scalar(stmt)
    if product is None:
        raise NotFoundError(f"El producto con id {product_id} no existe.")
    return product


@router.get("", response_model=ProductListOut)
def list_products(
    search: str = Query(default=""),
    category_id: int | None = Query(default=None, gt=0),
    available_only: bool = Query(default=False),
    include_inactive: bool = Query(default=False),
    cut_type: CutType | None = Query(default=None),
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=20, ge=1, le=100),
    db: Session = Depends(get_db),
) -> ProductListOut:
    """Lista productos con filtros de búsqueda, categoría, disponibilidad y paginación."""
    filters = []

    if not include_inactive:
        filters.append(Product.is_available.is_(True))
        filters.append(Category.is_active.is_(True))

    if available_only:
        filters.append(Product.stock_units > 0)

    if category_id is not None:
        filters.append(Product.category_id == category_id)

    if cut_type is not None:
        filters.append(Product.cut_type == cut_type)

    cleaned_search = search.strip()
    if cleaned_search:
        pattern = f"%{cleaned_search}%"
        filters.append(
            or_(
                Product.name.ilike(pattern),
                Product.description.ilike(pattern),
                Product.unit_label.ilike(pattern),
            )
        )

    count_stmt = (
        select(func.count(Product.id))
        .select_from(Product)
        .join(Category, Product.category_id == Category.id)
        .where(*filters)
    )
    total = db.scalar(count_stmt) or 0

    offset = (page - 1) * page_size
    items_stmt = (
        select(Product)
        .join(Category, Product.category_id == Category.id)
        .options(joinedload(Product.category))
        .where(*filters)
        .order_by(Product.id.asc())
        .offset(offset)
        .limit(page_size)
    )
    items = list(db.scalars(items_stmt).all())

    return ProductListOut(
        items=[ProductOut.model_validate(item) for item in items],
        total=total,
        page=page,
        page_size=page_size,
    )


@router.get("/{product_id}", response_model=ProductOut)
def get_product(product_id: int, db: Session = Depends(get_db)) -> ProductOut:
    """Obtiene el detalle completo de un producto por ID."""
    product = _get_product_with_category(db, product_id)
    return ProductOut.model_validate(product)


@router.post(
    "",
    response_model=ProductOut,
    status_code=status.HTTP_201_CREATED,
    dependencies=[Depends(require_admin)],
)
def create_product(
    payload: ProductCreate,
    db: Session = Depends(get_db),
) -> ProductOut:
    """Crea un producto en catálogo (requiere X-Admin-Key)."""
    _ensure_category_exists(db, payload.category_id)
    resolved_slug = _resolve_product_slug(payload.name, payload.slug)
    _ensure_unique_product_slug(db, resolved_slug)

    product = Product(
        category_id=payload.category_id,
        name=payload.name,
        slug=resolved_slug,
        description=payload.description,
        cut_type=payload.cut_type,
        unit_label=payload.unit_label,
        weight_grams=payload.weight_grams,
        price_cop=payload.price_cop,
        stock_units=payload.stock_units,
        is_available=payload.is_available,
        image_url=payload.image_url,
    )
    db.add(product)
    try:
        db.commit()
    except IntegrityError as exc:
        db.rollback()
        raise DomainError(
            code="DUPLICATE_SLUG",
            message="No fue posible crear el producto por conflicto de slug o integridad.",
        ) from exc

    created = _get_product_with_category(db, product.id)
    return ProductOut.model_validate(created)


@router.put(
    "/{product_id}",
    response_model=ProductOut,
    dependencies=[Depends(require_admin)],
)
def replace_product(
    product_id: int,
    payload: ProductCreate,
    db: Session = Depends(get_db),
) -> ProductOut:
    """Reemplaza completamente un producto existente (requiere X-Admin-Key)."""
    product = db.get(Product, product_id)
    if product is None:
        raise NotFoundError(f"El producto con id {product_id} no existe.")

    _ensure_category_exists(db, payload.category_id)
    resolved_slug = _resolve_product_slug(payload.name, payload.slug)
    _ensure_unique_product_slug(db, resolved_slug, exclude_id=product_id)

    product.category_id = payload.category_id
    product.name = payload.name
    product.slug = resolved_slug
    product.description = payload.description
    product.cut_type = payload.cut_type
    product.unit_label = payload.unit_label
    product.weight_grams = payload.weight_grams
    product.price_cop = payload.price_cop
    product.stock_units = payload.stock_units
    product.is_available = payload.is_available
    product.image_url = payload.image_url

    try:
        db.commit()
    except IntegrityError as exc:
        db.rollback()
        raise DomainError(
            code="DUPLICATE_SLUG",
            message="No fue posible actualizar el producto por conflicto de slug.",
        ) from exc

    updated = _get_product_with_category(db, product_id)
    return ProductOut.model_validate(updated)


@router.patch(
    "/{product_id}",
    response_model=ProductOut,
    dependencies=[Depends(require_admin)],
)
def update_product(
    product_id: int,
    payload: ProductUpdate,
    db: Session = Depends(get_db),
) -> ProductOut:
    """Actualiza parcialmente un producto existente (requiere X-Admin-Key)."""
    product = db.get(Product, product_id)
    if product is None:
        raise NotFoundError(f"El producto con id {product_id} no existe.")

    updates = payload.model_dump(exclude_unset=True)
    for field, value in updates.items():
        if value is None:
            raise DomainError(
                code="VALIDATION_ERROR",
                message="Los datos enviados contienen errores de validación.",
                details=[{"field": field, "issue": "El campo no puede ser nulo."}],
            )

    if "category_id" in updates:
        _ensure_category_exists(db, updates["category_id"])
    if "slug" in updates:
        _ensure_unique_product_slug(db, updates["slug"], exclude_id=product_id)

    for field, value in updates.items():
        setattr(product, field, value)

    try:
        db.commit()
    except IntegrityError as exc:
        db.rollback()
        raise DomainError(
            code="DUPLICATE_SLUG",
            message="No fue posible actualizar el producto por conflicto de slug.",
        ) from exc

    updated = _get_product_with_category(db, product_id)
    return ProductOut.model_validate(updated)


@router.delete(
    "/{product_id}",
    response_model=DeleteOut,
    dependencies=[Depends(require_admin)],
)
def delete_product(
    product_id: int,
    db: Session = Depends(get_db),
) -> DeleteOut:
    """Elimina un producto si no tiene pedidos asociados (requiere X-Admin-Key)."""
    product = db.get(Product, product_id)
    if product is None:
        raise NotFoundError(f"El producto con id {product_id} no existe.")

    linked_orders = (
        db.scalar(select(func.count(Order.id)).where(Order.product_id == product_id))
        or 0
    )
    if linked_orders > 0:
        raise DomainError(
            code="PRODUCT_IN_USE",
            message="No se puede eliminar el producto porque tiene pedidos asociados.",
        )

    db.delete(product)
    try:
        db.commit()
    except IntegrityError as exc:
        db.rollback()
        raise DomainError(
            code="PRODUCT_IN_USE",
            message="No se puede eliminar el producto porque tiene pedidos asociados.",
        ) from exc

    return DeleteOut(deleted=True, id=product_id)
