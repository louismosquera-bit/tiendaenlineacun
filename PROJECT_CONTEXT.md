# PROJECT_CONTEXT.md — Memoria Técnica de Avícola Los Andes

## 1. Propósito y Alcance del Proyecto

Plataforma web Full-Stack para **Avícola Los Andes** (tienda colombiana de venta de pollos y cortes frescos), construida para satisfacer simultáneamente los requerimientos técnicos de producción en capa gratuita y la entrega académica de las **Actividades 1 a 4** de la asignatura Ingeniería Web (CUN, Ficha `56612`) para un equipo de **2 estudiantes** (Louis Alberto Mosquera Audor y Jorge Fernando Hios).

### Decisiones Arquitectónicas Inmutables
1. **Sin carrito de compras en esta fase:** El flujo público realiza pedidos directos por producto desde `/productos/:id` (`POST /api/v1/orders`).
2. **Supabase únicamente como PostgreSQL administrado detrás de FastAPI:** Toda la lógica de negocio, cálculo de precios en COP, descuento atómico de stock, generación de `order_code` y protección de PII reside en FastAPI (`backend/`), nunca mediante PostgREST/anon-key directo desde el navegador.
3. **Soporte dual de persistencia:** Producción sobre PostgreSQL (`psycopg[binary]` + `sslmode=require`); desarrollo local sin credenciales externas y `pytest` sobre SQLite con `PRAGMA foreign_keys = ON` y `UTCDateTime(TypeDecorator)` para preservar UTC estricto en ambos motores.
4. **Moneda y zona horaria:**
   - Precios y totales almacenados como enteros positivos en pesos colombianos (`COP`, nunca `float`).
   - Timestamps almacenados y serializados en **UTC estricto** (`timestamptz` / ISO-8601); formateados en UI en `America/Bogota` (`UTC-5`) y moneda `es-CO`.
5. **Nube GCP Free Tier sin Vercel:** Frontend estático en **Firebase Hosting** (`firebase.json`, `frontend/dist`) consumiendo directamente por HTTPS la API contenedorizada en **Google Cloud Run** (`backend/Dockerfile`, `cloudbuild.yaml`). Sin proxy en `firebase.json`; CORS explícito en `CORS_ORIGINS`.

---

## 2. Contratos de Datos y Seguridad

### Entidades SQL (`database/schema.sql`)
- `categorias`: `id`, `nombre` (unique), `slug` (unique), `descripcion`, `activo`, `created_at`, `updated_at`.
- `productos`: `id`, `categoria_id` (`FK -> categorias.id ON DELETE RESTRICT ON UPDATE CASCADE`), `nombre`, `slug` (unique), `descripcion`, `tipo_corte` (`CHECK` de 6 valores: `'Entero'`, `'Pechuga'`, `'Muslo y Contramuslo'`, `'Alas'`, `'Menudencias'`, `'Cortes Especiales'`), `presentacion`, `peso_gramos > 0`, `precio_cop > 0`, `stock_unidades >= 0`, `disponible`, `imagen_url`, `created_at`, `updated_at`.
- `pedidos`: `id`, `codigo_pedido` (unique, formato `PED-YYYY-XXXX`), `producto_id` (`FK -> productos.id ON DELETE RESTRICT ON UPDATE CASCADE`), `cliente_nombre`, `cliente_telefono`, `cliente_email`, `direccion_entrega`, `cantidad > 0`, `precio_unitario_cop > 0`, `total_cop > 0`, `estado` (`'pendiente'`, `'confirmado'`, `'en_preparacion'`, `'entregado'`, `'cancelado'`), `notas`, `created_at`, `updated_at`.

