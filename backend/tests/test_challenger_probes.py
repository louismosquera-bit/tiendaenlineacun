"""Pruebas adversariales Gate 2: concurrencia, máquina de estados, seguridad/límites y estática."""

from collections.abc import Generator
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
import re
import threading

from fastapi.testclient import TestClient
import pytest
from sqlalchemy.orm import Session, sessionmaker

from app.config import Settings, get_settings
from app.database import create_db_engine, get_db, init_db
from app.main import create_app
from app.seed_data import seed_db
from tests.conftest import TEST_ADMIN_KEY

REPO_ROOT = Path(__file__).resolve().parents[2]


def _make_isolated_file_app(
    tmp_path: Path, db_name: str = "challenger_race.db"
) -> tuple[object, object]:
    """Crea una instancia aislada de FastAPI sobre SQLite en archivo para pruebas multihilo."""
    db_file = tmp_path / db_name
    settings = Settings(
        _env_file=None,  # type: ignore[call-arg]
        environment="test",
        admin_api_key=TEST_ADMIN_KEY,
        database_url=f"sqlite:///{db_file.as_posix()}",
        cors_origins="http://localhost:5173",
    )
    engine = create_db_engine(settings.database_url)
    init_db(bind_engine=engine)
    session_factory = sessionmaker(
        autocommit=False,
        autoflush=False,
        bind=engine,
        expire_on_commit=False,
    )
    with session_factory() as db:
        seed_db(db)

    app = create_app(custom_settings=settings)

    def _override_get_db() -> Generator[Session, None, None]:
        db = session_factory()
        try:
            yield db
        finally:
            db.close()

    app.dependency_overrides[get_db] = _override_get_db
    app.dependency_overrides[get_settings] = lambda: settings
    return app, engine


# -----------------------------------------------------------------------------
# 1. Probe de Concurrencia / Race Condition en creación de pedidos
# -----------------------------------------------------------------------------


def test_probe1_concurrent_orders_on_file_sqlite_prevent_overselling(
    tmp_path: Path,
) -> None:
    """Dos hilos simultáneos pidiendo 2 unidades cuando stock=2: máximo 1 (201) y el otro 400 INSUFFICIENT_STOCK."""
    app, engine = _make_isolated_file_app(tmp_path, "race_orders_2.db")
    try:
        with TestClient(app, raise_server_exceptions=False) as setup_client:  # type: ignore[arg-type]
            prod_resp = setup_client.post(
                "/api/v1/products",
                headers={"X-Admin-Key": TEST_ADMIN_KEY},
                json={
                    "category_id": 1,
                    "name": "Pollo Concurrencia Probe",
                    "cut_type": "Entero",
                    "unit_label": "Unidad 1.5 kg",
                    "weight_grams": 1500,
                    "price_cop": 19500,
                    "stock_units": 2,
                    "is_available": True,
                },
            )
            assert prod_resp.status_code == 201
            product_id = prod_resp.json()["id"]

        barrier = threading.Barrier(2)

        def _submit_order(idx: int) -> tuple[int, dict[str, object]]:
            with TestClient(app, raise_server_exceptions=False) as thread_client:  # type: ignore[arg-type]
                barrier.wait(timeout=5)
                resp = thread_client.post(
                    "/api/v1/orders",
                    json={
                        "product_id": product_id,
                        "customer_name": f"Cliente Concurrente {idx}",
                        "customer_phone": "3104567890",
                        "delivery_address": "Calle 100 # 15-20, Bogotá",
                        "quantity": 2,
                    },
                )
                return resp.status_code, resp.json()

        with ThreadPoolExecutor(max_workers=2) as executor:
            results = list(executor.map(_submit_order, range(2)))

        statuses = sorted(status_code for status_code, _ in results)
        assert statuses == [201, 400], f"Se esperaba [201, 400], se obtuvo {results}"

        failed_payloads = [body for code, body in results if code == 400]
        assert len(failed_payloads) == 1
        assert failed_payloads[0]["error"]["code"] == "INSUFFICIENT_STOCK"  # type: ignore[index]

        with TestClient(app, raise_server_exceptions=False) as verify_client:  # type: ignore[arg-type]
            product_after = verify_client.get(f"/api/v1/products/{product_id}").json()
            assert product_after["stock_units"] == 0
            assert product_after["stock_units"] >= 0
    finally:
        engine.dispose()  # type: ignore[attr-defined]


