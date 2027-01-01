import { useEffect, useRef, useState, type FormEvent } from 'react'
import { CheckCircle2, Loader2, Send, X } from 'lucide-react'
import type { Order, Product } from '../types/api'
import { ApiError, createOrder } from '../lib/apiClient'
import {
  formatCOP,
  formatDateBogota,
  isValidEmailOptional,
  isValidPhone,
} from '../lib/formatters'

interface OrderRequestModalProps {
  product: Product
  isOpen: boolean
  onClose: () => void
  onOrderCreated: (order: Order) => void
}

interface FieldErrors {
  customer_name?: string
  customer_phone?: string
  customer_email?: string
  delivery_address?: string
  quantity?: string
}

export function OrderRequestModal({
  product,
  isOpen,
  onClose,
  onOrderCreated,
}: OrderRequestModalProps) {
  const [customerName, setCustomerName] = useState('')
  const [customerPhone, setCustomerPhone] = useState('')
  const [customerEmail, setCustomerEmail] = useState('')
  const [deliveryAddress, setDeliveryAddress] = useState('')
  const [quantity, setQuantity] = useState<number>(1)
  const [notes, setNotes] = useState('')

  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({})
  const [submitError, setSubmitError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const [createdOrder, setCreatedOrder] = useState<Order | null>(null)

  const nameInputRef = useRef<HTMLInputElement>(null)
  const stockUnitsRef = useRef(product.stock_units)
  const onCloseRef = useRef(onClose)
  const submittingRef = useRef(submitting)

  useEffect(() => {
    stockUnitsRef.current = product.stock_units
    onCloseRef.current = onClose
    submittingRef.current = submitting
  })

  useEffect(() => {
    if (!isOpen) {
      return
    }
    setFieldErrors({})
    setSubmitError(null)
    setCreatedOrder(null)
    setQuantity(stockUnitsRef.current > 0 ? 1 : 0)

    const timer = window.setTimeout(() => {
      nameInputRef.current?.focus()
    }, 30)

    return () => {
      window.clearTimeout(timer)
    }
  }, [isOpen, product.id])

  useEffect(() => {
    if (!isOpen) {
      return
    }
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !submittingRef.current) {
        onCloseRef.current()
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => {
      document.body.style.overflow = previousOverflow
      window.removeEventListener('keydown', handleKeyDown)
    }
  }, [isOpen])

  if (!isOpen) {
    return null
  }

  const maxQty = Math.max(product.stock_units, 1)
  const liveTotal = product.price_cop * (Number.isFinite(quantity) && quantity > 0 ? quantity : 0)

  function validateForm(): FieldErrors {
    const errors: FieldErrors = {}
    const name = customerName.trim()
    const phone = customerPhone.trim()
    const email = customerEmail.trim()
    const address = deliveryAddress.trim()

    if (name.length < 3) {
      errors.customer_name = 'Ingresa tu nombre completo (mínimo 3 caracteres).'
    } else if (name.length > 120) {
      errors.customer_name = 'El nombre no puede superar 120 caracteres.'
    }

    if (!isValidPhone(phone)) {
      errors.customer_phone =
        'Ingresa un teléfono válido entre 7 y 15 dígitos (ej. 3104567890 o +57 310-456-7890).'
    }

    if (!isValidEmailOptional(email)) {
      errors.customer_email = 'El formato del correo electrónico no es válido.'
    }

    if (address.length < 6) {
      errors.delivery_address = 'Ingresa una dirección de entrega completa (mínimo 6 caracteres).'
    } else if (address.length > 250) {
      errors.delivery_address = 'La dirección no puede superar 250 caracteres.'
    }

    if (!Number.isInteger(quantity) || quantity < 1) {
      errors.quantity = 'La cantidad mínima es 1 unidad.'
    } else if (quantity > product.stock_units) {
      errors.quantity = `Solo hay ${product.stock_units} unidades disponibles en inventario.`
    }

    return errors
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setSubmitError(null)

    const errors = validateForm()
    setFieldErrors(errors)
    if (Object.keys(errors).length > 0) {
      return
    }

    setSubmitting(true)
    try {
      const order = await createOrder({
        product_id: product.id,
        customer_name: customerName.trim(),
        customer_phone: customerPhone.trim(),
        customer_email: customerEmail.trim(),
        delivery_address: deliveryAddress.trim(),
        quantity,
        notes: notes.trim(),
      })
      setCreatedOrder(order)
      onOrderCreated(order)
    } catch (error) {
      if (error instanceof ApiError) {
        setSubmitError(error.message)
      } else {
        setSubmitError('No fue posible registrar tu pedido. Intenta nuevamente.')
      }
    } finally {
      setSubmitting(false)
    }
  }

  function handleResetAndClose() {
    setCustomerName('')
    setCustomerPhone('')
    setCustomerEmail('')
    setDeliveryAddress('')
    setNotes('')
    setCreatedOrder(null)
    onClose()
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-foreground/50 p-4 backdrop-blur-[2px] animate-overlay-in"
      role="dialog"
      aria-modal="true"
      aria-labelledby="order-modal-title"
      onClick={(event) => {
        if (event.target === event.currentTarget && !submitting) {
          onClose()
        }
      }}
    >
      <div className="max-h-[92dvh] w-full max-w-xl overflow-y-auto rounded-xl border border-border bg-card p-5 shadow-elevated animate-fade-up sm:p-6">
        <div className="flex items-start justify-between gap-4 border-b border-border pb-4">
          <div className="min-w-0">
            <p className="font-mono text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">
              Pedido directo · Sin carrito
            </p>
            <h2
              id="order-modal-title"
              className="mt-1 font-display text-xl font-bold tracking-tight text-foreground"
            >
              {createdOrder ? 'Pedido registrado' : product.name}
            </h2>
          </div>

          <button
            type="button"
            onClick={createdOrder ? handleResetAndClose : onClose}
            disabled={submitting}
            aria-label="Cerrar formulario de pedido"
            className="inline-flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-lg border border-border bg-card text-muted-foreground transition-colors hover:bg-muted hover:text-foreground disabled:opacity-50"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        {createdOrder ? (
          <div className="mt-5 space-y-5" aria-live="polite">
            <div className="flex items-start gap-3 rounded-lg border border-success-border bg-success-surface p-4 text-success">
              <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
              <div>
                <p className="font-display text-base font-bold text-foreground">
                  Tu solicitud fue recibida
                </p>
                <p className="mt-1 text-sm text-ink-secondary">
                  Conserva el código para hacer seguimiento con el equipo de Avícola Los Andes.
                </p>
              </div>
            </div>

            <dl className="grid grid-cols-1 gap-4 rounded-lg border border-border bg-background p-4 text-sm sm:grid-cols-2">
              <div>
                <dt className="text-xs font-medium text-muted-foreground">Código de pedido</dt>
                <dd className="mt-1 font-mono text-base font-semibold text-primary tabular-nums">
                  {createdOrder.order_code}
                </dd>
              </div>
              <div>
                <dt className="text-xs font-medium text-muted-foreground">Total a pagar</dt>
                <dd className="mt-1 font-display text-xl font-bold text-foreground tabular-nums">
                  {formatCOP(createdOrder.total_cop)}
                </dd>
              </div>
              <div>
                <dt className="text-xs font-medium text-muted-foreground">Corte solicitado</dt>
                <dd className="mt-1 font-semibold text-foreground">
                  {createdOrder.product_name} × {createdOrder.quantity}
                </dd>
              </div>
              <div>
                <dt className="text-xs font-medium text-muted-foreground">Fecha y hora (Colombia)</dt>
                <dd className="mt-1 font-medium text-ink-secondary tabular-nums">
                  {formatDateBogota(createdOrder.created_at)}
                </dd>
              </div>
              <div className="sm:col-span-2">
                <dt className="text-xs font-medium text-muted-foreground">Dirección de entrega</dt>
                <dd className="mt-1 font-medium text-foreground">
                  {createdOrder.delivery_address}
                </dd>
              </div>
            </dl>

            <div className="flex justify-end">
              <button
                type="button"
                onClick={handleResetAndClose}
                className="inline-flex min-h-[44px] items-center justify-center rounded-lg bg-primary px-5 py-2.5 text-sm font-semibold text-primary-foreground transition-all hover:bg-primary-hover active:scale-[0.98]"
              >
                Volver al producto
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} noValidate className="mt-4 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-secondary-border bg-secondary-soft px-4 py-3 text-sm">
              <div>
                <span className="font-semibold text-foreground">{product.unit_label}</span>
                <span className="ml-2 text-muted-foreground tabular-nums">
                  {formatCOP(product.price_cop)} c/u
                </span>
              </div>
              <span className="font-mono text-xs font-semibold text-primary tabular-nums">
                Stock: {product.stock_units} uds
              </span>
            </div>

            {submitError && (
              <div
                role="alert"
                aria-live="polite"
                className="rounded-lg border border-destructive-border bg-destructive-surface px-4 py-3 text-sm font-medium text-destructive"
              >
                {submitError}
              </div>
            )}

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="space-y-1.5 sm:col-span-2">
                <label htmlFor="order-customer-name" className="block text-sm font-semibold text-foreground">
                  Nombre completo <span className="text-destructive">*</span>
                </label>
                <input
                  ref={nameInputRef}
                  id="order-customer-name"
                  type="text"
                  required
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  placeholder="Ej. María Fernanda Gómez"
                  aria-invalid={Boolean(fieldErrors.customer_name)}
                  className="min-h-[44px] w-full rounded-lg border border-border-strong bg-background px-3.5 py-2 text-sm text-foreground placeholder:text-placeholder"
                />
                {fieldErrors.customer_name && (
                  <p className="text-xs font-medium text-destructive">{fieldErrors.customer_name}</p>
                )}
              </div>

              <div className="space-y-1.5">
                <label htmlFor="order-customer-phone" className="block text-sm font-semibold text-foreground">
                  Teléfono o WhatsApp <span className="text-destructive">*</span>
                </label>
                <input
                  id="order-customer-phone"
                  type="tel"
                  required
                  value={customerPhone}
                  onChange={(e) => setCustomerPhone(e.target.value)}
                  placeholder="Ej. 3104567890"
                  aria-invalid={Boolean(fieldErrors.customer_phone)}
                  className="min-h-[44px] w-full rounded-lg border border-border-strong bg-background px-3.5 py-2 text-sm text-foreground tabular-nums placeholder:text-placeholder"
                />
                {fieldErrors.customer_phone && (
                  <p className="text-xs font-medium text-destructive">{fieldErrors.customer_phone}</p>
                )}
              </div>

              <div className="space-y-1.5">
                <label htmlFor="order-customer-email" className="block text-sm font-semibold text-foreground">
                  Correo (opcional)
                </label>
                <input
                  id="order-customer-email"
                  type="email"
                  value={customerEmail}
                  onChange={(e) => setCustomerEmail(e.target.value)}
                  placeholder="correo@ejemplo.co"
                  aria-invalid={Boolean(fieldErrors.customer_email)}
                  className="min-h-[44px] w-full rounded-lg border border-border-strong bg-background px-3.5 py-2 text-sm text-foreground placeholder:text-placeholder"
                />
                {fieldErrors.customer_email && (
                  <p className="text-xs font-medium text-destructive">{fieldErrors.customer_email}</p>
                )}
              </div>

              <div className="space-y-1.5 sm:col-span-2">
                <label htmlFor="order-delivery-address" className="block text-sm font-semibold text-foreground">
                  Dirección de entrega en Neiva / Huila <span className="text-destructive">*</span>
                </label>
                <input
                  id="order-delivery-address"
                  type="text"
                  required
                  value={deliveryAddress}
                  onChange={(e) => setDeliveryAddress(e.target.value)}
                  placeholder="Ej. Calle 10 # 5-25 Apto 302, Neiva"
                  aria-invalid={Boolean(fieldErrors.delivery_address)}
                  className="min-h-[44px] w-full rounded-lg border border-border-strong bg-background px-3.5 py-2 text-sm text-foreground placeholder:text-placeholder"
                />
                {fieldErrors.delivery_address && (
                  <p className="text-xs font-medium text-destructive">{fieldErrors.delivery_address}</p>
                )}
              </div>

              <div className="space-y-1.5">
                <label htmlFor="order-quantity" className="block text-sm font-semibold text-foreground">
                  Cantidad <span className="text-destructive">*</span>
                </label>
                <input
                  id="order-quantity"
                  type="number"
                  min={1}
                  max={maxQty}
                  step={1}
                  required
                  value={quantity}
                  onChange={(e) => {
                    const parsed = Number.parseInt(e.target.value, 10)
                    setQuantity(Number.isNaN(parsed) ? 0 : parsed)
                  }}
                  aria-invalid={Boolean(fieldErrors.quantity)}
                  className="min-h-[44px] w-full rounded-lg border border-border-strong bg-background px-3.5 py-2 text-sm text-foreground tabular-nums"
                />
                {fieldErrors.quantity && (
                  <p className="text-xs font-medium text-destructive">{fieldErrors.quantity}</p>
                )}
              </div>

              <div className="flex flex-col justify-center rounded-lg border border-border bg-surface-subtle px-4 py-2.5">
                <span className="text-xs font-medium text-muted-foreground">Total estimado</span>
                <span className="font-display text-xl font-bold text-foreground tabular-nums">
                  {formatCOP(liveTotal)}
                </span>
              </div>

              <div className="space-y-1.5 sm:col-span-2">
                <label htmlFor="order-notes" className="block text-sm font-semibold text-foreground">
                  Notas de entrega (opcional)
                </label>
                <textarea
                  id="order-notes"
                  rows={2}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Ej. Entregar antes del mediodía o empaque separado."
                  className="w-full rounded-lg border border-border-strong bg-background px-3.5 py-2 text-sm text-foreground placeholder:text-placeholder"
                />
              </div>
            </div>

            <div className="flex flex-col-reverse gap-2 border-t border-border pt-4 sm:flex-row sm:justify-end">
              <button
                type="button"
                onClick={onClose}
                disabled={submitting}
                className="inline-flex min-h-[44px] items-center justify-center rounded-lg border border-border bg-card px-4 py-2.5 text-sm font-semibold text-ink-secondary transition-colors hover:bg-muted hover:text-foreground disabled:opacity-50"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-lg bg-primary px-5 py-2.5 text-sm font-semibold text-primary-foreground transition-all hover:bg-primary-hover active:scale-[0.98] disabled:opacity-60"
              >
                {submitting ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                    <span>Registrando...</span>
                  </>
                ) : (
                  <>
                    <Send className="h-4 w-4" aria-hidden="true" />
                    <span>Confirmar pedido</span>
                  </>
                )}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  )
}
