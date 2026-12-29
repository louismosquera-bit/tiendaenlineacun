import { useEffect, useId, type ReactNode } from 'react'
import { X } from 'lucide-react'

interface SlideOverDrawerProps {
  isOpen: boolean
  title: string
  subtitle?: string
  onClose: () => void
  disableClose?: boolean
  children: ReactNode
}

export function SlideOverDrawer({
  isOpen,
  title,
  subtitle,
  onClose,
  disableClose = false,
  children,
}: SlideOverDrawerProps) {
  const titleId = useId()

  useEffect(() => {
    if (!isOpen) {
      return
    }
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !disableClose) {
        onClose()
      }
    }

    window.addEventListener('keydown', handleKeyDown)
    return () => {
      document.body.style.overflow = previousOverflow
      window.removeEventListener('keydown', handleKeyDown)
    }
  }, [isOpen, onClose, disableClose])

  if (!isOpen) {
    return null
  }

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-foreground/45 backdrop-blur-[2px] animate-overlay-in"
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
      onClick={(event) => {
        if (event.target === event.currentTarget && !disableClose) {
          onClose()
        }
      }}
    >
      <div className="flex h-full w-full max-w-lg flex-col border-l border-border bg-card shadow-drawer animate-drawer-in">
        <header className="flex shrink-0 items-start justify-between gap-4 border-b border-border px-5 py-4 sm:px-6">
          <div className="min-w-0">
            {subtitle && (
              <p className="font-mono text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">
                {subtitle}
              </p>
            )}
            <h2
              id={titleId}
              className="mt-0.5 font-display text-xl font-bold tracking-tight text-foreground"
            >
              {title}
            </h2>
          </div>

          <button
            type="button"
            onClick={onClose}
            disabled={disableClose}
            aria-label="Cerrar panel lateral"
            className="inline-flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-lg border border-border bg-card text-muted-foreground transition-colors hover:bg-muted hover:text-foreground disabled:opacity-50"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </header>

        <div className="flex-1 overflow-y-auto px-5 py-5 sm:px-6">{children}</div>
      </div>
    </div>
  )
}
