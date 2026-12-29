import type { OrderStatus } from '../types/api'
import { ORDER_STATUS_LABELS } from '../lib/formatters'

interface StockBadgeProps {
  stockUnits: number
  isAvailable: boolean
}

export function StockBadge({ stockUnits, isAvailable }: StockBadgeProps) {
  if (!isAvailable) {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full border border-border bg-surface-subtle/95 px-2.5 py-1 text-xs font-semibold text-ink-secondary backdrop-blur-xs">
        <span className="h-1.5 w-1.5 rounded-full bg-ink-secondary/60" aria-hidden="true" />
        <span>No disponible</span>
      </span>
    )
  }

  if (stockUnits <= 0) {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full border border-destructive-border bg-destructive-surface/95 px-2.5 py-1 text-xs font-semibold text-destructive backdrop-blur-xs">
        <span className="h-1.5 w-1.5 rounded-full bg-destructive" aria-hidden="true" />
        <span>Agotado</span>
      </span>
    )
  }

  if (stockUnits <= 5) {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full border border-warning-border bg-warning-surface/95 px-2.5 py-1 text-xs font-semibold text-warning tabular-nums backdrop-blur-xs">
        <span className="h-1.5 w-1.5 rounded-full bg-warning" aria-hidden="true" />
        <span>Últimas {stockUnits} uds</span>
      </span>
    )
  }

  return (
    <span className="inline-flex items-center gap-1.5 rounded-full border border-success-border bg-success-surface/95 px-2.5 py-1 text-xs font-semibold text-success tabular-nums backdrop-blur-xs">
      <span className="h-1.5 w-1.5 rounded-full bg-success" aria-hidden="true" />
      <span>{stockUnits} uds disp.</span>
    </span>
  )
}

interface OrderStatusBadgeProps {
  status: OrderStatus
}

const ORDER_STATUS_STYLES: Record<OrderStatus, { badge: string; dot: string }> = {
  pendiente: {
    badge: 'border-warning-border bg-warning-surface text-warning',
    dot: 'bg-warning',
  },
  confirmado: {
    badge: 'border-info-border bg-info-surface text-info',
    dot: 'bg-info',
  },
  en_preparacion: {
    badge: 'border-secondary-border bg-secondary text-secondary-foreground',
    dot: 'bg-primary',
  },
  entregado: {
    badge: 'border-success-border bg-success-surface text-success',
    dot: 'bg-success',
  },
  cancelado: {
    badge: 'border-destructive-border bg-destructive-surface text-destructive',
    dot: 'bg-destructive',
  },
}

export function OrderStatusBadge({ status }: OrderStatusBadgeProps) {
  const style = ORDER_STATUS_STYLES[status]
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-semibold whitespace-nowrap ${style.badge}`}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${style.dot}`} aria-hidden="true" />
      <span>{ORDER_STATUS_LABELS[status]}</span>
    </span>
  )
}
