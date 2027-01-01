import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react'
import {
  AlertCircle,
  CheckCircle2,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  Trash2,
} from 'lucide-react'
import type { Order, OrderStatus, Product } from '../types/api'
import {
  ApiError,
  createOrder,
  deleteOrder,
  getOrders,
  getProducts,
  patchOrder,
} from '../lib/apiClient'
import {
  ALLOWED_ORDER_TRANSITIONS,
  ORDER_STATUS_LABELS,
  formatCOP,
  formatDateBogota,
  isTerminalOrderStatus,
  isValidEmailOptional,
  isValidPhone,
} from '../lib/formatters'
import { AdminKeyGate } from '../components/AdminKeyGate'
import { SlideOverDrawer } from '../components/SlideOverDrawer'
import { OrderStatusBadge } from '../components/StatusBadge'

const STATUS_FILTER_OPTIONS: ReadonlyArray<{ value: OrderStatus | ''; label: string }> = [
  { value: '', label: 'Todos' },
  { value: 'pendiente', label: 'Pendiente' },
  { value: 'confirmado', label: 'Confirmado' },
  { value: 'en_preparacion', label: 'En preparación' },
  { value: 'entregado', label: 'Entregado' },
  { value: 'cancelado', label: 'Cancelado' },
]

const SKELETON_ROWS = Array.from({ length: 5 }, (_, idx) => idx)