def test_probe1b_high_contention_eight_threads_never_oversell(tmp_path: Path) -> None:
    """Ocho hilos pidiendo 2 unidades cuando stock=3: exactamente 1 (201), 7 (400 INSUFFICIENT_STOCK), stock=1."""
    app, engine = _make_isolated_file_app(tmp_path, "race_orders_8.db")
    try:
        with TestClient(app, raise_server_exceptions=False) as setup_client:  # type: ignore[arg-type]
            prod_resp = setup_client.post(
                "/api/v1/products",
                headers={"X-Admin-Key": TEST_ADMIN_KEY},
                json={
                    "category_id": 1,
                    "name": "Pollo Alta Contención 8T",
                    "cut_type": "Entero",
                    "unit_label": "Unidad 1.5 kg",
                    "weight_grams": 1500,
                    "price_cop": 19500,
                    "stock_units": 3,
                    "is_available": True,
                },
            )
            assert prod_resp.status_code == 201
            product_id = prod_resp.json()["id"]

        barrier = threading.Barrier(8)

        def _submit_order(idx: int) -> tuple[int, str]:
            with TestClient(app, raise_server_exceptions=False) as thread_client:  # type: ignore[arg-type]
                barrier.wait(timeout=5)
                resp = thread_client.post(
                    "/api/v1/orders",
                    json={
                        "product_id": product_id,
                        "customer_name": f"Cliente Stress {idx}",
                        "customer_phone": "3104567890",
                        "delivery_address": "Carrera 7 # 45-10, Bogotá",
                        "quantity": 2,
                    },
                )
                body = resp.json()
                code = body["error"]["code"] if resp.status_code != 201 else "CREATED"
                return resp.status_code, code

        with ThreadPoolExecutor(max_workers=8) as executor:
            results = list(executor.map(_submit_order, range(8)))

        created_count = sum(1 for status_code, _ in results if status_code == 201)
        insufficient_count = sum(
            1
            for status_code, err_code in results
            if status_code == 400 and err_code == "INSUFFICIENT_STOCK"
        )
        assert created_count == 1, f"Se esperaba exactamente 1 creación: {results}"
        assert insufficient_count == 7, f"Se esperaban 7 INSUFFICIENT_STOCK: {results}"

        with TestClient(app, raise_server_exceptions=False) as verify_client:  # type: ignore[arg-type]
            product_after = verify_client.get(f"/api/v1/products/{product_id}").json()
            assert product_after["stock_units"] == 1
    finally:
        engine.dispose()  # type: ignore[attr-defined]


# -----------------------------------------------------------------------------
# 2. Probe de Máquina de Estados y Abuso de Reposición de Stock
# -----------------------------------------------------------------------------


