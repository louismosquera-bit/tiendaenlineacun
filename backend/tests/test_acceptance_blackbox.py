"""Pruebas de aceptación de caja negra (E2E API, CORS y entregables R1–R4)."""

from datetime import datetime, timezone
import json
from pathlib import Path
import re

from fastapi.testclient import TestClient

REPO_ROOT = Path(__file__).resolve().parents[2]


def test_blackbox_end_to_end_order_lifecycle_and_admin_flow(
    client: TestClient, admin_headers: dict[str, str]
) -> None:
    """Flujo completo: catálogo -> detalle -> pedido directo -> auth admin -> filtro/estado -> cancelación/eliminación y reposición."""
    # 1. Listar categorías y catálogo público
    cat_resp = client.get("/api/v1/categories?active_only=true")
    assert cat_resp.status_code == 200
    assert cat_resp.json()["total"] >= 5

    list_resp = client.get("/api/v1/products?available_only=true")
    assert list_resp.status_code == 200
    products = list_resp.json()["items"]
    assert len(products) >= 8

    target = products[0]
    product_id = target["id"]
    initial_stock = target["stock_units"]
    unit_price = target["price_cop"]
    assert initial_stock >= 4

    # 2. Detalle del producto seleccionado
    detail_resp = client.get(f"/api/v1/products/{product_id}")
    assert detail_resp.status_code == 200
    assert detail_resp.json()["id"] == product_id

    # 3. Crear pedido directo (sin carrito) y verificar descuento de stock + formato order_code
    qty_first = 2
    order_resp = client.post(
        "/api/v1/orders",
        json={
            "product_id": product_id,
            "customer_name": "Carlos Arturo Méndez",
            "customer_phone": "+57 311-555-0199",
            "customer_email": "carlos.mendez@ejemplo.co",
            "delivery_address": "Carrera 19 # 104-22 Apto 401, Bogotá",
            "quantity": qty_first,
            "notes": "Entregar en portería",
        },
    )
    assert order_resp.status_code == 201
    order = order_resp.json()
    current_year = datetime.now(timezone.utc).year
    assert re.fullmatch(rf"PED-{current_year}-\d{{4}}", order["order_code"])
    assert order["status"] == "pendiente"
    assert order["unit_price_cop"] == unit_price
    assert order["total_cop"] == unit_price * qty_first

    after_order_prod = client.get(f"/api/v1/products/{product_id}").json()
    assert after_order_prod["stock_units"] == initial_stock - qty_first

    # 4. Verificación administrativa (401 sin header, 403 clave errónea, 200 clave válida)
    assert client.get("/api/v1/admin/verify").status_code == 401
    assert (
        client.get(
            "/api/v1/admin/verify", headers={"X-Admin-Key": "clave-invalida"}
        ).status_code
        == 403
    )
    verify_ok = client.get("/api/v1/admin/verify", headers=admin_headers)
    assert verify_ok.status_code == 200
    assert verify_ok.json() == {"authenticated": True}

    # 5. Listar y filtrar pedidos como administrador
    orders_list = client.get(
        f"/api/v1/orders?status=pendiente&search={order['order_code']}",
        headers=admin_headers,
    )
    assert orders_list.status_code == 200
    matched = orders_list.json()["items"]
    assert len(matched) == 1
    assert matched[0]["id"] == order["id"]

    # 6. Actualizar estado del pedido (pendiente -> confirmado -> en_preparacion)
    confirm_resp = client.patch(
        f"/api/v1/orders/{order['id']}",
        headers=admin_headers,
        json={"status": "confirmado"},
    )
    assert confirm_resp.status_code == 200
    assert confirm_resp.json()["status"] == "confirmado"

    prep_resp = client.patch(
        f"/api/v1/orders/{order['id']}",
        headers=admin_headers,
        json={"status": "en_preparacion"},
    )
    assert prep_resp.status_code == 200
    assert prep_resp.json()["status"] == "en_preparacion"

    # 7. Cancelar pedido activo -> debe reponer stock; luego eliminar -> no debe duplicar reposición
    cancel_resp = client.patch(
        f"/api/v1/orders/{order['id']}",
        headers=admin_headers,
        json={"status": "cancelado"},
    )
    assert cancel_resp.status_code == 200
    assert cancel_resp.json()["status"] == "cancelado"

    after_cancel_prod = client.get(f"/api/v1/products/{product_id}").json()
    assert after_cancel_prod["stock_units"] == initial_stock

    del_cancelled = client.delete(
        f"/api/v1/orders/{order['id']}", headers=admin_headers
    )
    assert del_cancelled.status_code == 200
    assert del_cancelled.json() == {"deleted": True, "id": order["id"]}
    assert (
        client.get(f"/api/v1/products/{product_id}").json()["stock_units"]
        == initial_stock
    )

    # 8. Crear un segundo pedido activo y eliminarlo directamente -> debe reponer stock
    second_resp = client.post(
        "/api/v1/orders",
        json={
            "product_id": product_id,
            "customer_name": "Lucía Ramírez Pardo",
            "customer_phone": "3204445566",
            "delivery_address": "Calle 53 # 21-18, Bogotá",
            "quantity": 1,
        },
    )
    assert second_resp.status_code == 201
    second_id = second_resp.json()["id"]
    assert (
        client.get(f"/api/v1/products/{product_id}").json()["stock_units"]
        == initial_stock - 1
    )

    del_active = client.delete(f"/api/v1/orders/{second_id}", headers=admin_headers)
    assert del_active.status_code == 200
    assert (
        client.get(f"/api/v1/products/{product_id}").json()["stock_units"]
        == initial_stock
    )


