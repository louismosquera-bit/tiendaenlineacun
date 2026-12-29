"""Pruebas de pedidos directos, stock atómico, validaciones y máquina de estados."""

from datetime import datetime, timezone
import re

from fastapi.testclient import TestClient


def test_create_order_public_decrements_stock_and_computes_total(
    client: TestClient,
) -> None:
    prod_before = client.get("/api/v1/products/4").json()
    initial_stock = prod_before["stock_units"]
    unit_price = prod_before["price_cop"]

    resp = client.post(
        "/api/v1/orders",
        json={
            "product_id": 4,
            "customer_name": "Ana Milena Torres",
            "customer_phone": "+57 (312) 555-8899",
            "customer_email": "",
            "delivery_address": "Carrera 68 # 24-10 Apto 502, Bogotá",
            "quantity": 3,
            "notes": "Llamar al llegar",
        },
    )
    assert resp.status_code == 201
    order = resp.json()
    current_year = datetime.now(timezone.utc).year
    assert re.fullmatch(rf"PED-{current_year}-\d{{4}}", order["order_code"])
    assert order["customer_phone"] == "+573125558899"
    assert order["customer_email"] == ""
    assert order["unit_price_cop"] == unit_price
    assert order["total_cop"] == unit_price * 3
    assert order["status"] == "pendiente"
    assert order["product_name"] == prod_before["name"]
    assert order["created_at"].endswith("Z")

    prod_after = client.get("/api/v1/products/4").json()
    assert prod_after["stock_units"] == initial_stock - 3


def test_create_order_validation_and_stock_errors(
    client: TestClient, admin_headers: dict[str, str]
) -> None:
    # Teléfono inválido y correo inválido -> 400 VALIDATION_ERROR
    bad_input = client.post(
        "/api/v1/orders",
        json={
            "product_id": 4,
            "customer_name": "Jo",
            "customer_phone": "abc-123",
            "customer_email": "correo-invalido",
            "delivery_address": "Cll 1",
            "quantity": 0,
        },
    )
    assert bad_input.status_code == 400
    assert bad_input.json()["error"]["code"] == "VALIDATION_ERROR"

    # Producto inexistente -> 404 NOT_FOUND
    missing_prod = client.post(
        "/api/v1/orders",
        json={
            "product_id": 99999,
            "customer_name": "Pedro Nel Suárez",
            "customer_phone": "3102223344",
            "delivery_address": "Calle 45 # 12-30, Bogotá",
            "quantity": 1,
        },
    )
    assert missing_prod.status_code == 404

    # Stock insuficiente -> 400 INSUFFICIENT_STOCK
    insufficient = client.post(
        "/api/v1/orders",
        json={
            "product_id": 4,
            "customer_name": "Pedro Nel Suárez",
            "customer_phone": "3102223344",
            "delivery_address": "Calle 45 # 12-30, Bogotá",
            "quantity": 999,
        },
    )
    assert insufficient.status_code == 400
    assert insufficient.json()["error"]["code"] == "INSUFFICIENT_STOCK"

    # Producto no disponible -> 400 PRODUCT_UNAVAILABLE
    client.patch(
        "/api/v1/products/8",
        headers=admin_headers,
        json={"is_available": False},
    )
    unavailable = client.post(
        "/api/v1/orders",
        json={
            "product_id": 8,
            "customer_name": "Pedro Nel Suárez",
            "customer_phone": "3102223344",
            "delivery_address": "Calle 45 # 12-30, Bogotá",
            "quantity": 1,
        },
    )
    assert unavailable.status_code == 400
    assert unavailable.json()["error"]["code"] == "PRODUCT_UNAVAILABLE"