def test_probe2_state_machine_terminal_states_and_no_double_restock(
    client: TestClient,
    admin_headers: dict[str, str],
) -> None:
    """Verifica transiciones prohibidas (entregado->cancelado, cancelado->confirmado) y sin doble reposición."""
    product = client.get("/api/v1/products/4").json()
    initial_stock = product["stock_units"]
    assert initial_stock >= 6

    # Caso A: pedido entregado -> intento de cancelación debe fallar con 400 y no alterar stock
    order_a = client.post(
        "/api/v1/orders",
        json={
            "product_id": 4,
            "customer_name": "Cliente Entregado",
            "customer_phone": "3104567890",
            "delivery_address": "Calle 85 # 14-32, Bogotá",
            "quantity": 2,
        },
    ).json()
    assert client.get("/api/v1/products/4").json()["stock_units"] == initial_stock - 2

    deliver_resp = client.patch(
        f"/api/v1/orders/{order_a['id']}",
        headers=admin_headers,
        json={"status": "entregado"},
    )
    assert deliver_resp.status_code == 200

    entregado_to_cancel = client.patch(
        f"/api/v1/orders/{order_a['id']}",
        headers=admin_headers,
        json={"status": "cancelado"},
    )
    assert entregado_to_cancel.status_code == 400
    assert entregado_to_cancel.json()["error"]["code"] == "INVALID_STATUS_TRANSITION"
    assert client.get("/api/v1/products/4").json()["stock_units"] == initial_stock - 2

    # Eliminar un pedido ya entregado NO debe reponer stock
    del_delivered = client.delete(
        f"/api/v1/orders/{order_a['id']}",
        headers=admin_headers,
    )
    assert del_delivered.status_code == 200
    assert client.get("/api/v1/products/4").json()["stock_units"] == initial_stock - 2

    # Caso B: pedido cancelado -> prohibido reabrir (cancelado -> confirmado), doble cancelación y delete sin doble restock
    stock_before_b = initial_stock - 2
    order_b = client.post(
        "/api/v1/orders",
        json={
            "product_id": 4,
            "customer_name": "Cliente Cancelado",
            "customer_phone": "3157891234",
            "delivery_address": "Calle 116 # 19-25, Bogotá",
            "quantity": 3,
        },
    ).json()
    assert client.get("/api/v1/products/4").json()["stock_units"] == stock_before_b - 3

    first_cancel = client.patch(
        f"/api/v1/orders/{order_b['id']}",
        headers=admin_headers,
        json={"status": "cancelado"},
    )
    assert first_cancel.status_code == 200
    assert client.get("/api/v1/products/4").json()["stock_units"] == stock_before_b

    # cancelado -> confirmado debe fallar con 400 INVALID_STATUS_TRANSITION
    reopen_resp = client.patch(
        f"/api/v1/orders/{order_b['id']}",
        headers=admin_headers,
        json={"status": "confirmado"},
    )
    assert reopen_resp.status_code == 400
    assert reopen_resp.json()["error"]["code"] == "INVALID_STATUS_TRANSITION"
    assert client.get("/api/v1/products/4").json()["stock_units"] == stock_before_b

    # Doble cancelación vía PATCH y vía PUT no deben volver a sumar stock
    double_cancel_patch = client.patch(
        f"/api/v1/orders/{order_b['id']}",
        headers=admin_headers,
        json={"status": "cancelado"},
    )
    assert double_cancel_patch.status_code == 200
    assert client.get("/api/v1/products/4").json()["stock_units"] == stock_before_b

    double_cancel_put = client.put(
        f"/api/v1/orders/{order_b['id']}",
        headers=admin_headers,
        json={
            "customer_name": "Cliente Cancelado",
            "customer_phone": "3157891234",
            "customer_email": "",
            "delivery_address": "Calle 116 # 19-25, Bogotá",
            "status": "cancelado",
            "notes": "Reintento PUT",
        },
    )
    assert double_cancel_put.status_code == 200
    assert client.get("/api/v1/products/4").json()["stock_units"] == stock_before_b

    # Eliminar pedido ya cancelado NO debe volver a sumar stock
    del_canceled = client.delete(
        f"/api/v1/orders/{order_b['id']}",
        headers=admin_headers,
    )
    assert del_canceled.status_code == 200
    assert client.get("/api/v1/products/4").json()["stock_units"] == stock_before_b


