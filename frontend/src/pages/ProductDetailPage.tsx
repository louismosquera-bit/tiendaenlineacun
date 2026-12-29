import { useCallback, useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  PackageCheck,
  RefreshCw,
  Scale,
  Send,
  Tag,
} from 'lucide-react'
import type { Order, Product } from '../types/api'
import { ApiError, getProduct } from '../lib/apiClient'
import {
  FALLBACK_CUT_IMAGE,
  formatCOP,
  formatWeight,
  resolveCutImageUrl,
} from '../lib/formatters'
import { StockBadge } from '../components/StatusBadge'
import { OrderRequestModal } from '../components/OrderRequestModal'

export function ProductDetailPage() {
  const { id } = useParams<{ id: string }>()
  const productId = Number(id)

  const [product, setProduct] = useState<Product | null>(null)
  const [imgSrc, setImgSrc] = useState(FALLBACK_CUT_IMAGE)
  const [loading, setLoading] = useState(true)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)
  const [modalOpen, setModalOpen] = useState(false)
  const [recentOrder, setRecentOrder] = useState<Order | null>(null)

  const loadProduct = useCallback(async () => {
    if (!Number.isInteger(productId) || productId <= 0) {
      setLoading(false)
      setErrorMessage('El identificador del producto no es válido.')
      return
    }

    setLoading(true)
    setErrorMessage(null)
    try {
      const data = await getProduct(productId)
      setProduct(data)
      setImgSrc(resolveCutImageUrl(data.image_url, data.cut_type))
    } catch (error) {
      if (error instanceof ApiError) {
        setErrorMessage(error.message)
      } else {
        setErrorMessage('No fue posible cargar la ficha del producto.')
      }
    } finally {
      setLoading(false)
    }
  }, [productId])

  useEffect(() => {
    void loadProduct()
  }, [loadProduct])

  function handleOrderCreated(order: Order) {
    setRecentOrder(order)
    setProduct((prev) =>
      prev
        ? {
            ...prev,
            stock_units: Math.max(0, prev.stock_units - order.quantity),
          }
        : prev,
    )
  }

  return (
    <div className="space-y-6">
      <nav aria-label="Ruta de navegación" className="flex flex-wrap items-center gap-2 text-sm">
        <Link
          to="/"
          className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-border bg-card px-3.5 py-2 font-semibold text-ink-secondary transition-colors hover:border-border-strong hover:text-foreground"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          <span>Volver al catálogo</span>
        </Link>
        {product && (
          <span className="text-muted-foreground">
            / <span className="font-medium text-ink-secondary">{product.category_name}</span>
          </span>
        )}
      </nav>

      {loading ? (
        <div
          aria-busy="true"
          aria-label="Cargando detalle del producto"
          className="grid grid-cols-1 gap-8 rounded-xl border border-border bg-card p-6 shadow-card lg:grid-cols-12"
        >
          <div className="aspect-[4/3] animate-pulse rounded-lg bg-surface-subtle lg:col-span-6" />
          <div className="space-y-4 lg:col-span-6">
            <div className="h-5 w-1/3 animate-pulse rounded bg-surface-subtle" />
            <div className="h-9 w-3/4 animate-pulse rounded bg-surface-subtle" />
            <div className="h-20 w-full animate-pulse rounded bg-muted" />
            <div className="grid grid-cols-3 gap-3 pt-2">
              <div className="h-16 animate-pulse rounded-lg bg-muted" />
              <div className="h-16 animate-pulse rounded-lg bg-muted" />
              <div className="h-16 animate-pulse rounded-lg bg-muted" />
            </div>
            <div className="h-16 w-full animate-pulse rounded-lg bg-surface-subtle" />
          </div>
        </div>
      ) : errorMessage || !product ? (
        <div
          role="alert"
          className="mx-auto max-w-lg rounded-xl border border-destructive-border bg-destructive-surface p-6 text-center"
        >
          <AlertCircle className="mx-auto h-7 w-7 text-destructive" aria-hidden="true" />
          <h1 className="mt-3 font-display text-xl font-bold text-foreground">
            Producto no disponible
          </h1>
          <p className="mt-1.5 text-sm text-ink-secondary">
            {errorMessage ?? 'No encontramos este corte en nuestro catálogo.'}
          </p>
          <div className="mt-5 flex flex-wrap justify-center gap-3">
            <button
              type="button"
              onClick={() => void loadProduct()}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-lg border border-destructive-border bg-card px-4 py-2 text-sm font-semibold text-destructive hover:bg-destructive-surface"
            >
              <RefreshCw className="h-4 w-4" aria-hidden="true" />
              <span>Reintentar</span>
            </button>
            <Link
              to="/"
              className="inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-primary px-5 py-2 text-sm font-semibold text-primary-foreground hover:bg-primary-hover"
            >
              Ir al catálogo
            </Link>
          </div>
        </div>
      ) : (
        <>
          {recentOrder && (
            <div
              role="status"
              aria-live="polite"
              className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-success-border bg-success-surface p-4 text-sm text-foreground"
            >
              <div className="flex items-center gap-2.5">
                <CheckCircle2 className="h-5 w-5 shrink-0 text-success" aria-hidden="true" />
                <span>
                  Pedido registrado:{' '}
                  <strong className="font-mono text-primary">{recentOrder.order_code}</strong> (
                  <span className="tabular-nums">
                    {recentOrder.quantity} uds · {formatCOP(recentOrder.total_cop)}
                  </span>
                  ).
                </span>
              </div>
              <Link
                to="/"
                className="font-semibold text-primary underline underline-offset-4 hover:text-primary-hover"
              >
                Ver más cortes
              </Link>
            </div>
          )}

          <article className="grid grid-cols-1 gap-8 rounded-xl border border-border bg-card p-5 shadow-card animate-fade-up sm:p-8 lg:grid-cols-12 lg:gap-10">
            <div className="lg:col-span-6">
              <div className="overflow-hidden rounded-lg border border-border bg-surface-subtle">
                <img
                  src={imgSrc}
                  alt={`${product.name} — ${product.cut_type}`}
                  onError={() => {
                    if (imgSrc !== FALLBACK_CUT_IMAGE) {
                      setImgSrc(FALLBACK_CUT_IMAGE)
                    }
                  }}
                  className="aspect-[4/3] w-full object-cover"
                />
              </div>
            </div>

            <div className="flex flex-col lg:col-span-6">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-semibold text-primary">{product.category_name}</span>
                <StockBadge stockUnits={product.stock_units} isAvailable={product.is_available} />
              </div>

              <h1 className="mt-2 font-display text-3xl font-extrabold leading-tight tracking-tight text-foreground sm:text-4xl">
                {product.name}
              </h1>

              <p className="mt-4 max-w-[58ch] text-base leading-relaxed text-muted-foreground">
                {product.description ||
                  'Corte fresco seleccionado y empacado bajo estricta cadena de frío.'}
              </p>

              <dl className="mt-7 grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div className="rounded-lg border border-border bg-background p-3.5">
                  <dt className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
                    <Tag className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
                    <span>Tipo de corte</span>
                  </dt>
                  <dd className="mt-1.5 text-sm font-bold text-foreground">{product.cut_type}</dd>
                </div>

                <div className="rounded-lg border border-border bg-background p-3.5">
                  <dt className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
                    <Scale className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
                    <span>Peso neto</span>
                  </dt>
                  <dd className="mt-1.5 text-sm font-bold text-foreground tabular-nums">
                    {formatWeight(product.weight_grams)}
                  </dd>
                </div>

                <div className="rounded-lg border border-border bg-background p-3.5">
                  <dt className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
                    <PackageCheck className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
                    <span>Presentación</span>
                  </dt>
                  <dd className="mt-1.5 text-sm font-bold text-foreground">{product.unit_label}</dd>
                </div>
              </dl>

              <div className="mt-auto pt-8">
                <div className="flex flex-col gap-4 rounded-xl border border-secondary-border bg-secondary-soft p-5 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <span className="block text-xs font-medium text-muted-foreground">
                      Precio unitario COP
                    </span>
                    <span className="font-display text-3xl font-extrabold tracking-tight text-foreground tabular-nums">
                      {formatCOP(product.price_cop)}
                    </span>
                  </div>

                  <button
                    type="button"
                    disabled={!product.is_available || product.stock_units <= 0}
                    onClick={() => setModalOpen(true)}
                    className="inline-flex min-h-[48px] shrink-0 items-center justify-center gap-2 rounded-lg bg-primary px-6 py-3 text-sm font-semibold whitespace-nowrap text-primary-foreground shadow-card transition-all hover:bg-primary-hover active:scale-[0.98] disabled:cursor-not-allowed disabled:bg-border-strong disabled:text-ink-secondary disabled:shadow-none"
                  >
                    <Send className="h-4 w-4" aria-hidden="true" />
                    <span>
                      {!product.is_available
                        ? 'No disponible'
                        : product.stock_units <= 0
                          ? 'Agotado'
                          : 'Solicitar pedido'}
                    </span>
                  </button>
                </div>
                <p className="mt-2.5 text-xs text-muted-foreground">
                  Registro directo sin carrito. Recibirás tu código de seguimiento al instante.
                </p>
              </div>
            </div>
          </article>

          <OrderRequestModal
            product={product}
            isOpen={modalOpen}
            onClose={() => setModalOpen(false)}
            onOrderCreated={handleOrderCreated}
          />
        </>
      )}
    </div>
  )
}
