import { BrowserRouter, Link, Route, Routes } from 'react-router-dom'
import { Layout } from './components/Layout'
import { CatalogPage } from './pages/CatalogPage'
import { ProductDetailPage } from './pages/ProductDetailPage'
import { AdminInventoryPage } from './pages/AdminInventoryPage'
import { AdminOrdersPage } from './pages/AdminOrdersPage'

function NotFoundPage() {
  return (
    <section className="mx-auto my-12 max-w-lg rounded-xl border border-border bg-card p-8 text-center shadow-card">
      <p className="font-mono text-xs font-semibold uppercase tracking-[0.12em] text-muted-foreground">
        Error 404
      </p>
      <h1 className="mt-2 font-display text-2xl font-bold tracking-tight text-foreground">
        Página no encontrada
      </h1>
      <p className="mt-2 text-sm text-muted-foreground">
        La ruta que solicitaste no existe en Avícola Los Andes.
      </p>
      <Link
        to="/"
        className="mt-6 inline-flex min-h-[44px] items-center justify-center rounded-lg bg-primary px-5 py-2.5 text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary-hover active:scale-[0.98]"
      >
        Volver al catálogo
      </Link>
    </section>
  )
}

export function App() {
  return (
    <BrowserRouter>
      <Layout>
        <Routes>
          <Route path="/" element={<CatalogPage />} />
          <Route path="/productos/:id" element={<ProductDetailPage />} />
          <Route path="/admin/inventario" element={<AdminInventoryPage />} />
          <Route path="/admin/pedidos" element={<AdminOrdersPage />} />
          <Route path="*" element={<NotFoundPage />} />
        </Routes>
      </Layout>
    </BrowserRouter>
  )
}

export default App