def test_probe2b_concurrent_cancel_must_not_double_restock(tmp_path: Path) -> None:
    """REGRESIÓN P1: PATCH concurrentes a 'cancelado' sobre el mismo pedido activo no deben duplicar reposición."""
    app, engine = _make_isolated_file_app(tmp_path, "race_cancel.db")
    try:
        for attempt in range(5):
            with TestClient(app, raise_server_exceptions=False) as setup_client:  # type: ignore[arg-type]
                prod = setup_client.post(
                    "/api/v1/products",
                    headers={"X-Admin-Key": TEST_ADMIN_KEY},
                    json={
                        "category_id": 1,
                        "name": f"Pollo Cancel Race {attempt}",
                        "cut_type": "Entero",
                        "unit_label": "Unidad",
                        "weight_grams": 1000,
                        "price_cop": 10000,
                        "stock_units": 10,
                    },
                ).json()
                order = setup_client.post(
                    "/api/v1/orders",
                    json={
                        "product_id": prod["id"],
                        "customer_name": "Ana Cancelación",
                        "customer_phone": "3101234567",
                        "delivery_address": "Calle 10 # 20-30, Bogotá",
                        "quantity": 3,
                    },
                ).json()
                pid, oid = prod["id"], order["id"]
                assert setup_client.get(f"/api/v1/products/{pid}").json()["stock_units"] == 7

            barrier = threading.Barrier(2)

            def _cancel_order(_: int, target_oid: int = oid) -> int:
                with TestClient(app, raise_server_exceptions=False) as thread_client:  # type: ignore[arg-type]
                    barrier.wait(timeout=5)
                    resp = thread_client.patch(
                        f"/api/v1/orders/{target_oid}",
                        headers={"X-Admin-Key": TEST_ADMIN_KEY},
                        json={"status": "cancelado"},
                    )
                    return resp.status_code

            with ThreadPoolExecutor(max_workers=2) as executor:
                list(executor.map(_cancel_order, range(2)))

            with TestClient(app, raise_server_exceptions=False) as verify_client:  # type: ignore[arg-type]
                final_stock = verify_client.get(f"/api/v1/products/{pid}").json()["stock_units"]
                assert final_stock == 10, (
                    f"Doble reposición detectada al cancelar concurrentemente (intento {attempt}): "
                    f"stock={final_stock} (esperado 10)"
                )
    finally:
        engine.dispose()  # type: ignore[attr-defined]


def test_probe2c_concurrent_delete_must_not_double_restock(tmp_path: Path) -> None:
    """REGRESIÓN P1: DELETE concurrentes sobre el mismo pedido activo no deben duplicar reposición."""
    app, engine = _make_isolated_file_app(tmp_path, "race_delete.db")
    try:
        for attempt in range(5):
            with TestClient(app, raise_server_exceptions=False) as setup_client:  # type: ignore[arg-type]
                prod = setup_client.post(
                    "/api/v1/products",
                    headers={"X-Admin-Key": TEST_ADMIN_KEY},
                    json={
                        "category_id": 1,
                        "name": f"Pollo Delete Race {attempt}",
                        "cut_type": "Entero",
                        "unit_label": "Unidad",
                        "weight_grams": 1000,
                        "price_cop": 10000,
                        "stock_units": 10,
                    },
                ).json()
                order = setup_client.post(
                    "/api/v1/orders",
                    json={
                        "product_id": prod["id"],
                        "customer_name": "Ana Eliminación",
                        "customer_phone": "3101234567",
                        "delivery_address": "Calle 10 # 20-30, Bogotá",
                        "quantity": 4,
                    },
                ).json()
                pid, oid = prod["id"], order["id"]
                assert setup_client.get(f"/api/v1/products/{pid}").json()["stock_units"] == 6

            barrier = threading.Barrier(2)

            def _delete_order(_: int, target_oid: int = oid) -> int:
                with TestClient(app, raise_server_exceptions=False) as thread_client:  # type: ignore[arg-type]
                    barrier.wait(timeout=5)
                    resp = thread_client.delete(
                        f"/api/v1/orders/{target_oid}",
                        headers={"X-Admin-Key": TEST_ADMIN_KEY},
                    )
                    return resp.status_code

            with ThreadPoolExecutor(max_workers=2) as executor:
                list(executor.map(_delete_order, range(2)))

            with TestClient(app, raise_server_exceptions=False) as verify_client:  # type: ignore[arg-type]
                final_stock = verify_client.get(f"/api/v1/products/{pid}").json()["stock_units"]
                assert final_stock == 10, (
                    f"Doble reposición detectada al eliminar concurrentemente (intento {attempt}): "
                    f"stock={final_stock} (esperado 10)"
                )
    finally:
        engine.dispose()  # type: ignore[attr-defined]


