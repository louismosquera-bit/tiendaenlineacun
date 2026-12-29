"""Endpoints CRUD y máquina de estados para pedidos directos sin carrito."""

from uuid import uuid4

from fastapi import APIRouter, Depends, Query, status
from sqlalchemy import delete, func, or_, select, update
from sqlalchemy.orm import Session, joinedload

from app.database import get_db
from app.exceptions import BadRequestError, DomainError, NotFoundError
from app.models import Order, Product, utc_now
from app.schemas import (
    DeleteOut,
    OrderCreate,
    OrderListOut,
    OrderOut,
    OrderPut,
    OrderStatus,
    OrderUpdate,
)
from app.security import require_admin

router = APIRouter(prefix="/orders", tags=["Orders"])

ACTIVE_ORDER_STATUSES = {"pendiente", "confirmado", "en_preparacion"}

ALLOWED_STATUS_TRANSITIONS: dict[str, set[str]] = {
    "pendiente": {"pendiente", "confirmado", "en_preparacion", "entregado", "cancelado"},
    "confirmado": {"confirmado", "en_preparacion", "entregado", "cancelado"},
    "en_preparacion": {"en_preparacion", "entregado", "cancelado"},
    "entregado": {"entregado"},
    "cancelado": {"cancelado"},
}


def _get_order_with_product(db: Session, order_id: int) -> Order:
    stmt = (
        select(Order).options(joinedload(Order.product)).where(Order.id == order_id)
    )
    order = db.scalar(stmt)
    if order is None:
        raise NotFoundError(f"El pedido con id {order_id} no existe.")
    return order


@router.post("", response_model=OrderOut, status_code=status.HTTP_201_CREATED)
def create_order(
    payload: OrderCreate,
    db: Session = Depends(get_db),
) -> OrderOut:
    """Crea un pedido descontando stock de forma atómica y calculando totales en servidor."""
    now = utc_now()

    # Descuento atómico condicional: evita condiciones de carrera sobre el inventario.
    decrement_stmt = (
        update(Product)
        .where(
            Product.id == payload.product_id,
            Product.is_available.is_(True),
            Product.stock_units >= payload.quantity,
        )
        .values(
            stock_units=Product.stock_units - payload.quantity,
            updated_at=now,
        )
    )
    result = db.execute(decrement_stmt)
    if result.rowcount == 0:
        db.rollback()
        product = db.get(Product, payload.product_id)
        if product is None:
            raise NotFoundError(f"El producto con id {payload.product_id} no existe.")
        if not product.is_available:
            raise DomainError(
                code="PRODUCT_UNAVAILABLE",
                message="El producto seleccionado no está disponible actualmente.",
            )
        raise DomainError(
            code="INSUFFICIENT_STOCK",
            message=(
                f"Stock insuficiente para '{product.name}'. "
                f"Disponible: {product.stock_units} unidad(es)."
            ),
        )

    product = db.get(Product, payload.product_id)
    if product is None:
        db.rollback()
        raise NotFoundError(f"El producto con id {payload.product_id} no existe.")

    unit_price_cop = product.price_cop
    total_cop = unit_price_cop * payload.quantity

    # Placeholder único + flush() para generar código PED-YYYY-XXXX sin colisiones.
    order = Order(
        order_code=f"TMP-{uuid4().hex[:16]}",
        product_id=product.id,
        customer_name=payload.customer_name,
        customer_phone=payload.customer_phone,
        customer_email=payload.customer_email,
        delivery_address=payload.delivery_address,
        quantity=payload.quantity,
        unit_price_cop=unit_price_cop,
        total_cop=total_cop,
        status="pendiente",
        notes=payload.notes,
        created_at=now,
        updated_at=now,
    )
    db.add(order)
    db.flush()

    order.order_code = f"PED-{now.year}-{order.id:04d}"
    db.commit()

    created = _get_order_with_product(db, order.id)
    return OrderOut.model_validate(created)


@router.get("", response_model=OrderListOut, dependencies=[Depends(require_admin)])
def list_orders(
    status_filter: OrderStatus | None = Query(default=None, alias="status"),
    search: str = Query(default=""),
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=20, ge=1, le=100),
    db: Session = Depends(get_db),
) -> OrderListOut:
    """Lista pedidos para administración con filtro de estado, búsqueda y paginación."""
    filters = []
    if status_filter is not None:
        filters.append(Order.status == status_filter)

    cleaned_search = search.strip()
    if cleaned_search:
        pattern = f"%{cleaned_search}%"
        filters.append(
            or_(
                Order.order_code.ilike(pattern),
                Order.customer_name.ilike(pattern),
                Order.customer_phone.ilike(pattern),
            )
        )

    total = (
        db.scalar(select(func.count(Order.id)).where(*filters))
        or 0
    )

    offset = (page - 1) * page_size
    items_stmt = (
        select(Order)
        .options(joinedload(Order.product))
        .where(*filters)
        .order_by(Order.created_at.desc(), Order.id.desc())
        .offset(offset)
        .limit(page_size)
    )
    items = list(db.scalars(items_stmt).all())

    return OrderListOut(
        items=[OrderOut.model_validate(item) for item in items],
        total=total,
        page=page,
        page_size=page_size,
    )


@router.get(
    "/{order_id}",
    response_model=OrderOut,
    dependencies=[Depends(require_admin)],
)
def get_order(order_id: int, db: Session = Depends(get_db)) -> OrderOut:
    """Obtiene el detalle de un pedido por ID (requiere X-Admin-Key)."""
    order = _get_order_with_product(db, order_id)
    return OrderOut.model_validate(order)


