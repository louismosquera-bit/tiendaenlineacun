"""Datos semilla idempotentes en Python para arranque local y pruebas."""

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.models import Category, Order, Product

SEED_CATEGORIES = [
    {
        "name": "Pollo Entero",
        "slug": "pollo-entero",
        "description": "Pollos enteros frescos seleccionados, limpios y listos para asar, hornear o sudar.",
        "is_active": True,
    },
    {
        "name": "Pechugas y Filetes",
        "slug": "pechugas-y-filetes",
        "description": "Cortes magros de pechuga fresca con hueso o fileteados al día.",
        "is_active": True,
    },
    {
        "name": "Presas y Perniles",
        "slug": "presas-y-perniles",
        "description": "Perniles completos, muslos y contramuslos jugosos ideales para almuerzos familiares.",
        "is_active": True,
    },
    {
        "name": "Alas y Picadas",
        "slug": "alas-y-picadas",
        "description": "Alas frescas seleccionadas para parrilla, freidora de aire o reuniones.",
        "is_active": True,
    },
    {
        "name": "Menudencias y Caldos",
        "slug": "menudencias-y-caldos",
        "description": "Menudencias frescas higiénicamente empacadas para caldos y sancochos tradicionales.",
        "is_active": True,
    },
]

SEED_PRODUCTS = [
    {
        "category_slug": "pollo-entero",
        "name": "Pollo Campesino Entero Sin Vísceras",
        "slug": "pollo-campesino-entero-sin-visceras",
        "description": "Pollo campesino de crianza tradicional, piel dorada natural y carne firme para preparaciones caseras.",
        "cut_type": "Entero",
        "unit_label": "Unidad ~1.8 kg",
        "weight_grams": 1800,
        "price_cop": 22900,
        "stock_units": 18,
        "is_available": True,
        "image_url": "/images/cuts/pollo-entero.svg",
    },
    {
        "category_slug": "pollo-entero",
        "name": "Pollo Asadero Entero Calibrado",
        "slug": "pollo-asadero-entero-calibrado",
        "description": "Pollo entero calibrado de cocción uniforme, ideal para horno, brasa o preparación al carbón.",
        "cut_type": "Entero",
        "unit_label": "Unidad ~1.5 kg",
        "weight_grams": 1500,
        "price_cop": 19500,
        "stock_units": 24,
        "is_available": True,
        "image_url": "/images/cuts/pollo-entero.svg",
    },
    {
        "category_slug": "pechugas-y-filetes",
        "name": "Pechuga Entera con Hueso y Piel",
        "slug": "pechuga-entera-con-hueso-y-piel",
        "description": "Pechuga fresca entera que conserva su jugosidad natural en caldos, sudados y horno.",
        "cut_type": "Pechuga",
        "unit_label": "Bandeja 900 g",
        "weight_grams": 900,
        "price_cop": 16800,
        "stock_units": 30,
        "is_available": True,
        "image_url": "/images/cuts/pechuga.svg",
    },
    {
        "category_slug": "pechugas-y-filetes",
        "name": "Filete de Pechuga Deshuesado",
        "slug": "filete-de-pechuga-deshuesado",
        "description": "Filetes limpios, sin piel y porcionados manualmente, listos para plancha o sartén.",
        "cut_type": "Pechuga",
        "unit_label": "Bandeja 500 g",
        "weight_grams": 500,
        "price_cop": 14500,
        "stock_units": 35,
        "is_available": True,
        "image_url": "/images/cuts/pechuga.svg",
    },
    {
        "category_slug": "presas-y-perniles",
        "name": "Pernil Completo (Muslo + Contramuslo)",
        "slug": "pernil-completo-muslo-contramuslo",
        "description": "Presas frescas de pernil completo con excelente sabor para guisos, horno o freidora.",
        "cut_type": "Muslo y Contramuslo",
        "unit_label": "Paquete 1 kg",
        "weight_grams": 1000,
        "price_cop": 14200,
        "stock_units": 28,
        "is_available": True,
        "image_url": "/images/cuts/muslos.svg",
    },
    {
        "category_slug": "presas-y-perniles",
        "name": "Contramuslos Deshuesados para Asar",
        "slug": "contramuslos-deshuesados-para-asar",
        "description": "Contramuslos tiernos sin hueso, marinables fácilmente para asados rápidos.",
        "cut_type": "Muslo y Contramuslo",
        "unit_label": "Bandeja 500 g",
        "weight_grams": 500,
        "price_cop": 11900,
        "stock_units": 22,
        "is_available": True,
        "image_url": "/images/cuts/muslos.svg",
    },
    {
        "category_slug": "alas-y-picadas",
        "name": "Alas Enteras Frescas x 1 kg",
        "slug": "alas-enteras-frescas-1-kg",
        "description": "Alas enteras frescas seleccionadas por tamaño uniforme para BBQ, apanado o parrilla.",
        "cut_type": "Alas",
        "unit_label": "Paquete 1 kg",
        "weight_grams": 1000,
        "price_cop": 15600,
        "stock_units": 25,
        "is_available": True,
        "image_url": "/images/cuts/alas.svg",
    },
    {
        "category_slug": "menudencias-y-caldos",
        "name": "Menudencias Surtidas para Sancocho",
        "slug": "menudencias-surtidas-para-sancocho",
        "description": "Selección fresca de mollejas, corazones, hígados y pescuezos limpios para fondos y sancochos.",
        "cut_type": "Menudencias",
        "unit_label": "Bandeja 500 g",
        "weight_grams": 500,
        "price_cop": 5800,
        "stock_units": 40,
        "is_available": True,
        "image_url": "/images/cuts/menudencias.svg",
    },
]