# -----------------------------------------------------------------------------
# 3. Probes de Seguridad y Límites de Validación
# -----------------------------------------------------------------------------


@pytest.mark.parametrize(
    "xss_url",
    [
        "javascript:alert(1)",
        "JAVASCRIPT:alert(document.cookie)",
        "data:text/html,<script>alert(1)</script>",
        "vbscript:msgbox(1)",
        "/images/../etc/passwd",
        "http://",
        "//evil.example/payload.png",
    ],
)
def test_probe3_image_url_rejects_xss_and_unsafe_schemes(
    client: TestClient,
    admin_headers: dict[str, str],
    xss_url: str,
) -> None:
    """Payloads XSS o esquemas inseguros en image_url deben retornar 400 VALIDATION_ERROR."""
    resp = client.post(
        "/api/v1/products",
        headers=admin_headers,
        json={
            "category_id": 1,
            "name": "Producto URL Insegura",
            "cut_type": "Entero",
            "unit_label": "Unidad",
            "weight_grams": 1000,
            "price_cop": 15000,
            "stock_units": 5,
            "image_url": xss_url,
        },
    )
    assert resp.status_code == 400
    assert resp.json()["error"]["code"] == "VALIDATION_ERROR"


def test_probe3_phone_boundaries_validation(client: TestClient) -> None:
    """Límites de teléfono: '+57 310-456-7890' válido; corto, no-dígito o >20 chars -> 400 VALIDATION_ERROR."""
    ok_resp = client.post(
        "/api/v1/orders",
        json={
            "product_id": 1,
            "customer_name": "Cliente Teléfono Válido",
            "customer_phone": "+57 310-456-7890",
            "delivery_address": "Calle 85 # 14-32, Bogotá",
            "quantity": 1,
        },
    )
    assert ok_resp.status_code == 201
    assert ok_resp.json()["customer_phone"] == "+573104567890"

    invalid_phones = [
        "123456",                  # 6 dígitos (<7)
        "abc1234567",              # caracteres no numéricos
        "123456789012345678901",   # >20 caracteres crudos
        "+57 (310) 456-7890-12",   # >20 caracteres crudos
        "1234567890123456",        # 16 dígitos (>15)
    ]
    for bad_phone in invalid_phones:
        bad_resp = client.post(
            "/api/v1/orders",
            json={
                "product_id": 1,
                "customer_name": "Cliente Teléfono Inválido",
                "customer_phone": bad_phone,
                "delivery_address": "Calle 85 # 14-32, Bogotá",
                "quantity": 1,
            },
        )
        assert bad_resp.status_code == 400, f"Debió rechazar '{bad_phone}'"
        assert bad_resp.json()["error"]["code"] == "VALIDATION_ERROR"


def test_probe3_order_creation_ignores_client_spoofed_price_total_and_status(
    client: TestClient,
) -> None:
    """El servidor ignora unit_price_cop, total_cop, status y order_code enviados por el cliente."""
    product = client.get("/api/v1/products/1").json()
    expected_unit_price = product["price_cop"]
    qty = 2

    resp = client.post(
        "/api/v1/orders",
        json={
            "product_id": 1,
            "customer_name": "Cliente Spoof Test",
            "customer_phone": "3104567890",
            "delivery_address": "Carrera 15 # 82-40, Bogotá",
            "quantity": qty,
            "unit_price_cop": 1,
            "total_cop": 1,
            "status": "entregado",
            "order_code": "PED-SPOOF-9999",
        },
    )
    assert resp.status_code == 201
    created = resp.json()
    assert created["unit_price_cop"] == expected_unit_price
    assert created["total_cop"] == expected_unit_price * qty
    assert created["status"] == "pendiente"
    assert created["order_code"].startswith("PED-")
    assert created["order_code"] != "PED-SPOOF-9999"


