import { useCallback, useEffect, useState } from 'react'
import { AlertCircle, ArrowDown, RefreshCw, RotateCcw, Search, X } from 'lucide-react'
import type { Category, Product } from '../types/api'
import { ApiError, getCategories, getProducts } from '../lib/apiClient'
import { ProductCard } from '../components/ProductCard'

const SKELETON_ITEMS = Array.from({ length: 8 }, (_, idx) => idx)

export function CatalogPage() {
  const [products, setProducts] = useState<Product[]>([])
  const [categories, setCategories] = useState<Category[]>([])
  const [total, setTotal] = useState(0)

  const [searchInput, setSearchInput] = useState('')
  const [debouncedSearch, setDebouncedSearch] = useState('')
  const [selectedCategoryId, setSelectedCategoryId] = useState<number | ''>('')
  const [availableOnly, setAvailableOnly] = useState(false)

  const [loading, setLoading] = useState(true)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedSearch(searchInput.trim())
    }, 220)
    return () => window.clearTimeout(timer)
  }, [searchInput])

  useEffect(() => {
    let cancelled = false
    getCategories(true)
      .then((res) => {
        if (!cancelled) {
          setCategories(res.items)
        }
      })
      .catch(() => {
        // Si falla el filtro de categorías, el catálogo sigue operando con "Todas"
      })
    return () => {
      cancelled = true
    }
  }, [])

  const loadCatalog = useCallback(async () => {
    setLoading(true)
    setErrorMessage(null)
    try {
      const response = await getProducts({
        search: debouncedSearch || undefined,
        category_id: selectedCategoryId === '' ? undefined : selectedCategoryId,
        available_only: availableOnly,
        page: 1,
        page_size: 40,
      })
      setProducts(response.items)
      setTotal(response.total)
    } catch (error) {
      if (error instanceof ApiError) {
        setErrorMessage(error.message)
      } else {
        setErrorMessage('No fue posible cargar el catálogo en este momento.')
      }
    } finally {
      setLoading(false)
    }
  }, [debouncedSearch, selectedCategoryId, availableOnly])

  useEffect(() => {
    void loadCatalog()
  }, [loadCatalog])

  const hasActiveFilters =
    searchInput.trim() !== '' || selectedCategoryId !== '' || availableOnly

  function handleClearFilters() {
    setSearchInput('')
    setDebouncedSearch('')
    setSelectedCategoryId('')
    setAvailableOnly(false)
  }

  return (
    <div className="space-y-10 sm:space-y-12">
      {/* Hero Split-Screen asimétrico */}
      <section className="grid grid-cols-1 items-center gap-8 border-b border-border pb-10 lg:grid-cols-12 lg:gap-12 lg:pb-12">
        <div className="space-y-5 animate-fade-up lg:col-span-7">
          <p className="font-mono text-xs font-semibold uppercase tracking-[0.14em] text-primary">
            Huila · Frescura diaria
          </p>

          <h1 className="font-display text-4xl font-extrabold leading-[1.06] tracking-[-0.03em] text-foreground sm:text-5xl lg:text-[3.5rem]">
            Cortes frescos de pollo, directo de granja
          </h1>

          <p className="max-w-[54ch] text-base leading-relaxed text-muted-foreground sm:text-lg">
            Elige el corte de Avícola Los Andes que necesitas y envía tu pedido directo en
            segundos, sin carrito ni pasos intermedios.
          </p>

          <div className="pt-1">
            <a
              href="#catalogo"
              className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-lg bg-primary px-6 py-3 text-sm font-semibold whitespace-nowrap text-primary-foreground shadow-card transition-all hover:bg-primary-hover active:scale-[0.98]"
            >
              <span>Explorar cortes</span>
              <ArrowDown className="h-4 w-4" aria-hidden="true" />
            </a>
          </div>
        </div>

        <div className="animate-fade-up lg:col-span-5">
          <div className="overflow-hidden rounded-xl border border-border bg-surface-subtle shadow-elevated">
            <img
              src="/images/hero-avicola.jpg"
              alt="Cortes frescos de pollo seleccionados sobre tabla de madera y piedra mineral"
              className="aspect-[4/3] w-full object-cover"
            />
          </div>
        </div>
      </section>

      {/* Catálogo y barra de filtros */}
      <section id="catalogo" aria-label="Catálogo de cortes" className="scroll-mt-24 space-y-6">
        <div className="space-y-4">
          <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
            <div>
              <h2 className="font-display text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
                Cortes disponibles
              </h2>
              {!loading && !errorMessage && (
                <p className="mt-1 text-sm text-muted-foreground tabular-nums">
                  {products.length} de {total} cortes en el catálogo
                </p>
              )}
            </div>

            <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center">
              <div className="relative w-full sm:w-72">
                <Search
                  className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
                  aria-hidden="true"
                />
                <input
                  id="catalog-search"
                  type="search"
                  aria-label="Buscar corte o descripción"
                  value={searchInput}
                  onChange={(e) => setSearchInput(e.target.value)}
                  placeholder="Buscar pechuga, alas, campesino..."
                  className="min-h-[42px] w-full rounded-lg border border-border-strong bg-card py-2 pl-9 pr-9 text-sm text-foreground placeholder:text-placeholder"
                />
                {searchInput && (
                  <button
                    type="button"
                    onClick={() => setSearchInput('')}
                    aria-label="Limpiar búsqueda"
                    className="absolute right-1 top-1/2 inline-flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground"
                  >
                    <X className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                )}
              </div>

              <label
                htmlFor="catalog-available-only"
                className="inline-flex min-h-[42px] cursor-pointer items-center gap-2 rounded-lg border border-border bg-card px-3.5 py-2 text-sm font-medium whitespace-nowrap text-ink-secondary transition-colors hover:border-border-strong"
              >
                <input
                  id="catalog-available-only"
                  type="checkbox"
                  checked={availableOnly}
                  onChange={(e) => setAvailableOnly(e.target.checked)}
                  className="h-4 w-4 accent-[#1b4332]"
                />
                <span>Solo en stock</span>
              </label>
            </div>
          </div>

          {/* Chips horizontales de categoría */}
          <div className="flex items-center gap-2 overflow-x-auto pb-1 no-scrollbar" role="group" aria-label="Filtrar por categoría">
            <button
              type="button"
              onClick={() => setSelectedCategoryId('')}
              aria-pressed={selectedCategoryId === ''}
              className={`inline-flex min-h-[38px] shrink-0 items-center rounded-full border px-4 py-1.5 text-sm font-semibold whitespace-nowrap transition-colors ${
                selectedCategoryId === ''
                  ? 'border-primary bg-primary text-primary-foreground'
                  : 'border-border bg-card text-ink-secondary hover:border-border-strong hover:bg-surface-subtle hover:text-foreground'
              }`}
            >
              Todas
            </button>

            {categories.map((cat) => {
              const isSelected = selectedCategoryId === cat.id
              return (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setSelectedCategoryId(cat.id)}
                  aria-pressed={isSelected}
                  className={`inline-flex min-h-[38px] shrink-0 items-center rounded-full border px-4 py-1.5 text-sm font-semibold whitespace-nowrap transition-colors ${
                    isSelected
                      ? 'border-primary bg-primary text-primary-foreground'
                      : 'border-border bg-card text-ink-secondary hover:border-border-strong hover:bg-surface-subtle hover:text-foreground'
                  }`}
                >
                  {cat.name}
                </button>
              )
            })}

            {hasActiveFilters && (
              <button
                type="button"
                onClick={handleClearFilters}
                className="inline-flex min-h-[38px] shrink-0 items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold whitespace-nowrap text-muted-foreground transition-colors hover:bg-surface-subtle hover:text-foreground"
              >
                <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Restablecer</span>
              </button>
            )}
          </div>
        </div>

        <div aria-live="polite">
          {loading ? (
            <div
              aria-busy="true"
              aria-label="Cargando productos del catálogo"
              className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4"
            >
              {SKELETON_ITEMS.map((item) => (
                <div
                  key={item}
                  className="flex flex-col overflow-hidden rounded-xl border border-border bg-card shadow-card"
                >
                  <div className="aspect-[4/3] w-full animate-pulse bg-surface-subtle" />
                  <div className="space-y-2.5 p-4">
                    <div className="h-3 w-1/2 animate-pulse rounded bg-surface-subtle" />
                    <div className="h-5 w-4/5 animate-pulse rounded bg-surface-subtle" />
                    <div className="h-4 w-full animate-pulse rounded bg-muted" />
                    <div className="h-3 w-2/3 animate-pulse rounded bg-muted" />
                    <div className="flex items-end justify-between border-t border-border pt-3.5 mt-4">
                      <div className="space-y-1">
                        <div className="h-2.5 w-12 animate-pulse rounded bg-surface-subtle" />
                        <div className="h-6 w-20 animate-pulse rounded bg-surface-subtle" />
                      </div>
                      <div className="h-10 w-24 animate-pulse rounded-lg bg-surface-subtle" />
                    </div>
                  </div>
                </div>
              ))}
            </div>
          ) : errorMessage ? (
            <div
              role="alert"
              className="mx-auto max-w-lg rounded-xl border border-destructive-border bg-destructive-surface p-6 text-center"
            >
              <AlertCircle className="mx-auto h-7 w-7 text-destructive" aria-hidden="true" />
              <h3 className="mt-3 font-display text-lg font-bold text-foreground">
                No pudimos cargar el catálogo
              </h3>
              <p className="mt-1.5 text-sm text-ink-secondary">{errorMessage}</p>
              <button
                type="button"
                onClick={() => void loadCatalog()}
                className="mt-4 inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-primary px-5 py-2.5 text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary-hover"
              >
                <RefreshCw className="h-4 w-4" aria-hidden="true" />
                <span>Reintentar</span>
              </button>
            </div>
          ) : products.length === 0 ? (
            <div className="mx-auto max-w-lg rounded-xl border border-border bg-card p-10 text-center shadow-card">
              <h3 className="font-display text-lg font-bold text-foreground">
                No encontramos cortes con esos filtros
              </h3>
              <p className="mt-1.5 text-sm text-muted-foreground">
                Prueba restableciendo la búsqueda o seleccionando otra categoría para ver todo el catálogo.
              </p>
              {hasActiveFilters && (
                <button
                  type="button"
                  onClick={handleClearFilters}
                  className="mt-5 inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-primary px-5 py-2.5 text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary-hover"
                >
                  <RotateCcw className="h-4 w-4" aria-hidden="true" />
                  <span>Mostrar todos</span>
                </button>
              )}
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
              {products.map((product) => (
                <ProductCard key={product.id} product={product} />
              ))}
            </div>
          )}
        </div>
      </section>

      {/* Franja informativa sobria al cierre */}
      <section
        aria-label="Estándares de entrega"
        className="grid grid-cols-1 gap-6 border-t border-border pt-8 sm:grid-cols-3"
      >
        <div>
          <h3 className="font-display text-base font-bold text-foreground">Cadena de frío continua</h3>
          <p className="mt-1 text-sm text-muted-foreground">
            Cada corte se prepara y conserva refrigerado el mismo día de despacho en el Huila.
          </p>
        </div>
        <div>
          <h3 className="font-display text-base font-bold text-foreground">Solicitud sin carrito</h3>
          <p className="mt-1 text-sm text-muted-foreground">
            Elige el corte, indica tus datos de entrega y recibe un código de seguimiento inmediato.
          </p>
        </div>
        <div>
          <h3 className="font-display text-base font-bold text-foreground">Precios claros en COP</h3>
          <p className="mt-1 text-sm text-muted-foreground">
            Peso neto declarado en cada presentación y disponibilidad actualizada desde inventario.
          </p>
        </div>
      </section>
    </div>
  )
}
