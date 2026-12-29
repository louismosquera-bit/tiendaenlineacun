"""Esquemas Pydantic v2 y validadores compartidos con el Frontend."""

import re
import unicodedata
from datetime import datetime, timezone
from typing import Annotated, Literal
from urllib.parse import urlparse

from pydantic import (
    BaseModel,
    BeforeValidator,
    ConfigDict,
    Field,
    PlainSerializer,
    field_validator,
    model_validator,
)

CutType = Literal[
    "Entero",
    "Pechuga",
    "Muslo y Contramuslo",
    "Alas",
    "Menudencias",
    "Cortes Especiales",
]

OrderStatus = Literal[
    "pendiente",
    "confirmado",
    "en_preparacion",
    "entregado",
    "cancelado",
]

_EMAIL_REGEX = re.compile(
    r"^[A-Za-z0-9.!#$%&'*+/=?^_`{|}~-]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)+$"
)
_PHONE_CLEAN_STRIP_REGEX = re.compile(r"[\s\-()]")
_PHONE_E164_LIKE_REGEX = re.compile(r"^\+?\d{7,15}$")
_SLUG_REGEX = re.compile(r"^[a-z0-9]+(?:-[a-z0-9]+)*$")


def serialize_utc_datetime(value: datetime) -> str:
    """Serializa fechas en formato ISO-8601 UTC estricto terminado en 'Z'."""
    if value.tzinfo is None:
        aware = value.replace(tzinfo=timezone.utc)
    else:
        aware = value.astimezone(timezone.utc)
    return aware.isoformat().replace("+00:00", "Z")


UTCDateTimeOut = Annotated[
    datetime,
    PlainSerializer(serialize_utc_datetime, return_type=str, when_used="json"),
]


def generate_slug(text: str) -> str:
    """Genera un slug URL-safe normalizando tildes y caracteres especiales en español."""
    normalized = unicodedata.normalize("NFKD", text)
    ascii_text = "".join(ch for ch in normalized if not unicodedata.combining(ch))
    slug = re.sub(r"[^a-z0-9]+", "-", ascii_text.lower()).strip("-")
    if not slug:
        raise ValueError("No fue posible generar un slug válido a partir del nombre.")
    return slug


def normalize_optional_email(value: object) -> str:
    """Permite cadena vacía o None, y valida formato estándar si viene con texto."""
    if value is None:
        return ""
    if not isinstance(value, str):
        raise ValueError("El correo electrónico debe ser una cadena de texto.")
    cleaned = value.strip()
    if cleaned == "":
        return ""
    if len(cleaned) > 160:
        raise ValueError("El correo electrónico no puede superar 160 caracteres.")
    if not _EMAIL_REGEX.fullmatch(cleaned):
        raise ValueError("El correo electrónico no tiene un formato válido.")
    return cleaned.lower()


def validate_customer_phone(value: object) -> str:
    """Valida teléfono colombiano/internacional: max 20 raw, 7-15 dígitos tras limpiar [\\s\\-()]."""
    if not isinstance(value, str):
        raise ValueError("El teléfono debe ser una cadena de texto.")
    raw = value.strip()
    if not raw:
        raise ValueError("El teléfono de contacto es obligatorio.")
    if len(raw) > 20:
        raise ValueError("El teléfono no puede superar 20 caracteres.")
    cleaned = _PHONE_CLEAN_STRIP_REGEX.sub("", raw)
    if not _PHONE_E164_LIKE_REGEX.fullmatch(cleaned):
        raise ValueError(
            "El teléfono debe contener entre 7 y 15 dígitos (opcionalmente precedidos por '+')."
        )
    return cleaned


def validate_image_url(value: object) -> str:
    """Restringe image_url a '', '/images/...' o URL absoluta 'http(s)://'."""
    if value is None:
        return ""
    if not isinstance(value, str):
        raise ValueError("La URL de imagen debe ser una cadena de texto.")
    cleaned = value.strip()
    if cleaned == "":
        return ""
    if len(cleaned) > 500:
        raise ValueError("La URL de imagen no puede superar 500 caracteres.")
    if cleaned.startswith("/images/"):
        if ".." in cleaned:
            raise ValueError("La ruta de imagen relativa no es válida.")
        return cleaned

    parsed = urlparse(cleaned)
    if parsed.scheme.lower() in {"http", "https"} and parsed.netloc:
        return cleaned

    raise ValueError(
        "La URL de imagen debe ser vacía, iniciar con '/images/' o usar 'http://' / 'https://'."
    )


