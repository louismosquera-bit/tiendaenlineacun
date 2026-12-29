# Avícola Los Andes — Plataforma Web Full-Stack de Tienda de Pollos

Aplicación web Full-Stack para **Avícola Los Andes** (tienda huilense especializada en pollos enteros, pechugas, perniles, alas y menudencias frescas) — Corporación Unificada Nacional de Educación Superior (**CUN**, Ficha `56612`).

- **Equipo (2 integrantes):** Louis Alberto Mosquera Audor y Jorge Fernando Hios
- **Docente:** Pedro Daniel Ospina Arias
- **Fecha de Entrega:** Sábado 2 de enero
- **Repositorio Git:** [https://github.com/louismosquera-bit/tiendaenlineacun](https://github.com/louismosquera-bit/tiendaenlineacun)

---

## Arquitectura y Stack Tecnológico

| Capa | Tecnología | Propósito |
| :--- | :--- | :--- |
| **Frontend** | React 19 + TypeScript + Vite + Tailwind CSS v4 (`@tailwindcss/vite`) | SPA responsiva (móvil, tableta, escritorio) con 4 vistas conectadas a la API y flujo directo de pedido sin carrito |
| **Backend** | Python 3.12 + FastAPI + SQLAlchemy 2.0 + Pydantic v2 | API RESTful `/api/v1`, validación estricta, transacciones atómicas de stock, autenticación administrativa `X-Admin-Key` |
| **Base de Datos** | PostgreSQL (Supabase administrado detrás de FastAPI) / SQLite (pruebas locales) | Modelo relacional `categorias`, `productos` y `pedidos` con integridad referencial (`ON DELETE RESTRICT`) |
| **Nube (GCP Free Tier)** | Google Cloud Run + Artifact Registry + Cloud Build + Firebase Hosting | Despliegue sin servidor en capa gratuita (sin dependencia de Vercel) |

---

## Estructura del Repositorio

```text
tiendaenlineacun/
├── .env.example                 # Plantilla raíz consolidada de variables de entorno
├── .gitignore
├── .firebaserc.example          # Plantilla de proyecto Firebase Hosting (sin ID real)
├── firebase.json                # Configuración SPA, caché y cabeceras de seguridad
├── cloudbuild.yaml              # Pipeline CI/CD Cloud Build -> Artifact Registry -> Cloud Run
├── README.md                    # Referencia rápida de instalación, ejecución y despliegue
├── PROJECT_CONTEXT.md           # Memoria técnica, contratos y convenciones del proyecto
├── database/
│   ├── schema.sql               # DDL PostgreSQL/Supabase (categorias, productos, pedidos)
│   └── seed.sql                 # Datos semilla realistas de Avícola Los Andes (COP)
├── backend/
│   ├── .env.example
│   ├── .dockerignore
│   ├── Dockerfile               # Imagen de producción para Cloud Run (uvicorn + $PORT)
│   ├── requirements.txt
│   ├── pyproject.toml
│   ├── app/
│   │   ├── main.py              # FastAPI app, CORS, manejadores de error, /health, router /api/v1
│   │   ├── config.py            # Configuración por variables de entorno (fail-closed en prod)
│   │   ├── database.py          # Engine SQLAlchemy 2.0 (PostgreSQL + SQLite FK pragma)
│   │   ├── models.py            # ORM: Category, Product, Order + UTCDateTime
│   │   ├── schemas.py           # Esquemas Pydantic v2 + ErrorEnvelope
│   │   ├── security.py          # Validación en tiempo constante de X-Admin-Key
│   │   ├── exceptions.py        # Excepciones de dominio y normalización HTTP (400/401/403/404/500)
│   │   ├── seed_data.py         # Seed idempotente para desarrollo local
│   │   └── routers/             # admin.py, categories.py, products.py, orders.py
│   └── tests/                   # Suite pytest aislada sobre SQLite en memoria/temporal
└── frontend/
    ├── .env.example
    ├── index.html               # HTML5 semántico (lang="es-CO")
    ├── package.json
    ├── vite.config.ts
    ├── public/images/           # brand-mark.svg, hero-avicola.jpg y cuts/ (.jpg + respaldo .svg)
    └── src/
        ├── index.css            # Tailwind v4 (@import "tailwindcss";) + Tokens "Mercado Fresco de Altura"
        ├── types/api.ts         # Contratos TypeScript alineados con schemas.py
        ├── lib/                 # apiClient.ts y formatters.ts (COP, Bogota, resolveCutImageUrl)
        ├── components/          # Layout, ProductCard, OrderRequestModal, SlideOverDrawer, AdminKeyGate, StatusBadge
        └── pages/               # CatalogPage, ProductDetailPage, AdminInventoryPage, AdminOrdersPage
```

---

## Variables de Entorno

Copiar los archivos `.env.example` hacia `.env` según corresponda (nunca versionar secretos reales):

| Variable | Ámbito | Ejemplo local | Descripción |
| :--- | :--- | :--- | :--- |
| `ENVIRONMENT` | Backend | `development` | `development` \| `test` \| `production` (activa *fail-closed* de `ADMIN_API_KEY` en `production`) |
| `DATABASE_URL` | Backend | `sqlite:///./avicola_dev.db` | En producción usar `postgresql+psycopg://postgres:<pass>@db.<ref>.supabase.co:5432/postgres?sslmode=require` |
| `ADMIN_API_KEY` | Backend | `cun-avicola-admin-2026` | Clave administrativa exigida en cabecera `X-Admin-Key` |
| `CORS_ORIGINS` | Backend | `http://localhost:5173,http://127.0.0.1:5173` | Orígenes web autorizados; en nube incluir `https://<tu-proyecto>.web.app,https://<tu-proyecto>.firebaseapp.com` |
| `PORT` | Backend | `8000` | Puerto HTTP de `uvicorn` (Cloud Run inyecta `8080`) |
| `VITE_API_BASE_URL` | Frontend | `http://localhost:8000` | URL base del Backend **sin** `/api/v1` ni barra final |

---

## Ejecución Local

### 1. Backend (FastAPI + Pytest)

```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install --upgrade pip
.\.venv\Scripts\python.exe -m pip install -r requirements.txt

# Ejecutar suite de pruebas automatizadas (SQLite aislado, sin BD externa)
.\.venv\Scripts\python.exe -m pytest -v

# Levantar servidor de desarrollo (crea esquema y semilla idempotente local si usa SQLite)
.\.venv\Scripts\python.exe -m uvicorn app.main:app --reload --port 8000
```

Endpoints de verificación local:
- Salud: `http://localhost:8000/health`
- Swagger UI: `http://localhost:8000/docs`
- ReDoc: `http://localhost:8000/redoc`
- OpenAPI JSON: `http://localhost:8000/openapi.json`

### 2. Frontend (React 19 + Vite + Tailwind CSS v4)

```powershell
cd frontend
pnpm install

# Verificación de calidad y compilación de producción
pnpm run lint
pnpm exec tsc --noEmit
pnpm run build

# Servidor de desarrollo conectado a http://localhost:8000
pnpm run dev
```

Rutas principales de la aplicación:
- `/` — Catálogo público con búsqueda, filtro por categoría y disponibilidad
- `/productos/:id` — Ficha de detalle del corte y solicitud directa de pedido (sin carrito)
- `/admin/inventario` — Gestión CRUD de categorías y productos (protegida por `X-Admin-Key`)
- `/admin/pedidos` — Gestión CRUD de pedidos, estados y reposición automática de stock (protegida por `X-Admin-Key`)

---

## Despliegue en Nube (GCP Free Tier + Supabase)

1. **Base de datos (Supabase Free Tier):** Ejecutar [`database/schema.sql`](database/schema.sql) y [`database/seed.sql`](database/seed.sql) en el *SQL Editor* de Supabase.
2. **Backend (Cloud Run vía Cloud Build):** Ajustar sustituciones y secretos en [`cloudbuild.yaml`](cloudbuild.yaml) y ejecutar `gcloud builds submit --config cloudbuild.yaml .`.
3. **Frontend (Firebase Hosting):** Copiar `.firebaserc.example` a `.firebaserc`, compilar `frontend/dist` con `VITE_API_BASE_URL=https://<tu-servicio-cloud-run>` y ejecutar `firebase deploy --only hosting`.

> **Nota sobre cuentas Google:** Se recomienda desplegar en una cuenta personal (`@gmail.com`) con alerta de presupuesto de `$1 USD`, ya que las cuentas institucionales (`@cun.edu.co`) suelen restringir *Cloud Billing* y aplicar `constraints/iam.allowedPolicyMemberDomains` (impidiendo acceso público en Cloud Run).

---

## Documentación Interactiva de la API

Con el servidor Backend en ejecución (`uvicorn app.main:app --port 8000` o en Cloud Run), la especificación completa de endpoints está disponible en:

- **Swagger UI:** `/docs`
- **ReDoc:** `/redoc`
- **Esquema OpenAPI (JSON):** `/openapi.json`