@pytest.mark.parametrize("empty_key", [None, "", "   "])
def test_probe3_production_fail_closed_when_admin_key_empty(
    empty_key: str | None,
) -> None:
    """Settings y create_app() en ENVIRONMENT=production con ADMIN_API_KEY vacío fallan cerrado (RuntimeError)."""
    with pytest.raises(RuntimeError, match="ADMIN_API_KEY"):
        Settings(
            _env_file=None,  # type: ignore[call-arg]
            environment="production",
            admin_api_key=empty_key,
            database_url="sqlite:///./unused.db",
        )

    bypassed = Settings(
        _env_file=None,  # type: ignore[call-arg]
        environment="production",
        admin_api_key="temporary-valid-key",
        database_url="sqlite:///./unused.db",
        cors_origins="https://app.example",
        port=8080,
    )
    bypassed.admin_api_key = empty_key
    with pytest.raises(RuntimeError, match="ADMIN_API_KEY"):
        create_app(custom_settings=bypassed)


def test_probe3_admin_auth_401_missing_vs_403_wrong_across_protected_routes(
    client: TestClient,
) -> None:
    """Todas las rutas protegidas retornan 401 si falta/vacía X-Admin-Key y 403 si es incorrecta."""
    protected_calls = [
        ("GET", "/api/v1/admin/verify", None),
        ("POST", "/api/v1/categories", {"name": "Nueva"}),
        ("PUT", "/api/v1/categories/1", {"name": "Editada"}),
        ("PATCH", "/api/v1/categories/1", {"name": "Parcial"}),
        ("DELETE", "/api/v1/categories/1", None),
        (
            "POST",
            "/api/v1/products",
            {
                "category_id": 1,
                "name": "Nuevo Corte",
                "cut_type": "Entero",
                "unit_label": "Unidad",
                "weight_grams": 1000,
                "price_cop": 10000,
                "stock_units": 1,
            },
        ),
        (
            "PUT",
            "/api/v1/products/1",
            {
                "category_id": 1,
                "name": "Reemplazo",
                "cut_type": "Entero",
                "unit_label": "Unidad",
                "weight_grams": 1000,
                "price_cop": 10000,
                "stock_units": 1,
            },
        ),
        ("PATCH", "/api/v1/products/1", {"price_cop": 12000}),
        ("DELETE", "/api/v1/products/1", None),
        ("GET", "/api/v1/orders", None),
        ("GET", "/api/v1/orders/1", None),
        (
            "PUT",
            "/api/v1/orders/1",
            {
                "customer_name": "Cliente Uno",
                "customer_phone": "3104567890",
                "delivery_address": "Calle 10 # 20-30",
                "status": "pendiente",
            },
        ),
        ("PATCH", "/api/v1/orders/1", {"notes": "Cambio"}),
        ("DELETE", "/api/v1/orders/1", None),
    ]

    for method, path, body in protected_calls:
        missing_resp = client.request(method, path, json=body)
        assert missing_resp.status_code == 401, f"{method} {path} sin header -> {missing_resp.status_code}"
        assert missing_resp.json()["error"]["code"] == "UNAUTHORIZED"

        blank_resp = client.request(method, path, headers={"X-Admin-Key": "   "}, json=body)
        assert blank_resp.status_code == 401, f"{method} {path} header vacío -> {blank_resp.status_code}"
        assert blank_resp.json()["error"]["code"] == "UNAUTHORIZED"

        wrong_resp = client.request(method, path, headers={"X-Admin-Key": "clave-incorrecta"}, json=body)
        assert wrong_resp.status_code == 403, f"{method} {path} clave errónea -> {wrong_resp.status_code}"
        assert wrong_resp.json()["error"]["code"] == "FORBIDDEN"