def _strip_required_str(value: object, field_label: str) -> str:
    if not isinstance(value, str):
        raise ValueError(f"{field_label} debe ser una cadena de texto.")
    return value.strip()


OptionalEmail = Annotated[str, BeforeValidator(normalize_optional_email)]
ValidatedPhone = Annotated[str, BeforeValidator(validate_customer_phone)]
ValidatedImageUrl = Annotated[str, BeforeValidator(validate_image_url)]


# -----------------------------------------------------------------------------
# Categorías
# -----------------------------------------------------------------------------


class CategoryCreate(BaseModel):
    """Payload para crear o reemplazar completamente (POST/PUT) una categoría."""

    name: str = Field(..., min_length=2, max_length=80)
    slug: str | None = Field(default=None, max_length=100)
    description: str = Field(default="", max_length=1000)
    is_active: bool = True

    @field_validator("name", mode="before")
    @classmethod
    def clean_name(cls, value: object) -> str:
        return _strip_required_str(value, "El nombre")

    @field_validator("description", mode="before")
    @classmethod
    def clean_description(cls, value: object) -> str:
        if value is None:
            return ""
        if not isinstance(value, str):
            raise ValueError("La descripción debe ser texto.")
        return value.strip()

    @field_validator("slug", mode="before")
    @classmethod
    def clean_slug(cls, value: object) -> str | None:
        if value is None:
            return None
        if not isinstance(value, str):
            raise ValueError("El slug debe ser texto.")
        cleaned = value.strip().lower()
        if cleaned == "":
            return None
        if not _SLUG_REGEX.fullmatch(cleaned):
            raise ValueError(
                "El slug solo puede contener letras minúsculas, números y guiones medios."
            )
        return cleaned

    @model_validator(mode="after")
    def validate_auto_slug_source(self) -> "CategoryCreate":
        if self.slug is None:
            generate_slug(self.name)
        return self


class CategoryUpdate(BaseModel):
    """Payload parcial (PATCH) para actualizar una categoría."""

    name: str | None = Field(default=None, min_length=2, max_length=80)
    slug: str | None = Field(default=None, max_length=100)
    description: str | None = Field(default=None, max_length=1000)
    is_active: bool | None = None

    @field_validator("name", mode="before")
    @classmethod
    def clean_name(cls, value: object) -> str | None:
        if value is None:
            return None
        return _strip_required_str(value, "El nombre")

    @field_validator("description", mode="before")
    @classmethod
    def clean_description(cls, value: object) -> str | None:
        if value is None:
            return None
        if not isinstance(value, str):
            raise ValueError("La descripción debe ser texto.")
        return value.strip()

    @field_validator("slug", mode="before")
    @classmethod
    def clean_slug(cls, value: object) -> str | None:
        if value is None:
            return None
        if not isinstance(value, str):
            raise ValueError("El slug debe ser texto.")
        cleaned = value.strip().lower()
        if not cleaned or not _SLUG_REGEX.fullmatch(cleaned):
            raise ValueError(
                "El slug solo puede contener letras minúsculas, números y guiones medios."
            )
        return cleaned


class CategoryOut(BaseModel):
    """Respuesta de categoría."""

    model_config = ConfigDict(from_attributes=True)

    id: int
    name: str
    slug: str
    description: str
    is_active: bool
    created_at: UTCDateTimeOut
    updated_at: UTCDateTimeOut


class CategoryListOut(BaseModel):
    """Listado de categorías."""

    items: list[CategoryOut]
    total: int


# -----------------------------------------------------------------------------
# Productos
# -----------------------------------------------------------------------------