function OrdersContent() {
  const [orders, setOrders] = useState<Order[]>([])
  const [products, setProducts] = useState<Product[]>([])
  const [total, setTotal] = useState(0)

  const [statusFilter, setStatusFilter] = useState<OrderStatus | ''>('')
  const [searchInput, setSearchInput] = useState('')
  const [debouncedSearch, setDebouncedSearch] = useState('')

  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(
    null,
  )

  // Slide-over creación manual
  const [showCreateDrawer, setShowCreateDrawer] = useState(false)
  const [createProductId, setCreateProductId] = useState('')
  const [createName, setCreateName] = useState('')
  const [createPhone, setCreatePhone] = useState('')
  const [createEmail, setCreateEmail] = useState('')
  const [createAddress, setCreateAddress] = useState('')
  const [createQuantity, setCreateQuantity] = useState('1')
  const [createNotes, setCreateNotes] = useState('')
  const [createError, setCreateError] = useState<string | null>(null)
  const [creatingOrder, setCreatingOrder] = useState(false)

  // Slide-over edición de pedido
  const [editingOrder, setEditingOrder] = useState<Order | null>(null)
  const [editStatus, setEditStatus] = useState<OrderStatus>('pendiente')
  const [editCustomerName, setEditCustomerName] = useState('')
  const [editCustomerPhone, setEditCustomerPhone] = useState('')
  const [editCustomerEmail, setEditCustomerEmail] = useState('')
  const [editDeliveryAddress, setEditDeliveryAddress] = useState('')
  const [editNotes, setEditNotes] = useState('')
  const [editError, setEditError] = useState<string | null>(null)
  const [savingEdit, setSavingEdit] = useState(false)

  const [confirmDeleteId, setConfirmDeleteId] = useState<number | null>(null)

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedSearch(searchInput.trim())
    }, 220)
    return () => window.clearTimeout(timer)
  }, [searchInput])

  const loadOrdersAndProducts = useCallback(async () => {
    setLoading(true)
    setLoadError(null)
    try {
      const [ordersRes, productsRes] = await Promise.all([
        getOrders({
          status: statusFilter,
          search: debouncedSearch || undefined,
          page: 1,
          page_size: 50,
        }),
        getProducts({ available_only: true, page: 1, page_size: 100 }),
      ])
      setOrders(ordersRes.items)
      setTotal(ordersRes.total)
      setProducts(productsRes.items)
      setCreateProductId((prev) =>
        productsRes.items.some((p) => String(p.id) === prev)
          ? prev
          : productsRes.items[0]
            ? String(productsRes.items[0].id)
            : '',
      )
    } catch (error) {
      if (error instanceof ApiError) {
        setLoadError(error.message)
      } else {
        setLoadError('No fue posible cargar los pedidos.')
      }
    } finally {
      setLoading(false)
    }
  }, [statusFilter, debouncedSearch])

  useEffect(() => {
    void loadOrdersAndProducts()
  }, [loadOrdersAndProducts])

  const statusMetrics = useMemo(() => {
    const pending = orders.filter((o) => o.status === 'pendiente').length
    const inPrep = orders.filter((o) => o.status === 'en_preparacion').length
    const delivered = orders.filter((o) => o.status === 'entregado').length
    return { pending, inPrep, delivered }
  }, [orders])

  async function handleCreateManualOrder(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setCreateError(null)
    setFeedback(null)

    const productId = Number(createProductId)
    const selectedProduct = products.find((p) => p.id === productId)
    const qty = Number(createQuantity)

    if (!selectedProduct) {
      setCreateError('Selecciona un producto disponible.')
      return
    }
    if (createName.trim().length < 3) {
      setCreateError('El nombre del cliente debe tener al menos 3 caracteres.')
      return
    }
    if (!isValidPhone(createPhone.trim())) {
      setCreateError('El teléfono debe contener entre 7 y 15 dígitos válidos.')
      return
    }
    if (!isValidEmailOptional(createEmail.trim())) {
      setCreateError('El correo electrónico no tiene un formato válido.')
      return
    }
    if (createAddress.trim().length < 6) {
      setCreateError('La dirección de entrega debe tener al menos 6 caracteres.')
      return
    }
    if (!Number.isInteger(qty) || qty < 1 || qty > selectedProduct.stock_units) {
      setCreateError(
        `La cantidad debe estar entre 1 y ${selectedProduct.stock_units} unidades disponibles.`,
      )
      return
    }

    setCreatingOrder(true)
    try {
      const created = await createOrder({
        product_id: productId,
        customer_name: createName.trim(),
        customer_phone: createPhone.trim(),
        customer_email: createEmail.trim(),
        delivery_address: createAddress.trim(),
        quantity: qty,
        notes: createNotes.trim(),
      })
      setShowCreateDrawer(false)
      setCreateName('')
      setCreatePhone('')
      setCreateEmail('')
      setCreateAddress('')
      setCreateQuantity('1')
      setCreateNotes('')
      setFeedback({
        type: 'success',
        text: `Pedido ${created.order_code} creado manualmente por ${formatCOP(created.total_cop)}.`,
      })
      await loadOrdersAndProducts()
    } catch (error) {
      if (error instanceof ApiError) {
        setCreateError(error.message)
      } else {
        setCreateError('Error inesperado al crear el pedido.')
      }
    } finally {
      setCreatingOrder(false)
    }
  }

  function startEditOrder(order: Order) {
    setEditingOrder(order)
    setEditStatus(order.status)
    setEditCustomerName(order.customer_name)
    setEditCustomerPhone(order.customer_phone)
    setEditCustomerEmail(order.customer_email)
    setEditDeliveryAddress(order.delivery_address)
    setEditNotes(order.notes)
    setEditError(null)
    setFeedback(null)
  }

  async function handleSaveOrderEdit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!editingOrder) {
      return
    }
    setEditError(null)

    if (editCustomerName.trim().length < 3) {
      setEditError('El nombre del cliente debe tener al menos 3 caracteres.')
      return
    }
    if (!isValidPhone(editCustomerPhone.trim())) {
      setEditError('El teléfono debe contener entre 7 y 15 dígitos válidos.')
      return
    }
    if (!isValidEmailOptional(editCustomerEmail.trim())) {
      setEditError('El correo electrónico no es válido.')
      return
    }
    if (editDeliveryAddress.trim().length < 6) {
      setEditError('La dirección de entrega debe tener al menos 6 caracteres.')
      return
    }

    setSavingEdit(true)
    try {
      const updated = await patchOrder(editingOrder.id, {
        status: editStatus,
        customer_name: editCustomerName.trim(),
        customer_phone: editCustomerPhone.trim(),
        customer_email: editCustomerEmail.trim(),
        delivery_address: editDeliveryAddress.trim(),
        notes: editNotes.trim(),
      })
      setEditingOrder(null)
      setFeedback({
        type: 'success',
        text: `Pedido ${updated.order_code} actualizado (${ORDER_STATUS_LABELS[updated.status]}).`,
      })
      await loadOrdersAndProducts()
    } catch (error) {
      if (error instanceof ApiError) {
        setEditError(error.message)
      } else {
        setEditError('No fue posible actualizar el pedido.')
      }
    } finally {
      setSavingEdit(false)
    }
  }

  async function handleDeleteOrder(orderId: number) {
    setFeedback(null)
    try {
      await deleteOrder(orderId)
      setConfirmDeleteId(null)
      if (editingOrder?.id === orderId) {
        setEditingOrder(null)
      }
      setFeedback({
        type: 'success',
        text: 'Pedido eliminado. Si estaba activo, el inventario fue repuesto.',
      })
      await loadOrdersAndProducts()
    } catch (error) {
      setConfirmDeleteId(null)
      if (error instanceof ApiError) {
        setFeedback({ type: 'error', text: error.message })
      } else {
        setFeedback({ type: 'error', text: 'No fue posible eliminar el pedido.' })
      }
    }
  }

  return (
    <div className="space-y-6">
      {/* Encabezado */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="font-display text-2xl font-extrabold tracking-tight text-foreground sm:text-3xl">
            Pedidos
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Seguimiento de solicitudes directas, estados de despacho y registro manual.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void loadOrdersAndProducts()}
            className="inline-flex min-h-[42px] items-center gap-2 rounded-lg border border-border bg-card px-3.5 py-2 text-sm font-semibold text-ink-secondary transition-colors hover:border-border-strong hover:text-foreground"
          >
            <RefreshCw className="h-4 w-4" aria-hidden="true" />
            <span>Actualizar</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setCreateError(null)
              setShowCreateDrawer(true)
            }}
            className="inline-flex min-h-[42px] items-center gap-2 rounded-lg bg-primary px-4 py-2 text-sm font-semibold whitespace-nowrap text-primary-foreground shadow-card transition-all hover:bg-primary-hover active:scale-[0.98]"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            <span>Nuevo pedido</span>
          </button>
        </div>
      </div>

      {/* Métricas operativas */}
      <dl className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="rounded-xl border border-border bg-card px-4 py-3.5 shadow-card">
          <dt className="text-xs font-medium text-muted-foreground">Mostrados</dt>
          <dd className="mt-1 font-display text-2xl font-extrabold text-foreground tabular-nums">
            {loading ? '—' : total}
          </dd>
        </div>
        <div className="rounded-xl border border-border bg-card px-4 py-3.5 shadow-card">
          <dt className="text-xs font-medium text-muted-foreground">Pendientes</dt>
          <dd
            className={`mt-1 font-display text-2xl font-extrabold tabular-nums ${
              !loading && statusMetrics.pending > 0 ? 'text-warning' : 'text-foreground'
            }`}
          >
            {loading ? '—' : statusMetrics.pending}
          </dd>
        </div>
        <div className="rounded-xl border border-border bg-card px-4 py-3.5 shadow-card">
          <dt className="text-xs font-medium text-muted-foreground">En preparación</dt>
          <dd className="mt-1 font-display text-2xl font-extrabold text-primary tabular-nums">
            {loading ? '—' : statusMetrics.inPrep}
          </dd>
        </div>
        <div className="rounded-xl border border-border bg-card px-4 py-3.5 shadow-card">
          <dt className="text-xs font-medium text-muted-foreground">Entregados</dt>
          <dd className="mt-1 font-display text-2xl font-extrabold text-success tabular-nums">
            {loading ? '—' : statusMetrics.delivered}
          </dd>
        </div>
      </dl>

      {feedback && (
        <div
          role={feedback.type === 'error' ? 'alert' : 'status'}
          aria-live="polite"
          className={`flex items-start gap-2.5 rounded-xl border px-4 py-3 text-sm font-medium ${
            feedback.type === 'success'
              ? 'border-success-border bg-success-surface text-success'
              : 'border-destructive-border bg-destructive-surface text-destructive'
          }`}
        >
          {feedback.type === 'success' ? (
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          ) : (
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          )}
          <span className="text-foreground">{feedback.text}</span>
        </div>
      )}

      {/* Barra de filtros */}
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div
          className="flex items-center gap-1.5 overflow-x-auto pb-1 no-scrollbar"
          role="group"
          aria-label="Filtrar pedidos por estado"
        >
          {STATUS_FILTER_OPTIONS.map((opt) => {
            const active = statusFilter === opt.value
            return (
              <button
                key={opt.label}
                type="button"
                aria-pressed={active}
                onClick={() => setStatusFilter(opt.value)}
                className={`inline-flex min-h-[38px] shrink-0 items-center rounded-full border px-3.5 py-1.5 text-xs font-semibold whitespace-nowrap transition-colors ${
                  active
                    ? 'border-primary bg-primary text-primary-foreground'
                    : 'border-border bg-card text-ink-secondary hover:border-border-strong hover:bg-surface-subtle hover:text-foreground'
                }`}
              >
                {opt.label}
              </button>
            )
          })}
        </div>

        <div className="relative w-full lg:w-72">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
            aria-hidden="true"
          />
          <input
            id="orders-search"
            type="search"
            aria-label="Buscar por código o cliente"
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            placeholder="Código PED- o cliente..."
            className="min-h-[42px] w-full rounded-lg border border-border-strong bg-card py-2 pl-9 pr-3.5 text-sm text-foreground placeholder:text-placeholder"
          />
        </div>
      </div>

      {/* Listado */}
      <section aria-label="Listado de pedidos" aria-live="polite">
        {loading ? (
          <div
            aria-busy="true"
            aria-label="Cargando pedidos"
            className="overflow-hidden rounded-xl border border-border bg-card shadow-card"
          >
            <div className="divide-y divide-border">
              {SKELETON_ROWS.map((row) => (
                <div key={row} className="flex items-center justify-between gap-4 p-4">
                  <div className="space-y-2">
                    <div className="h-4 w-32 animate-pulse rounded bg-surface-subtle" />
                    <div className="h-3 w-48 animate-pulse rounded bg-muted" />
                  </div>
                  <div className="hidden h-6 w-24 animate-pulse rounded-full bg-surface-subtle sm:block" />
                  <div className="h-8 w-24 animate-pulse rounded-lg bg-surface-subtle" />
                </div>
              ))}
            </div>
          </div>
        ) : loadError ? (
          <div
            role="alert"
            className="rounded-xl border border-destructive-border bg-destructive-surface p-6 text-center"
          >
            <p className="text-sm font-semibold text-destructive">{loadError}</p>
            <button
              type="button"
              onClick={() => void loadOrdersAndProducts()}
              className="mt-3 inline-flex min-h-[44px] items-center rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground hover:bg-primary-hover"
            >
              Reintentar
            </button>
          </div>
        ) : orders.length === 0 ? (
          <div className="rounded-xl border border-border bg-card p-10 text-center text-sm text-muted-foreground shadow-card">
            No se encontraron pedidos con los criterios actuales.
          </div>
        ) : (
          <>
            {/* Tabla de escritorio */}
            <div className="hidden overflow-hidden rounded-xl border border-border bg-card shadow-card lg:block">
              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-left text-sm">
                  <thead>
                    <tr className="border-b border-border bg-surface-subtle text-xs font-semibold text-muted-foreground">
                      <th className="px-4 py-3">Código</th>
                      <th className="px-4 py-3">Estado</th>
                      <th className="px-4 py-3">Corte y cantidad</th>
                      <th className="px-4 py-3 text-right">Total COP</th>
                      <th className="px-4 py-3">Cliente y entrega</th>
                      <th className="px-4 py-3">Fecha</th>
                      <th className="px-4 py-3 text-right">Acciones</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {orders.map((order) => (
                      <tr key={order.id} className="align-top transition-colors hover:bg-background/70">
                        <td className="px-4 py-3.5 font-mono text-xs font-semibold whitespace-nowrap text-primary tabular-nums">
                          {order.order_code}
                        </td>
                        <td className="px-4 py-3.5">
                          <OrderStatusBadge status={order.status} />
                        </td>
                        <td className="px-4 py-3.5">
                          <p className="font-semibold text-foreground">{order.product_name}</p>
                          <p className="text-xs text-muted-foreground tabular-nums">
                            {order.quantity} uds
                          </p>
                        </td>
                        <td className="px-4 py-3.5 text-right font-display font-bold whitespace-nowrap text-foreground tabular-nums">
                          {formatCOP(order.total_cop)}
                        </td>
                        <td className="max-w-[260px] px-4 py-3.5">
                          <p className="font-semibold text-foreground">{order.customer_name}</p>
                          <p className="text-xs text-ink-secondary tabular-nums">
                            {order.customer_phone}
                          </p>
                          <p className="truncate text-xs text-muted-foreground" title={order.delivery_address}>
                            {order.delivery_address}
                          </p>
                        </td>
                        <td className="px-4 py-3.5 text-xs whitespace-nowrap text-muted-foreground tabular-nums">
                          {formatDateBogota(order.created_at)}
                        </td>
                        <td className="px-4 py-3.5">
                          <div className="flex items-center justify-end gap-1.5">
                            <button
                              type="button"
                              onClick={() => startEditOrder(order)}
                              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-border bg-card px-2.5 py-1.5 text-xs font-semibold whitespace-nowrap text-ink-secondary transition-colors hover:border-border-strong hover:bg-muted hover:text-foreground"
                            >
                              <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                              <span>Gestionar</span>
                            </button>

                            {confirmDeleteId === order.id ? (
                              <div className="flex items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() => void handleDeleteOrder(order.id)}
                                  className="inline-flex min-h-[36px] items-center rounded-lg bg-destructive px-2.5 py-1.5 text-xs font-semibold text-primary-foreground"
                                >
                                  Confirmar
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteId(null)}
                                  className="inline-flex min-h-[36px] items-center rounded-lg border border-border bg-card px-2.5 py-1.5 text-xs font-semibold text-ink-secondary"
                                >
                                  No
                                </button>
                              </div>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(order.id)}
                                aria-label={`Eliminar ${order.order_code}`}
                                className="inline-flex min-h-[36px] min-w-[36px] items-center justify-center rounded-lg border border-transparent text-muted-foreground hover:border-destructive-border hover:bg-destructive-surface hover:text-destructive"
                              >
                                <Trash2 className="h-4 w-4" aria-hidden="true" />
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Tarjetas móvil y tableta */}
            <div className="space-y-3 lg:hidden">
              {orders.map((order) => (
                <article
                  key={order.id}
                  className="space-y-3 rounded-xl border border-border bg-card p-4 shadow-card"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-mono text-sm font-semibold text-primary tabular-nums">
                      {order.order_code}
                    </span>
                    <OrderStatusBadge status={order.status} />
                  </div>

                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="font-display font-bold text-foreground">
                        {order.product_name} × {order.quantity}
                      </p>
                      <p className="mt-0.5 text-xs text-ink-secondary">
                        {order.customer_name} · {order.customer_phone}
                      </p>
                      <p className="mt-0.5 text-xs text-muted-foreground">
                        {order.delivery_address}
                      </p>
                    </div>
                    <span className="font-display text-base font-extrabold whitespace-nowrap text-foreground tabular-nums">
                      {formatCOP(order.total_cop)}
                    </span>
                  </div>

                  <p className="text-[11px] text-muted-foreground tabular-nums">
                    {formatDateBogota(order.created_at)}
                  </p>

                  <div className="flex items-center gap-2 border-t border-border pt-3">
                    <button
                      type="button"
                      onClick={() => startEditOrder(order)}
                      className="inline-flex min-h-[40px] flex-1 items-center justify-center gap-1.5 rounded-lg border border-border bg-background px-3 py-2 text-xs font-semibold text-foreground hover:bg-muted"
                    >
                      <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Gestionar</span>
                    </button>

                    {confirmDeleteId === order.id ? (
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => void handleDeleteOrder(order.id)}
                          className="inline-flex min-h-[40px] items-center rounded-lg bg-destructive px-3 py-2 text-xs font-semibold text-primary-foreground"
                        >
                          Confirmar
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(null)}
                          className="inline-flex min-h-[40px] items-center rounded-lg border border-border bg-card px-3 py-2 text-xs font-semibold text-foreground"
                        >
                          Cancelar
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(order.id)}
                        className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-destructive-border bg-destructive-surface px-3 py-2 text-xs font-semibold text-destructive"
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Eliminar</span>
                      </button>
                    )}
                  </div>
                </article>
              ))}
            </div>
          </>
        )}
      </section>

      {/* Slide-over Crear Pedido Manual */}
      <SlideOverDrawer
        isOpen={showCreateDrawer}
        onClose={() => {
          if (!creatingOrder) setShowCreateDrawer(false)
        }}
        disableClose={creatingOrder}
        subtitle="Registro manual"
        title="Nuevo pedido directo"
      >
        {createError && (
          <div
            role="alert"
            className="mb-4 rounded-lg border border-destructive-border bg-destructive-surface px-3.5 py-2.5 text-xs font-semibold text-destructive"
          >
            {createError}
          </div>
        )}

        <form onSubmit={handleCreateManualOrder} className="space-y-4">
          <div className="space-y-1.5">
            <label htmlFor="manual-product" className="block text-sm font-semibold text-foreground">
              Producto <span className="text-destructive">*</span>
            </label>
            <select
              id="manual-product"
              value={createProductId}
              onChange={(e) => setCreateProductId(e.target.value)}
              className="min-h-[44px] w-full rounded-lg border border-border-strong bg-background px-3.5 py-2 text-sm text-foreground"
            >
              {products.length === 0 ? (
                <option value="">No hay productos con stock disponible</option>
              ) : (
                products.map((prod) => (
                  <option key={prod.id} value={prod.id}>
                    {prod.name} — {formatCOP(prod.price_cop)} (Stock: {prod.stock_units})
                  </option>
                ))
              )}
            </select>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <label htmlFor="manual-qty" className="block text-sm font-semibold text-foreground">
                Cantidad <span className="text-destructive">*</span>
              </label>
              <input
                id="manual-qty"
                type="number"
                min={1}
                step={1}
                required
                value={createQuantity}
                onChange={(e) => setCreateQuantity(e.target.value)}
                className="min-h-[44px] w-full rounded-lg border border-border-strong bg-background px-3.5 py-2 text-sm text-foreground tabular-nums"
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="manual-phone" className="block text-sm font-semibold text-foreground">
                Teléfono <span className="text-destructive">*</span>
              </label>
              <input
                id="manual-phone"
                type="tel"
                required
                value={createPhone}
                onChange={(e) => setCreatePhone(e.target.value)}
                placeholder="3104567890"
                className="min-h-[44px] w-full rounded-lg border border-border-strong bg-background px-3.5 py-2 text-sm text-foreground tabular-nums placeholder:text-placeholder"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="manual-name" className="block text-sm font-semibold text-foreground">
              Nombre del cliente <span className="text-destructive">*</span>
            </label>
            <input
              id="manual-name"
              type="text"
              required
              value={createName}
              onChange={(e) => setCreateName(e.target.value)}
              placeholder="Nombre completo"
              className="min-h-[44px] w-full rounded-lg border border-border-strong bg-background px-3.5 py-2 text-sm text-foreground placeholder:text-placeholder"
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="manual-email" className="block text-sm font-semibold text-foreground">
              Correo (opcional)
            </label>
            <input
              id="manual-email"
              type="email"
              value={createEmail}
              onChange={(e) => setCreateEmail(e.target.value)}
              placeholder="cliente@ejemplo.co"
              className="min-h-[44px] w-full rounded-lg border border-border-strong bg-background px-3.5 py-2 text-sm text-foreground placeholder:text-placeholder"
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="manual-address" className="block text-sm font-semibold text-foreground">
              Dirección de entrega <span className="text-destructive">*</span>
            </label>
            <input
              id="manual-address"
              type="text"
              required
              value={createAddress}
              onChange={(e) => setCreateAddress(e.target.value)}
              placeholder="Calle 10 # 5-25, Neiva, Huila"
              className="min-h-[44px] w-full rounded-lg border border-border-strong bg-background px-3.5 py-2 text-sm text-foreground placeholder:text-placeholder"
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="manual-notes" className="block text-sm font-semibold text-foreground">
              Notas (opcional)
            </label>
            <textarea
              id="manual-notes"
              rows={2}
              value={createNotes}
              onChange={(e) => setCreateNotes(e.target.value)}
              placeholder="Observaciones de despacho"
              className="w-full rounded-lg border border-border-strong bg-background px-3.5 py-2 text-sm text-foreground placeholder:text-placeholder"
            />
          </div>

          <div className="flex flex-col-reverse gap-2 border-t border-border pt-4 sm:flex-row sm:justify-end">
            <button
              type="button"
              onClick={() => setShowCreateDrawer(false)}
              disabled={creatingOrder}
              className="inline-flex min-h-[44px] items-center justify-center rounded-lg border border-border bg-card px-4 py-2 text-sm font-semibold text-ink-secondary hover:bg-muted"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={creatingOrder || products.length === 0}
              className="inline-flex min-h-[44px] items-center justify-center rounded-lg bg-primary px-5 py-2 text-sm font-semibold text-primary-foreground hover:bg-primary-hover disabled:opacity-60"
            >
              {creatingOrder ? 'Registrando...' : 'Crear pedido'}
            </button>
          </div>
        </form>
      </SlideOverDrawer>

      {/* Slide-over Editar Pedido */}
      <SlideOverDrawer
        isOpen={editingOrder !== null}
        onClose={() => {
          if (!savingEdit) setEditingOrder(null)
        }}
        disableClose={savingEdit}
        subtitle={editingOrder ? `Pedido ${editingOrder.order_code}` : ''}
        title={
          editingOrder
            ? `${editingOrder.product_name} × ${editingOrder.quantity}`
            : 'Gestionar pedido'
        }
      >
        {editingOrder && (
          <>
            <div className="mb-4 flex items-center justify-between rounded-lg border border-border bg-surface-subtle px-4 py-3 text-sm">
              <span className="text-muted-foreground">Total registrado</span>
              <span className="font-display text-lg font-extrabold text-foreground tabular-nums">
                {formatCOP(editingOrder.total_cop)}
              </span>
            </div>

            {editError && (
              <div
                role="alert"
                className="mb-4 rounded-lg border border-destructive-border bg-destructive-surface px-3.5 py-2.5 text-xs font-semibold text-destructive"
              >
                {editError}
              </div>
            )}

            <form onSubmit={handleSaveOrderEdit} className="space-y-4">
              <div className="space-y-1.5">
                <label htmlFor="edit-order-status" className="block text-sm font-semibold text-foreground">
                  Estado del pedido
                </label>
                <select
                  id="edit-order-status"
                  disabled={isTerminalOrderStatus(editingOrder.status)}
                  value={editStatus}
                  onChange={(e) => setEditStatus(e.target.value as OrderStatus)}
                  className="min-h-[44px] w-full rounded-lg border border-border-strong bg-background px-3.5 py-2 text-sm text-foreground disabled:cursor-not-allowed disabled:bg-surface-subtle"
                >
                  {ALLOWED_ORDER_TRANSITIONS[editingOrder.status].map((st) => (
                    <option key={st} value={st}>
                      {ORDER_STATUS_LABELS[st]}
                    </option>
                  ))}
                </select>
                {isTerminalOrderStatus(editingOrder.status) && (
                  <p className="text-xs font-medium text-warning">
                    Estado terminal: un pedido{' '}
                    {ORDER_STATUS_LABELS[editingOrder.status].toLowerCase()} no puede cambiar de
                    estado.
                  </p>
                )}
              </div>

              <div className="space-y-1.5">
                <label htmlFor="edit-order-name" className="block text-sm font-semibold text-foreground">
                  Cliente <span className="text-destructive">*</span>
                </label>
                <input
                  id="edit-order-name"
                  type="text"
                  required
                  value={editCustomerName}
                  onChange={(e) => setEditCustomerName(e.target.value)}
                  className="min-h-[44px] w-full rounded-lg border border-border-strong bg-background px-3.5 py-2 text-sm text-foreground"
                />
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <label htmlFor="edit-order-phone" className="block text-sm font-semibold text-foreground">
                    Teléfono <span className="text-destructive">*</span>
                  </label>
                  <input
                    id="edit-order-phone"
                    type="tel"
                    required
                    value={editCustomerPhone}
                    onChange={(e) => setEditCustomerPhone(e.target.value)}
                    className="min-h-[44px] w-full rounded-lg border border-border-strong bg-background px-3.5 py-2 text-sm text-foreground tabular-nums"
                  />
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="edit-order-email" className="block text-sm font-semibold text-foreground">
                    Correo electrónico
                  </label>
                  <input
                    id="edit-order-email"
                    type="email"
                    value={editCustomerEmail}
                    onChange={(e) => setEditCustomerEmail(e.target.value)}
                    className="min-h-[44px] w-full rounded-lg border border-border-strong bg-background px-3.5 py-2 text-sm text-foreground"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <label htmlFor="edit-order-address" className="block text-sm font-semibold text-foreground">
                  Dirección de entrega <span className="text-destructive">*</span>
                </label>
                <input
                  id="edit-order-address"
                  type="text"
                  required
                  value={editDeliveryAddress}
                  onChange={(e) => setEditDeliveryAddress(e.target.value)}
                  className="min-h-[44px] w-full rounded-lg border border-border-strong bg-background px-3.5 py-2 text-sm text-foreground"
                />
              </div>

              <div className="space-y-1.5">
                <label htmlFor="edit-order-notes" className="block text-sm font-semibold text-foreground">
                  Notas
                </label>
                <textarea
                  id="edit-order-notes"
                  rows={3}
                  value={editNotes}
                  onChange={(e) => setEditNotes(e.target.value)}
                  className="w-full rounded-lg border border-border-strong bg-background px-3.5 py-2 text-sm text-foreground"
                />
              </div>

              <div className="flex flex-col-reverse gap-2 border-t border-border pt-4 sm:flex-row sm:justify-end">
                <button
                  type="button"
                  onClick={() => setEditingOrder(null)}
                  disabled={savingEdit}
                  className="inline-flex min-h-[44px] items-center justify-center rounded-lg border border-border bg-card px-4 py-2 text-sm font-semibold text-ink-secondary hover:bg-muted"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={savingEdit}
                  className="inline-flex min-h-[44px] items-center justify-center rounded-lg bg-primary px-5 py-2 text-sm font-semibold text-primary-foreground hover:bg-primary-hover disabled:opacity-60"
                >
                  {savingEdit ? 'Guardando...' : 'Guardar cambios'}
                </button>
              </div>
            </form>
          </>
        )}
      </SlideOverDrawer>
    </div>
  )
}

export function AdminOrdersPage() {
  return (
    <AdminKeyGate sectionTitle="Panel de Pedidos">
      <OrdersContent />
    </AdminKeyGate>
  )
}
