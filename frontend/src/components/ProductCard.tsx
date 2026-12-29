import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowRight } from 'lucide-react'
import type { Product } from '../types/api'
import {
  FALLBACK_CUT_IMAGE,
  formatCOP,
  formatWeight,
  resolveCutImageUrl,
} from '../lib/formatters'
import { StockBadge } from './StatusBadge'

interface ProductCardProps {
  product: Product
}

export function ProductCard({ product }: ProductCardProps) {
  const resolvedSrc = resolveCutImageUrl(product.image_url, product.cut_type)
  const [imgSrc, setImgSrc] = useState(resolvedSrc)

  useEffect(() => {
    setImgSrc(resolvedSrc)
  }, [resolvedSrc])

  return (
    <article className="group flex h-full flex-col overflow-hidden rounded-xl border border-border bg-card shadow-card transition-all duration-200 hover:-translate-y-0.5 hover:border-border-strong hover:shadow-elevated">
      <Link
        to={`/productos/${product.id}`}
        className="relative block aspect-[4/3] w-full overflow-hidden bg-surface-subtle focus-visible:outline-offset-[-3px]"
        tabIndex={-1}
        aria-hidden="true"
      >
        <img
          src={imgSrc}
          alt={`${product.name} — ${product.cut_type}`}
          loading="lazy"
          onError={() => {
            if (imgSrc !== FALLBACK_CUT_IMAGE) {
              setImgSrc(FALLBACK_CUT_IMAGE)
            }
          }}
          className="h-full w-full object-cover transition-transform duration-300 ease-out group-hover:scale-[1.035]"
        />
        <div className="pointer-events-none absolute right-2.5 top-2.5">
          <StockBadge stockUnits={product.stock_units} isAvailable={product.is_available} />
        </div>
      </Link>

      <div className="flex flex-1 flex-col p-4">
        <p className="text-xs font-medium text-muted-foreground">
          {product.category_name} · {product.cut_type}
        </p>

        <h2 className="mt-1.5 font-display text-[1.05rem] font-bold leading-snug tracking-tight text-foreground">
          <Link
            to={`/productos/${product.id}`}
            className="transition-colors hover:text-primary"
          >
            {product.name}
          </Link>
        </h2>

        <p className="mt-1.5 line-clamp-2 text-sm leading-relaxed text-muted-foreground">
          {product.description || 'Corte fresco seleccionado bajo cadena de frío.'}
        </p>

        <p className="mt-3 mb-4 text-xs font-medium text-ink-secondary tabular-nums">
          {formatWeight(product.weight_grams)} · {product.unit_label}
        </p>

        <div className="mt-auto flex items-end justify-between gap-3 border-t border-border pt-3.5">
          <div className="min-w-0">
            <span className="block text-[11px] font-medium text-muted-foreground">Precio COP</span>
            <span className="font-display text-lg font-extrabold tracking-tight text-foreground tabular-nums">
              {formatCOP(product.price_cop)}
            </span>
          </div>

          <Link
            to={`/productos/${product.id}`}
            className="inline-flex min-h-[40px] shrink-0 items-center justify-center gap-1.5 rounded-lg border border-secondary-border bg-secondary-soft px-3.5 py-2 text-sm font-semibold whitespace-nowrap text-primary transition-all hover:border-primary hover:bg-primary hover:text-primary-foreground active:scale-[0.98] group-hover:border-primary group-hover:bg-primary group-hover:text-primary-foreground"
          >
            <span>Ver corte</span>
            <ArrowRight
              className="h-4 w-4 transition-transform duration-200 group-hover:translate-x-0.5"
              aria-hidden="true"
            />
          </Link>
        </div>
      </div>
    </article>
  )
}