SEED_ORDERS = [
    {
        "order_code": "PED-2026-0001",
        "product_slug": "filete-de-pechuga-deshuesado",
        "customer_name": "María Fernanda Gómez",
        "customer_phone": "3104567890",
        "customer_email": "maria.gomez@ejemplo.co",
        "delivery_address": "Cra 5 # 12-40 Apto 401, Neiva, Huila",
        "quantity": 2,
        "unit_price_cop": 14500,
        "total_cop": 29000,
        "status": "pendiente",
        "notes": "Entregar en horario de la mañana",
    },
    {
        "order_code": "PED-2026-0002",
        "product_slug": "pollo-campesino-entero-sin-visceras",
        "customer_name": "Carlos Andrés Martínez",
        "customer_phone": "3157891234",
        "customer_email": "carlos.martinez@ejemplo.co",
        "delivery_address": "Calle 21 # 8-25 Casa 3, Neiva, Huila",
        "quantity": 1,
        "unit_price_cop": 22900,
        "total_cop": 22900,
        "status": "confirmado",
        "notes": "Timbrar en portería norte",
    },
    {
        "order_code": "PED-2026-0003",
        "product_slug": "alas-enteras-frescas-1-kg",
        "customer_name": "Laura Sofía Rodríguez",
        "customer_phone": "3203345566",
        "customer_email": "",
        "delivery_address": "Av. La Toma # 14-15 Torre 2 Apto 304, Neiva, Huila",
        "quantity": 3,
        "unit_price_cop": 15600,
        "total_cop": 46800,
        "status": "en_preparacion",
        "notes": "Empacar en bolsas separadas de 1 kg",
    },
    {
        "order_code": "PED-2026-0004",
        "product_slug": "pernil-completo-muslo-contramuslo",
        "customer_name": "Jorge Iván Castellanos",
        "customer_phone": "3019987766",
        "customer_email": "jorge.castellanos@ejemplo.co",
        "delivery_address": "Carrera 7 # 10-18 Oficina 202, Neiva, Huila",
        "quantity": 2,
        "unit_price_cop": 14200,
        "total_cop": 28400,
        "status": "entregado",
        "notes": "Pedido entregado sin novedad",
    },
]


def seed_db(db: Session) -> None:
    """Inserta los datos semilla únicamente si la base de datos aún no tiene categorías."""
    existing_categories = db.scalar(select(func.count(Category.id))) or 0
    if existing_categories > 0:
        return

    categories_by_slug: dict[str, Category] = {}
    for cat_data in SEED_CATEGORIES:
        category = Category(**cat_data)
        db.add(category)
        categories_by_slug[cat_data["slug"]] = category

    db.flush()

    products_by_slug: dict[str, Product] = {}
    for prod_data in SEED_PRODUCTS:
        data = dict(prod_data)
        category_slug = data.pop("category_slug")
        product = Product(category_id=categories_by_slug[category_slug].id, **data)
        db.add(product)
        products_by_slug[data["slug"]] = product

    db.flush()

    for ord_data in SEED_ORDERS:
        data = dict(ord_data)
        product_slug = data.pop("product_slug")
        order = Order(product_id=products_by_slug[product_slug].id, **data)
        db.add(order)

    db.commit()