class ProductCreate(BaseModel):
    """Payload para crear o reemplazar completamente (POST/PUT) un producto."""

    category_id: int = Field(..., gt=0)
    name: str = Field(..., min_length=2, max_length=120)
    slug: str | None = Field(default=None, max_length=140)
    description: str = Field(default="", max_length=2000)
    cut_type: CutType
    unit_label: str = Field(..., min_length=1, max_length=50)
    weight_grams: int = Field(..., gt=0)
    price_cop: int = Field(..., gt=0)
    stock_units: int = Field(default=0, ge=0)
    is_available: bool = True
    image_url: ValidatedImageUrl = ""

    @field_validator("name", mode="before")
    @classmethod
    def clean_name(cls, value: object) -> str:
        return _strip_required_str(value, "El nombre")

    @field_validator("unit_label", mode="before")
    @classmethod
    def clean_unit_label(cls, value: object) -> str:
        return _strip_required_str(value, "La presentación")

    @field_validator("description", mode="before")
    @classmethod
    def clean_description(cls, value: object) -> str:
        if value is None:
            return ""
        if not isinstance(value, str):
            raise ValueError("La descripción debe ser texto.")
        return value.strip()

    @field_validator("slug", mode="before")
    @classmethod
    def clean_slug(cls, value: object) -> str | None:
        if value is None:
            return None
        if not isinstance(value, str):
            raise ValueError("El slug debe ser texto.")
        cleaned = value.strip().lower()
        if cleaned == "":
            return None
        if not _SLUG_REGEX.fullmatch(cleaned):
            raise ValueError(
                "El slug solo puede contener letras minúsculas, números y guiones medios."
            )
        return cleaned

    @model_validator(mode="after")
    def validate_auto_slug_source(self) -> "ProductCreate":
        if self.slug is None:
            generate_slug(self.name)
        return self


class ProductUpdate(BaseModel):
    """Payload parcial (PATCH) para actualizar un producto."""

    category_id: int | None = Field(default=None, gt=0)
    name: str | None = Field(default=None, min_length=2, max_length=120)
    slug: str | None = Field(default=None, max_length=140)
    description: str | None = Field(default=None, max_length=2000)
    cut_type: CutType | None = None
    unit_label: str | None = Field(default=None, min_length=1, max_length=50)
    weight_grams: int | None = Field(default=None, gt=0)
    price_cop: int | None = Field(default=None, gt=0)
    stock_units: int | None = Field(default=None, ge=0)
    is_available: bool | None = None
    image_url: ValidatedImageUrl | None = None

    @field_validator("name", mode="before")
    @classmethod
    def clean_name(cls, value: object) -> str | None:
        if value is None:
            return None
        return _strip_required_str(value, "El nombre")

    @field_validator("unit_label", mode="before")
    @classmethod
    def clean_unit_label(cls, value: object) -> str | None:
        if value is None:
            return None
        return _strip_required_str(value, "La presentación")

    @field_validator("description", mode="before")
    @classmethod
    def clean_description(cls, value: object) -> str | None:
        if value is None:
            return None
        if not isinstance(value, str):
            raise ValueError("La descripción debe ser texto.")
        return value.strip()

    @field_validator("slug", mode="before")
    @classmethod
    def clean_slug(cls, value: object) -> str | None:
        if value is None:
            return None
        if not isinstance(value, str):
            raise ValueError("El slug debe ser texto.")
        cleaned = value.strip().lower()
        if not cleaned or not _SLUG_REGEX.fullmatch(cleaned):
            raise ValueError(
                "El slug solo puede contener letras minúsculas, números y guiones medios."
            )
        return cleaned


class ProductOut(BaseModel):
    """Respuesta de producto con nombre de categoría resuelto."""

    model_config = ConfigDict(from_attributes=True)

    id: int
    category_id: int
    category_name: str
    name: str
    slug: str
    description: str
    cut_type: CutType
    unit_label: str
    weight_grams: int
    price_cop: int
    stock_units: int
    is_available: bool
    image_url: str
    created_at: UTCDateTimeOut
    updated_at: UTCDateTimeOut


class ProductListOut(BaseModel):
    """Listado paginado de productos."""

    items: list[ProductOut]
    total: int
    page: int
    page_size: int


# -----------------------------------------------------------------------------
# Pedidos
# -----------------------------------------------------------------------------


class OrderCreate(BaseModel):
    """Payload público/admin para crear un pedido directo sin carrito."""

    product_id: int = Field(..., gt=0)
    customer_name: str = Field(..., min_length=3, max_length=120)
    customer_phone: ValidatedPhone
    customer_email: OptionalEmail = ""
    delivery_address: str = Field(..., min_length=6, max_length=250)
    quantity: int = Field(..., ge=1)
    notes: str = Field(default="", max_length=1000)

    @field_validator("customer_name", mode="before")
    @classmethod
    def clean_customer_name(cls, value: object) -> str:
        return _strip_required_str(value, "El nombre del cliente")

    @field_validator("delivery_address", mode="before")
    @classmethod
    def clean_delivery_address(cls, value: object) -> str:
        return _strip_required_str(value, "La dirección de entrega")

    @field_validator("notes", mode="before")
    @classmethod
    def clean_notes(cls, value: object) -> str:
        if value is None:
            return ""
        if not isinstance(value, str):
            raise ValueError("Las notas deben ser texto.")
        return value.strip()


