"""Pruebas CRUD, filtros de catálogo y validaciones de seguridad para /api/v1/products."""

from fastapi.testclient import TestClient


def test_list_products_filters_and_pagination(
    client: TestClient, admin_headers: dict[str, str]
) -> None:
    # Por defecto devuelve los 8 productos semilla activos
    resp = client.get("/api/v1/products")
    assert resp.status_code == 200
    body = resp.json()
    assert body["total"] == 8
    assert body["page"] == 1
    assert body["page_size"] == 20

    # Crear producto sin stock pero disponible=True y otro no disponible=False
    zero_stock = client.post(
        "/api/v1/products",
        headers=admin_headers,
        json={
            "category_id": 2,
            "name": "Suprema de Pollo Agotada",
            "cut_type": "Pechuga",
            "unit_label": "Bandeja 500 g",
            "weight_grams": 500,
            "price_cop": 15900,
            "stock_units": 0,
            "is_available": True,
            "image_url": "/images/cuts/pechuga.svg",
        },
    )
    assert zero_stock.status_code == 201

    inactive_prod = client.post(
        "/api/v1/products",
        headers=admin_headers,
        json={
            "category_id": 2,
            "name": "Producto Oculto Temporal",
            "cut_type": "Cortes Especiales",
            "unit_label": "Paquete 1 kg",
            "weight_grams": 1000,
            "price_cop": 24000,
            "stock_units": 10,
            "is_available": False,
            "image_url": "",
        },
    )
    assert inactive_prod.status_code == 201

    # Catálogo por defecto incluye stock=0 (para badge "Agotado"), excluye is_available=False
    default_list = client.get("/api/v1/products")
    assert default_list.status_code == 200
    assert default_list.json()["total"] == 9

    # available_only=true exige stock_units > 0
    avail_list = client.get("/api/v1/products?available_only=true")
    assert avail_list.status_code == 200
    assert avail_list.json()["total"] == 8

    # include_inactive=true incluye también is_available=False (admin)
    admin_list = client.get("/api/v1/products?include_inactive=true")
    assert admin_list.status_code == 200
    assert admin_list.json()["total"] == 10

    # Si una categoría se desactiva, sus productos salen del catálogo público
    cat_patch = client.patch(
        "/api/v1/categories/5",
        headers=admin_headers,
        json={"is_active": False},
    )
    assert cat_patch.status_code == 200
    after_cat_disable = client.get("/api/v1/products")
    assert after_cat_disable.json()["total"] == 8

    # Búsqueda y filtro por cut_type
    search_resp = client.get("/api/v1/products?search=campesino&cut_type=Entero")
    assert search_resp.status_code == 200
    assert search_resp.json()["total"] == 1
    assert search_resp.json()["items"][0]["category_name"] == "Pollo Entero"


def test_product_crud_and_validations(
    client: TestClient, admin_headers: dict[str, str]
) -> None:
    # Rechazar esquemas peligrosos en image_url y valores fuera de CutType -> 400
    bad_img = client.post(
        "/api/v1/products",
        headers=admin_headers,
        json={
            "category_id": 1,
            "name": "Corte XSS",
            "cut_type": "Entero",
            "unit_label": "Unidad",
            "weight_grams": 1000,
            "price_cop": 15000,
            "stock_units": 5,
            "image_url": "javascript:alert(1)",
        },
    )
    assert bad_img.status_code == 400
    assert bad_img.json()["error"]["code"] == "VALIDATION_ERROR"

    bad_cut = client.post(
        "/api/v1/products",
        headers=admin_headers,
        json={
            "category_id": 1,
            "name": "Corte Inválido",
            "cut_type": "Res",
            "unit_label": "Unidad",
            "weight_grams": 1000,
            "price_cop": 15000,
            "stock_units": 5,
        },
    )
    assert bad_cut.status_code == 400
    assert bad_cut.json()["error"]["code"] == "VALIDATION_ERROR"

    # Categoría inexistente -> 400 INVALID_CATEGORY
    bad_cat = client.post(
        "/api/v1/products",
        headers=admin_headers,
        json={
            "category_id": 9999,
            "name": "Corte Sin Categoría",
            "cut_type": "Entero",
            "unit_label": "Unidad",
            "weight_grams": 1000,
            "price_cop": 15000,
            "stock_units": 5,
        },
    )
    assert bad_cat.status_code == 400
    assert bad_cat.json()["error"]["code"] == "INVALID_CATEGORY"

    # Crear, reemplazar (PUT), actualizar (PATCH) y eliminar (DELETE)
    created = client.post(
        "/api/v1/products",
        headers=admin_headers,
        json={
            "category_id": 3,
            "name": "Colombina de Pollo BBQ",
            "cut_type": "Cortes Especiales",
            "unit_label": "Bandeja 600 g",
            "weight_grams": 600,
            "price_cop": 16200,
            "stock_units": 12,
            "is_available": True,
            "image_url": "https://cdn.ejemplo.co/pollo/colombina.png",
        },
    )
    assert created.status_code == 201
    prod_id = created.json()["id"]

    put_resp = client.put(
        f"/api/v1/products/{prod_id}",
        headers=admin_headers,
        json={
            "category_id": 3,
            "name": "Colombina de Pollo Especial",
            "slug": "colombina-pollo-especial",
            "description": "Corte especial para freidora.",
            "cut_type": "Cortes Especiales",
            "unit_label": "Bandeja 650 g",
            "weight_grams": 650,
            "price_cop": 17500,
            "stock_units": 20,
            "is_available": True,
            "image_url": "/images/cuts/muslos.svg",
        },
    )
    assert put_resp.status_code == 200
    assert put_resp.json()["price_cop"] == 17500

    patch_resp = client.patch(
        f"/api/v1/products/{prod_id}",
        headers=admin_headers,
        json={"stock_units": 15},
    )
    assert patch_resp.status_code == 200
    assert patch_resp.json()["stock_units"] == 15
    assert patch_resp.json()["name"] == "Colombina de Pollo Especial"

    del_resp = client.delete(f"/api/v1/products/{prod_id}", headers=admin_headers)
    assert del_resp.status_code == 200
    assert del_resp.json() == {"deleted": True, "id": prod_id}

    # Borrar producto con pedidos asociados -> 400 PRODUCT_IN_USE
    in_use = client.delete("/api/v1/products/4", headers=admin_headers)
    assert in_use.status_code == 400
    assert in_use.json()["error"]["code"] == "PRODUCT_IN_USE"
