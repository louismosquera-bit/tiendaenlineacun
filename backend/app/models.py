"""Modelos SQLAlchemy 2.0 mapeados a las tablas PostgreSQL en español."""

from datetime import datetime, timezone

from sqlalchemy import (
    Boolean,
    CheckConstraint,
    DateTime,
    ForeignKey,
    Index,
    Integer,
    String,
    Text,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship
from sqlalchemy.types import TypeDecorator

from app.database import Base

ALLOWED_CUT_TYPES = (
    "Entero",
    "Pechuga",
    "Muslo y Contramuslo",
    "Alas",
    "Menudencias",
    "Cortes Especiales",
)

ALLOWED_ORDER_STATUSES = (
    "pendiente",
    "confirmado",
    "en_preparacion",
    "entregado",
    "cancelado",
)


def utc_now() -> datetime:
    """Retorna la marca temporal actual en UTC consciente de zona horaria."""
    return datetime.now(timezone.utc)


class UTCDateTime(TypeDecorator[datetime]):
    """Preserva tzinfo=UTC tanto en PostgreSQL como en SQLite (que devuelve datetimes naive)."""

    impl = DateTime(timezone=True)
    cache_ok = True

    def process_bind_param(self, value: datetime | None, dialect: object) -> datetime | None:
        if value is None:
            return None
        if value.tzinfo is None:
            return value.replace(tzinfo=timezone.utc)
        return value.astimezone(timezone.utc)

    def process_result_value(self, value: datetime | None, dialect: object) -> datetime | None:
        if value is None:
            return None
        if value.tzinfo is None:
            return value.replace(tzinfo=timezone.utc)
        return value.astimezone(timezone.utc)


class Category(Base):
    """Categoría de cortes y productos avícolas (tabla `categorias`)."""

    __tablename__ = "categorias"

    id: Mapped[int] = mapped_column("id", Integer, primary_key=True, autoincrement=True)
    name: Mapped[str] = mapped_column("nombre", String(80), nullable=False, unique=True)
    slug: Mapped[str] = mapped_column("slug", String(100), nullable=False, unique=True)
    description: Mapped[str] = mapped_column(
        "descripcion", Text, nullable=False, default=""
    )
    is_active: Mapped[bool] = mapped_column(
        "activo", Boolean, nullable=False, default=True
    )
    created_at: Mapped[datetime] = mapped_column(
        "created_at", UTCDateTime(), nullable=False, default=utc_now
    )
    updated_at: Mapped[datetime] = mapped_column(
        "updated_at", UTCDateTime(), nullable=False, default=utc_now, onupdate=utc_now
    )

    products: Mapped[list["Product"]] = relationship(
        "Product", back_populates="category", passive_deletes=True
    )


class Product(Base):
    """Producto o corte de pollo en catálogo (tabla `productos`)."""

    __tablename__ = "productos"
    __table_args__ = (
        CheckConstraint(
            "tipo_corte IN ('Entero', 'Pechuga', 'Muslo y Contramuslo', 'Alas', 'Menudencias', 'Cortes Especiales')",
            name="ck_productos_tipo_corte",
        ),
        CheckConstraint("peso_gramos > 0", name="ck_productos_peso_gramos"),
        CheckConstraint("precio_cop > 0", name="ck_productos_precio_cop"),
        CheckConstraint("stock_unidades >= 0", name="ck_productos_stock_unidades"),
        Index("idx_productos_categoria_id", "categoria_id"),
        Index("idx_productos_disponible", "disponible"),
        Index("idx_productos_tipo_corte", "tipo_corte"),
    )

    id: Mapped[int] = mapped_column("id", Integer, primary_key=True, autoincrement=True)
    category_id: Mapped[int] = mapped_column(
        "categoria_id",
        Integer,
        ForeignKey("categorias.id", ondelete="RESTRICT", onupdate="CASCADE"),
        nullable=False,
    )
    name: Mapped[str] = mapped_column("nombre", String(120), nullable=False)
    slug: Mapped[str] = mapped_column("slug", String(140), nullable=False, unique=True)
    description: Mapped[str] = mapped_column(
        "descripcion", Text, nullable=False, default=""
    )
    cut_type: Mapped[str] = mapped_column("tipo_corte", String(60), nullable=False)
    unit_label: Mapped[str] = mapped_column("presentacion", String(50), nullable=False)
    weight_grams: Mapped[int] = mapped_column("peso_gramos", Integer, nullable=False)
    price_cop: Mapped[int] = mapped_column("precio_cop", Integer, nullable=False)
    stock_units: Mapped[int] = mapped_column(
        "stock_unidades", Integer, nullable=False, default=0
    )
    is_available: Mapped[bool] = mapped_column(
        "disponible", Boolean, nullable=False, default=True
    )
    image_url: Mapped[str] = mapped_column(
        "imagen_url", String(500), nullable=False, default=""
    )
    created_at: Mapped[datetime] = mapped_column(
        "created_at", UTCDateTime(), nullable=False, default=utc_now
    )
    updated_at: Mapped[datetime] = mapped_column(
        "updated_at", UTCDateTime(), nullable=False, default=utc_now, onupdate=utc_now
    )

    category: Mapped[Category] = relationship("Category", back_populates="products")
    orders: Mapped[list["Order"]] = relationship(
        "Order", back_populates="product", passive_deletes=True
    )

    @property
    def category_name(self) -> str:
        return self.category.name if self.category is not None else ""


class Order(Base):
    """Pedido directo de un producto sin carrito (tabla `pedidos`)."""

    __tablename__ = "pedidos"
    __table_args__ = (
        CheckConstraint("cantidad > 0", name="ck_pedidos_cantidad"),
        CheckConstraint("precio_unitario_cop > 0", name="ck_pedidos_precio_unitario_cop"),
        CheckConstraint("total_cop > 0", name="ck_pedidos_total_cop"),
        CheckConstraint(
            "estado IN ('pendiente', 'confirmado', 'en_preparacion', 'entregado', 'cancelado')",
            name="ck_pedidos_estado",
        ),
        Index("idx_pedidos_producto_id", "producto_id"),
        Index("idx_pedidos_estado", "estado"),
        Index("idx_pedidos_created_at", "created_at"),
    )

    id: Mapped[int] = mapped_column("id", Integer, primary_key=True, autoincrement=True)
    order_code: Mapped[str] = mapped_column(
        "codigo_pedido", String(24), nullable=False, unique=True
    )
    product_id: Mapped[int] = mapped_column(
        "producto_id",
        Integer,
        ForeignKey("productos.id", ondelete="RESTRICT", onupdate="CASCADE"),
        nullable=False,
    )
    customer_name: Mapped[str] = mapped_column(
        "cliente_nombre", String(120), nullable=False
    )
    customer_phone: Mapped[str] = mapped_column(
        "cliente_telefono", String(25), nullable=False
    )
    customer_email: Mapped[str] = mapped_column(
        "cliente_email", String(160), nullable=False, default=""
    )
    delivery_address: Mapped[str] = mapped_column(
        "direccion_entrega", String(250), nullable=False
    )
    quantity: Mapped[int] = mapped_column("cantidad", Integer, nullable=False)
    unit_price_cop: Mapped[int] = mapped_column(
        "precio_unitario_cop", Integer, nullable=False
    )
    total_cop: Mapped[int] = mapped_column("total_cop", Integer, nullable=False)
    status: Mapped[str] = mapped_column(
        "estado", String(30), nullable=False, default="pendiente"
    )
    notes: Mapped[str] = mapped_column("notas", Text, nullable=False, default="")
    created_at: Mapped[datetime] = mapped_column(
        "created_at", UTCDateTime(), nullable=False, default=utc_now
    )
    updated_at: Mapped[datetime] = mapped_column(
        "updated_at", UTCDateTime(), nullable=False, default=utc_now, onupdate=utc_now
    )

    product: Mapped[Product] = relationship("Product", back_populates="orders")

    @property
    def product_name(self) -> str:
        return self.product.name if self.product is not None else ""