def _apply_order_update(
    db: Session,
    order: Order,
    updates: dict[str, object],
) -> OrderOut:
    now = utc_now()
    previous_status = order.status
    target_status = str(updates.get("status", previous_status))

    allowed_targets = ALLOWED_STATUS_TRANSITIONS.get(previous_status, set())
    if target_status not in allowed_targets:
        raise BadRequestError(
            code="INVALID_STATUS_TRANSITION",
            message=(
                f"Transición de estado no permitida: '{previous_status}' -> '{target_status}'."
            ),
        )

    # Actualización atómica condicional condicionada al estado leído para evitar TOCTOU.
    update_values: dict[str, object] = {**updates, "updated_at": now}
    if previous_status in ACTIVE_ORDER_STATUSES and target_status == "cancelado":
        cond_res = db.execute(
            update(Order)
            .where(
                Order.id == order.id,
                Order.status.in_(ACTIVE_ORDER_STATUSES),
            )
            .values(**update_values)
        )
        if cond_res.rowcount == 1:
            db.execute(
                update(Product)
                .where(Product.id == order.product_id)
                .values(
                    stock_units=Product.stock_units + order.quantity,
                    updated_at=now,
                )
            )
            db.commit()
            db.expire_all()
            updated = _get_order_with_product(db, order.id)
            return OrderOut.model_validate(updated)

        # Otro hilo ya cambió el estado o eliminó el pedido: revalidar sin reponer stock.
        db.rollback()
        current_order = db.get(Order, order.id)
        if current_order is None:
            raise NotFoundError(f"El pedido con id {order.id} no existe.")
        if target_status not in ALLOWED_STATUS_TRANSITIONS.get(current_order.status, set()):
            raise BadRequestError(
                code="INVALID_STATUS_TRANSITION",
                message=(
                    f"Transición de estado no permitida: '{current_order.status}' -> '{target_status}'."
                ),
            )
        # Si ya estaba cancelado, aplicar solo campos no destructivos sin tocar inventario.
        for field, value in updates.items():
            setattr(current_order, field, value)
        current_order.updated_at = now
        db.commit()
        updated = _get_order_with_product(db, current_order.id)
        return OrderOut.model_validate(updated)

    cond_res = db.execute(
        update(Order)
        .where(
            Order.id == order.id,
            Order.status == previous_status,
        )
        .values(**update_values)
    )
    if cond_res.rowcount == 0:
        db.rollback()
        current_order = db.get(Order, order.id)
        if current_order is None:
            raise NotFoundError(f"El pedido con id {order.id} no existe.")
        if target_status not in ALLOWED_STATUS_TRANSITIONS.get(current_order.status, set()):
            raise BadRequestError(
                code="INVALID_STATUS_TRANSITION",
                message=(
                    f"Transición de estado no permitida: '{current_order.status}' -> '{target_status}'."
                ),
            )
        for field, value in updates.items():
            setattr(current_order, field, value)
        current_order.updated_at = now

    db.commit()
    db.expire_all()
    updated = _get_order_with_product(db, order.id)
    return OrderOut.model_validate(updated)


@router.put(
    "/{order_id}",
    response_model=OrderOut,
    dependencies=[Depends(require_admin)],
)
def replace_order(
    order_id: int,
    payload: OrderPut,
    db: Session = Depends(get_db),
) -> OrderOut:
    """Actualiza completamente los datos y estado de un pedido (requiere X-Admin-Key)."""
    order = db.get(Order, order_id)
    if order is None:
        raise NotFoundError(f"El pedido con id {order_id} no existe.")
    return _apply_order_update(db, order, payload.model_dump())


@router.patch(
    "/{order_id}",
    response_model=OrderOut,
    dependencies=[Depends(require_admin)],
)
def update_order(
    order_id: int,
    payload: OrderUpdate,
    db: Session = Depends(get_db),
) -> OrderOut:
    """Actualiza parcialmente un pedido o su estado (requiere X-Admin-Key)."""
    order = db.get(Order, order_id)
    if order is None:
        raise NotFoundError(f"El pedido con id {order_id} no existe.")

    updates = payload.model_dump(exclude_unset=True)
    for field, value in updates.items():
        if value is None:
            raise DomainError(
                code="VALIDATION_ERROR",
                message="Los datos enviados contienen errores de validación.",
                details=[{"field": field, "issue": "El campo no puede ser nulo."}],
            )

    return _apply_order_update(db, order, updates)


@router.delete(
    "/{order_id}",
    response_model=DeleteOut,
    dependencies=[Depends(require_admin)],
)
def delete_order(
    order_id: int,
    db: Session = Depends(get_db),
) -> DeleteOut:
    """Elimina un pedido y repone stock atómicamente solo si aún estaba activo."""
    order = db.get(Order, order_id)
    if order is None:
        raise NotFoundError(f"El pedido con id {order_id} no existe.")

    product_id = order.product_id
    quantity = order.quantity

    # DELETE condicional atómico: solo un hilo concurrente puede obtener rowcount == 1.
    active_delete_res = db.execute(
        delete(Order).where(
            Order.id == order_id,
            Order.status.in_(ACTIVE_ORDER_STATUSES),
        )
    )
    if active_delete_res.rowcount == 1:
        db.execute(
            update(Product)
            .where(Product.id == product_id)
            .values(
                stock_units=Product.stock_units + quantity,
                updated_at=utc_now(),
            )
        )
        db.commit()
        return DeleteOut(deleted=True, id=order_id)

    terminal_delete_res = db.execute(
        delete(Order).where(
            Order.id == order_id,
            Order.status.notin_(ACTIVE_ORDER_STATUSES),
        )
    )
    if terminal_delete_res.rowcount == 0:
        db.rollback()
        raise NotFoundError(f"El pedido con id {order_id} no existe.")

    db.commit()
    return DeleteOut(deleted=True, id=order_id)