### Reglas de Negocio Transaccionales
- **Descuento atómico al crear pedido:** `UPDATE productos SET stock_unidades = stock_unidades - :qty WHERE id = :product_id AND disponible = TRUE AND stock_unidades >= :qty` (distingue `404` vs `400 PRODUCT_UNAVAILABLE` vs `400 INSUFFICIENT_STOCK`).
- **Cálculo server-side:** `unit_price_cop = product.price_cop`, `total_cop = unit_price_cop * quantity`, `status = "pendiente"`.
- **Generación de `order_code`:** inserción con placeholder único `TMP-<uuid16>` + `session.flush()` + actualización `PED-<YYYY>-<id:04d>` dentro de la misma transacción.
- **Matriz de estados:** `entregado` y `cancelado` son estados terminales (`400 INVALID_STATUS_TRANSITION` si se intenta transicionar fuera de ellos). Al cancelar o eliminar un pedido activo (`pendiente`, `confirmado`, `en_preparacion`), se repone atómicamente `stock_unidades += quantity`.
- **Seguridad administrativa:** `X-Admin-Key` validada con `secrets.compare_digest`. Si `ENVIRONMENT == "production"` y `ADMIN_API_KEY` está vacío, la app aborta el arranque (*fail-closed*).
- **Envolvente de error estándar:** `{ "error": { "code": string, "message": string, "details": array } }` para códigos `400` (incluyendo `RequestValidationError` sobrescrito desde `422`), `401`, `403`, `404`, `500`.

### Contrato Frontend (`frontend/`)
- **Stack CSS:** Tailwind CSS v4 (`@tailwindcss/vite`, `@import "tailwindcss";` en `src/index.css`, sin `tailwind.config.js`) con tokens CSS de 3 capas (`Primitive -> Semantic -> Component`) bajo la estética **«Mercado Fresco de Altura»** (`#F6F7F4` / `#121714` / `#1B4332`).
- **Activos locales:** `/images/brand-mark.svg`, `/images/hero-avicola.jpg`, 5 fotografías de estudio en `/images/cuts/*.jpg` (resueltas con `resolveCutImageUrl()`) y respaldo en los 5 `.svg` originales (`pollo-entero.svg`, `pechuga.svg`, `muslos.svg`, `alas.svg`, `menudencias.svg`).
- **Paneles Admin:** `SlideOverDrawer.tsx` accesible para creación/edición en `/admin/inventario` y `/admin/pedidos`, tablas en escritorio y tarjetas adaptadas en móvil.
- **Variables compartidas:** `VITE_API_BASE_URL` debe apuntar al origen raíz del backend (`http://localhost:8000` o `https://<cloud-run-url>`) **sin** `/api/v1` al final ni barra final.
- **Validaciones alineadas Frontend ↔ Pydantic:** `customer_phone` (`^\+?\d{7,15}$` tras limpiar `[\s\-()]`), `customer_email` opcional/normalizado, `image_url` (`""`, `/images/...`, `http(s)://`), `cut_type` restringido a los 6 valores exactos.

---

## 3. Comandos Canónicos de Verificación

```powershell
# Backend
cd backend
.\.venv\Scripts\python.exe -m pytest -v

# Frontend
cd frontend
pnpm run lint
pnpm exec tsc --noEmit
pnpm run build
```

---

## 4. Gotchas y Convenciones para Futuros Cambios

- **Sincronización de secuencias PostgreSQL:** Tras ejecutar `database/seed.sql` con IDs explícitos, mantener las sentencias `SELECT setval(pg_get_serial_sequence(...))` para evitar colisiones `PK` en nuevos `POST`.
- **Rutas protegidas de pedidos:** `POST /api/v1/orders` es público para clientes, pero `GET/PUT/PATCH/DELETE /api/v1/orders*` requieren `X-Admin-Key` para impedir la exposición de PII (nombres, teléfonos, direcciones).
- **Cuentas Google institucionales (`@cun.edu.co`):** Suelen bloquear facturación o `allUsers` en Cloud Run (`iam.allowedPolicyMemberDomains`). Se recomienda desplegar con una cuenta personal (`@gmail.com`) y alerta de presupuesto de `$1 USD`.
