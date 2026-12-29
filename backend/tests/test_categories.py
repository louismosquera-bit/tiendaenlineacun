"""Pruebas CRUD, validaciones y errores estructurados para /api/v1/categories."""

from fastapi.testclient import TestClient


def test_list_and_get_categories_public(client: TestClient) -> None:
    response = client.get("/api/v1/categories")
    assert response.status_code == 200
    body = response.json()
    assert body["total"] == 5
    assert len(body["items"]) == 5
    first = body["items"][0]
    assert first["name"] == "Pollo Entero"
    assert first["created_at"].endswith("Z")

    detail = client.get(f"/api/v1/categories/{first['id']}")
    assert detail.status_code == 200
    assert detail.json()["slug"] == "pollo-entero"

    missing = client.get("/api/v1/categories/99999")
    assert missing.status_code == 404
    assert missing.json()["error"]["code"] == "NOT_FOUND"


def test_category_crud_and_active_filter(
    client: TestClient, admin_headers: dict[str, str]
) -> None:
    # Sin X-Admin-Key -> 401
    unauth = client.post(
        "/api/v1/categories",
        json={"name": "Marinados Artesanales"},
    )
    assert unauth.status_code == 401

    # Crear categoría con slug automático
    created_resp = client.post(
        "/api/v1/categories",
        headers=admin_headers,
        json={
            "name": "Marinados Artesanales",
            "description": "Cortes adobados listos para asar.",
            "is_active": False,
        },
    )
    assert created_resp.status_code == 201
    created = created_resp.json()
    assert created["slug"] == "marinados-artesanales"
    assert created["is_active"] is False

    # Filtro active_only=true excluye la inactiva
    active_resp = client.get("/api/v1/categories?active_only=true")
    assert active_resp.status_code == 200
    assert active_resp.json()["total"] == 5

    # PUT reemplazo completo
    put_resp = client.put(
        f"/api/v1/categories/{created['id']}",
        headers=admin_headers,
        json={
            "name": "Cortes Especiales del Chef",
            "slug": "cortes-especiales-chef",
            "description": "Selección premium.",
            "is_active": True,
        },
    )
    assert put_resp.status_code == 200
    assert put_resp.json()["is_active"] is True
    assert put_resp.json()["slug"] == "cortes-especiales-chef"

    # PATCH parcial
    patch_resp = client.patch(
        f"/api/v1/categories/{created['id']}",
        headers=admin_headers,
        json={"description": "Descripción actualizada"},
    )
    assert patch_resp.status_code == 200
    assert patch_resp.json()["name"] == "Cortes Especiales del Chef"
    assert patch_resp.json()["description"] == "Descripción actualizada"

    # DELETE categoría sin productos -> 200
    delete_resp = client.delete(
        f"/api/v1/categories/{created['id']}",
        headers=admin_headers,
    )
    assert delete_resp.status_code == 200
    assert delete_resp.json() == {"deleted": True, "id": created["id"]}


def test_category_duplicate_and_in_use_constraints(
    client: TestClient, admin_headers: dict[str, str]
) -> None:
    # Duplicado -> 400 DUPLICATE_CATEGORY
    dup_resp = client.post(
        "/api/v1/categories",
        headers=admin_headers,
        json={"name": "Pollo Entero"},
    )
    assert dup_resp.status_code == 400
    assert dup_resp.json()["error"]["code"] == "DUPLICATE_CATEGORY"

    # Error de validación Pydantic debe ser 400 VALIDATION_ERROR (no 422)
    val_resp = client.post(
        "/api/v1/categories",
        headers=admin_headers,
        json={"name": "A"},
    )
    assert val_resp.status_code == 400
    assert val_resp.json()["error"]["code"] == "VALIDATION_ERROR"
    assert len(val_resp.json()["error"]["details"]) >= 1

    # Borrar categoría con productos asociados -> 400 CATEGORY_IN_USE
    in_use_resp = client.delete("/api/v1/categories/1", headers=admin_headers)
    assert in_use_resp.status_code == 400
    assert in_use_resp.json()["error"]["code"] == "CATEGORY_IN_USE"