def test_probe3b_non_alphanumeric_name_without_slug_returns_400_not_500(
    tmp_path: Path,
) -> None:
    """REGRESIÓN P2: Nombre sin caracteres alfanuméricos ('!!!') con slug omitido debe devolver 400, nunca 500."""
    app, engine = _make_isolated_file_app(tmp_path, "slug_validation.db")
    try:
        with TestClient(app, raise_server_exceptions=False) as c:  # type: ignore[arg-type]
            cat_resp = c.post(
                "/api/v1/categories",
                headers={"X-Admin-Key": TEST_ADMIN_KEY},
                json={"name": "!!!"},
            )
            assert cat_resp.status_code == 400, (
                f"POST /categories con name='!!!' devolvió {cat_resp.status_code}: {cat_resp.text}"
            )

            prod_resp = c.post(
                "/api/v1/products",
                headers={"X-Admin-Key": TEST_ADMIN_KEY},
                json={
                    "category_id": 1,
                    "name": "---",
                    "cut_type": "Entero",
                    "unit_label": "Unidad",
                    "weight_grams": 1000,
                    "price_cop": 10000,
                    "stock_units": 2,
                },
            )
            assert prod_resp.status_code == 400, (
                f"POST /products con name='---' devolvió {prod_resp.status_code}: {prod_resp.text}"
            )
    finally:
        engine.dispose()  # type: ignore[attr-defined]


# -----------------------------------------------------------------------------
# 4. Probe Estático de SQL y Configuración Cloud/Env
# -----------------------------------------------------------------------------


def test_probe4_seed_sql_ends_with_setval_for_all_three_tables() -> None:
    """database/seed.sql debe finalizar sincronizando secuencias IDENTITY de categorias, productos y pedidos."""
    seed_sql = (REPO_ROOT / "database" / "seed.sql").read_text(encoding="utf-8")
    tail_lines = [line.strip() for line in seed_sql.strip().splitlines()[-5:] if line.strip()]
    tail_text = "\n".join(tail_lines)

    for table in ("categorias", "productos", "pedidos"):
        pattern = (
            rf"SELECT\s+setval\(pg_get_serial_sequence\('{table}',\s*'id'\),\s*"
            rf"COALESCE\(\(SELECT\s+MAX\(id\)\s+FROM\s+{table}\),\s*1\)\);"
        )
        assert re.search(pattern, tail_text, flags=re.IGNORECASE), (
            f"Falta sincronización final setval(pg_get_serial_sequence(...)) para '{table}' en database/seed.sql"
        )


def test_probe4_configs_have_no_hardcoded_secrets_or_vercel_references() -> None:
    """Escanea plantillas .env.example y archivos de despliegue Cloud Run/Firebase contra secretos reales o Vercel."""
    target_files = [
        REPO_ROOT / ".env.example",
        REPO_ROOT / "backend" / ".env.example",
        REPO_ROOT / "frontend" / ".env.example",
        REPO_ROOT / ".firebaserc.example",
        REPO_ROOT / "firebase.json",
        REPO_ROOT / "cloudbuild.yaml",
        REPO_ROOT / "backend" / "Dockerfile",
    ]

    forbidden_secret_patterns = [
        r"postgres\.[a-z0-9]{10,}:[^<\s]+@",
        r"AIza[0-9A-Za-z\-_]{20,}",
        r"sk_live_[0-9A-Za-z]+",
        r"pk_live_[0-9A-Za-z]+",
        r"ghp_[0-9A-Za-z]{20,}",
        r"eyJ[0-9A-Za-z_\-]{20,}\.[0-9A-Za-z_\-]{10,}",
        r"-----BEGIN (RSA |EC |OPENSSH )?PRIVATE KEY-----",
    ]

    for path in target_files:
        assert path.is_file(), f"Falta archivo esperado: {path}"
        content = path.read_text(encoding="utf-8")
        assert "vercel" not in content.lower(), f"Referencia a Vercel encontrada en {path}"
        assert "now.sh" not in content.lower(), f"Referencia a now.sh encontrada en {path}"
        for pattern in forbidden_secret_patterns:
            assert not re.search(pattern, content), (
                f"Posible secreto hardcodeado ({pattern}) detectado en {path}"
            )