def test_cors_preflight_headers_for_local_vite_origin(client: TestClient) -> None:
    """Verifica cabeceras CORS preflight (OPTIONS) para http://localhost:5173 y rechazo a origen no autorizado."""
    preflight = client.options(
        "/api/v1/orders",
        headers={
            "Origin": "http://localhost:5173",
            "Access-Control-Request-Method": "POST",
            "Access-Control-Request-Headers": "Content-Type, X-Admin-Key",
        },
    )
    assert preflight.status_code == 200
    assert preflight.headers.get("access-control-allow-origin") == "http://localhost:5173"
    allowed_methods = preflight.headers.get("access-control-allow-methods", "")
    for method in ("GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"):
        assert method in allowed_methods
    allowed_headers = preflight.headers.get("access-control-allow-headers", "").lower()
    assert "content-type" in allowed_headers
    assert "x-admin-key" in allowed_headers

    disallowed = client.options(
        "/api/v1/orders",
        headers={
            "Origin": "https://evil-domain.example",
            "Access-Control-Request-Method": "POST",
        },
    )
    assert disallowed.headers.get("access-control-allow-origin") is None


def test_r1_to_r4_deliverables_svgs_cloud_configs_and_docs() -> None:
    """Aceptación R1–R4: SVGs de cortes, ausencia de secretos reales y completitud documental ACA 1–4."""
    # 1. Los 5 SVGs de cortes deben existir y ser SVGs válidos
    cuts_dir = REPO_ROOT / "frontend" / "public" / "images" / "cuts"
    expected_svgs = (
        "pollo-entero.svg",
        "pechuga.svg",
        "muslos.svg",
        "alas.svg",
        "menudencias.svg",
    )
    for filename in expected_svgs:
        svg_path = cuts_dir / filename
        assert svg_path.is_file(), f"Falta SVG obligatorio: {svg_path}"
        svg_text = svg_path.read_text(encoding="utf-8")
        assert "<svg" in svg_text and "</svg>" in svg_text

    # 2. Configuraciones de entorno y GCP sin secretos reales ni dependencia de Vercel
    config_files = (
        REPO_ROOT / ".env.example",
        REPO_ROOT / "backend" / ".env.example",
        REPO_ROOT / "frontend" / ".env.example",
        REPO_ROOT / ".firebaserc.example",
        REPO_ROOT / "firebase.json",
        REPO_ROOT / "cloudbuild.yaml",
    )
    secret_patterns = (
        r"postgres\.[a-z0-9]{10,}:[^<\s]+@",  # contraseña real en URI Supabase
        r"AIza[0-9A-Za-z\-_]{20,}",  # Google API Key real
        r"sk_live_[0-9A-Za-z]+",
        r"-----BEGIN (RSA |EC |OPENSSH )?PRIVATE KEY-----",
    )
    for cfg in config_files:
        assert cfg.is_file(), f"Falta archivo de configuración: {cfg}"
        content = cfg.read_text(encoding="utf-8")
        for pat in secret_patterns:
            assert not re.search(pat, content), f"Posible secreto detectado en {cfg}"

    firebase_cfg = json.loads((REPO_ROOT / "firebase.json").read_text(encoding="utf-8"))
    assert firebase_cfg["hosting"]["public"] == "frontend/dist"
    assert any(
        rw.get("source") == "**" and rw.get("destination") == "/index.html"
        for rw in firebase_cfg["hosting"]["rewrites"]
    )
    firebaserc_cfg = json.loads(
        (REPO_ROOT / ".firebaserc.example").read_text(encoding="utf-8")
    )
    assert firebaserc_cfg["projects"]["default"] == "tu-proyecto-gcp-aqui"

    cloudbuild_text = (REPO_ROOT / "cloudbuild.yaml").read_text(encoding="utf-8")
    assert "backend/Dockerfile" in cloudbuild_text
    assert "run" in cloudbuild_text and "--set-secrets" in cloudbuild_text
    assert "vercel" not in cloudbuild_text.lower()

    # 3. Activos visuales locales, README y scripts SQL base
    images_dir = REPO_ROOT / "frontend" / "public" / "images"
    assert (images_dir / "brand-mark.svg").is_file(), "Falta isotipo brand-mark.svg"
    assert (images_dir / "hero-avicola.jpg").is_file(), "Falta hero-avicola.jpg"
    expected_photos = (
        "pollo-entero.jpg",
        "pechuga.jpg",
        "muslos.jpg",
        "alas.jpg",
        "menudencias.jpg",
    )
    for filename in expected_photos:
        assert (cuts_dir / filename).is_file(), f"Falta fotografía local: {filename}"

    for base_file in (
        REPO_ROOT / "README.md",
        REPO_ROOT / "database" / "schema.sql",
        REPO_ROOT / "database" / "seed.sql",
    ):
        assert base_file.is_file(), f"Falta archivo base del repositorio: {base_file}"

    readme_text = (REPO_ROOT / "README.md").read_text(encoding="utf-8")
    assert "Cloud Run" in readme_text and "Firebase Hosting" in readme_text
    assert "@cun.edu.co" in readme_text
    assert "allowedPolicyMemberDomains" in readme_text