def test_orders_admin_auth_and_state_machine_restock(
    client: TestClient, admin_headers: dict[str, str]
) -> None:
    # Rutas de lectura/mutación de pedidos requieren X-Admin-Key
    assert client.get("/api/v1/orders").status_code == 401
    assert client.get("/api/v1/orders/1").status_code == 401
    assert (
        client.patch(
            "/api/v1/orders/1",
            headers={"X-Admin-Key": "clave-incorrecta"},
            json={"status": "confirmado"},
        ).status_code
        == 403
    )

    # Listado filtrado en admin
    listed = client.get("/api/v1/orders?status=pendiente", headers=admin_headers)
    assert listed.status_code == 200
    assert listed.json()["total"] == 1

    # Crear pedido nuevo sobre producto 6 (stock inicial 22)
    stock_initial = client.get("/api/v1/products/6").json()["stock_units"]
    created = client.post(
        "/api/v1/orders",
        json={
            "product_id": 6,
            "customer_name": "Lucía Fernanda Ruiz",
            "customer_phone": "3112233445",
            "customer_email": "lucia.ruiz@ejemplo.co",
            "delivery_address": "Diagonal 23 # 69-40, Bogotá",
            "quantity": 4,
        },
    ).json()
    order_id = created["id"]
    assert client.get("/api/v1/products/6").json()["stock_units"] == stock_initial - 4

    # Transición válida: pendiente -> confirmado -> cancelado (repone 4 unidades)
    confirmed = client.patch(
        f"/api/v1/orders/{order_id}",
        headers=admin_headers,
        json={"status": "confirmado"},
    )
    assert confirmed.status_code == 200
    assert confirmed.json()["status"] == "confirmado"

    cancelled = client.put(
        f"/api/v1/orders/{order_id}",
        headers=admin_headers,
        json={
            "customer_name": "Lucía Fernanda Ruiz",
            "customer_phone": "3112233445",
            "customer_email": "lucia.ruiz@ejemplo.co",
            "delivery_address": "Diagonal 23 # 69-40, Bogotá",
            "status": "cancelado",
            "notes": "Cliente canceló antes de despacho",
        },
    )
    assert cancelled.status_code == 200
    assert cancelled.json()["status"] == "cancelado"
    assert client.get("/api/v1/products/6").json()["stock_units"] == stock_initial

    # Estado terminal 'cancelado' no permite reabrir -> 400 INVALID_STATUS_TRANSITION
    reopen = client.patch(
        f"/api/v1/orders/{order_id}",
        headers=admin_headers,
        json={"status": "pendiente"},
    )
    assert reopen.status_code == 400
    assert reopen.json()["error"]["code"] == "INVALID_STATUS_TRANSITION"

    # Eliminar pedido ya cancelado NO vuelve a sumar stock
    del_cancelled = client.delete(f"/api/v1/orders/{order_id}", headers=admin_headers)
    assert del_cancelled.status_code == 200
    assert client.get("/api/v1/products/6").json()["stock_units"] == stock_initial

    # Pedido 4 en seed está en estado terminal 'entregado': no permite pasar a 'cancelado'
    invalid_delivered = client.patch(
        "/api/v1/orders/4",
        headers=admin_headers,
        json={"status": "cancelado"},
    )
    assert invalid_delivered.status_code == 400
    assert invalid_delivered.json()["error"]["code"] == "INVALID_STATUS_TRANSITION"

    # Crear otro pedido activo y eliminarlo directamente -> repone stock atómicamente
    active_order = client.post(
        "/api/v1/orders",
        json={
            "product_id": 6,
            "customer_name": "Andrés Felipe Mora",
            "customer_phone": "3184455667",
            "delivery_address": "Calle 127 # 45-12, Bogotá",
            "quantity": 2,
        },
    ).json()
    assert client.get("/api/v1/products/6").json()["stock_units"] == stock_initial - 2

    del_active = client.delete(
        f"/api/v1/orders/{active_order['id']}", headers=admin_headers
    )
    assert del_active.status_code == 200
    assert client.get("/api/v1/products/6").json()["stock_units"] == stock_initial