class OrderPut(BaseModel):
    """Payload completo (PUT) para actualizar un pedido desde administración."""

    customer_name: str = Field(..., min_length=3, max_length=120)
    customer_phone: ValidatedPhone
    customer_email: OptionalEmail = ""
    delivery_address: str = Field(..., min_length=6, max_length=250)
    status: OrderStatus
    notes: str = Field(default="", max_length=1000)

    @field_validator("customer_name", mode="before")
    @classmethod
    def clean_customer_name(cls, value: object) -> str:
        return _strip_required_str(value, "El nombre del cliente")

    @field_validator("delivery_address", mode="before")
    @classmethod
    def clean_delivery_address(cls, value: object) -> str:
        return _strip_required_str(value, "La dirección de entrega")

    @field_validator("notes", mode="before")
    @classmethod
    def clean_notes(cls, value: object) -> str:
        if value is None:
            return ""
        if not isinstance(value, str):
            raise ValueError("Las notas deben ser texto.")
        return value.strip()


class OrderUpdate(BaseModel):
    """Payload parcial (PATCH) para actualizar estado o datos de un pedido."""

    customer_name: str | None = Field(default=None, min_length=3, max_length=120)
    customer_phone: ValidatedPhone | None = None
    customer_email: OptionalEmail | None = None
    delivery_address: str | None = Field(default=None, min_length=6, max_length=250)
    status: OrderStatus | None = None
    notes: str | None = Field(default=None, max_length=1000)

    @field_validator("customer_name", mode="before")
    @classmethod
    def clean_customer_name(cls, value: object) -> str | None:
        if value is None:
            return None
        return _strip_required_str(value, "El nombre del cliente")

    @field_validator("delivery_address", mode="before")
    @classmethod
    def clean_delivery_address(cls, value: object) -> str | None:
        if value is None:
            return None
        return _strip_required_str(value, "La dirección de entrega")

    @field_validator("notes", mode="before")
    @classmethod
    def clean_notes(cls, value: object) -> str | None:
        if value is None:
            return None
        if not isinstance(value, str):
            raise ValueError("Las notas deben ser texto.")
        return value.strip()


class OrderOut(BaseModel):
    """Respuesta de pedido con nombre de producto y valores monetarios COP."""

    model_config = ConfigDict(from_attributes=True)

    id: int
    order_code: str
    product_id: int
    product_name: str
    customer_name: str
    customer_phone: str
    customer_email: str
    delivery_address: str
    quantity: int
    unit_price_cop: int
    total_cop: int
    status: OrderStatus
    notes: str
    created_at: UTCDateTimeOut
    updated_at: UTCDateTimeOut


class OrderListOut(BaseModel):
    """Listado paginado de pedidos."""

    items: list[OrderOut]
    total: int
    page: int
    page_size: int


# -----------------------------------------------------------------------------
# Utilidades comunes / Salud / Admin / ErrorEnvelope
# -----------------------------------------------------------------------------


class DeleteOut(BaseModel):
    """Confirmación estándar de eliminación."""

    deleted: bool = True
    id: int


class AdminVerifyOut(BaseModel):
    """Respuesta de verificación de clave administrativa."""

    authenticated: bool = True


class HealthOut(BaseModel):
    """Respuesta de estado de salud del servicio y la base de datos."""

    status: Literal["ok", "error"]
    service: str
    database: Literal["connected", "disconnected"]
    timestamp: UTCDateTimeOut


class ErrorDetail(BaseModel):
    """Detalle granular de un error de validación o dominio."""

    field: str
    issue: str


class ErrorBody(BaseModel):
    """Cuerpo interno de ErrorEnvelope."""

    code: str
    message: str
    details: list[ErrorDetail] = Field(default_factory=list)


class ErrorEnvelope(BaseModel):
    """Sobre estándar para respuestas 400, 401, 403, 404 y 500."""

    error: ErrorBody
