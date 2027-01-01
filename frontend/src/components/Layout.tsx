import { useState, type ReactNode } from 'react'
import { Link, NavLink } from 'react-router-dom'
import { Menu, X } from 'lucide-react'

interface LayoutProps {
  children: ReactNode
}

const NAV_ITEMS = [
  { to: '/', label: 'Catálogo', end: true },
  { to: '/admin/inventario', label: 'Inventario', end: false },
  { to: '/admin/pedidos', label: 'Pedidos', end: false },
] as const

export function Layout({ children }: LayoutProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false)

  return (
    <div className="flex min-h-[100dvh] flex-col bg-background text-foreground">
      <a href="#main-content" className="skip-link">
        Saltar al contenido principal
      </a>

      <header className="sticky top-0 z-40 border-b border-border bg-card/90 backdrop-blur-md">
        <div className="mx-auto flex h-[68px] max-w-7xl items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
          <Link
            to="/"
            onClick={() => setMobileMenuOpen(false)}
            className="flex min-h-[44px] items-center gap-2.5 rounded-lg px-1 text-foreground no-underline transition-opacity hover:opacity-85"
          >
            <img
              src="/images/brand-mark.svg"
              alt=""
              width={32}
              height={32}
              aria-hidden="true"
              className="h-8 w-8 shrink-0 rounded-lg"
            />
            <span className="font-display text-lg font-extrabold tracking-tight text-foreground">
              Avícola Los Andes
            </span>
          </Link>

          <nav aria-label="Navegación principal" className="hidden md:flex md:items-center md:gap-1">
            {NAV_ITEMS.map(({ to, label, end }) => (
              <NavLink
                key={to}
                to={to}
                end={end}
                className={({ isActive }) =>
                  `inline-flex min-h-[40px] items-center rounded-lg px-3.5 py-2 text-sm font-semibold whitespace-nowrap transition-colors ${
                    isActive
                      ? 'bg-secondary text-secondary-foreground'
                      : 'text-ink-secondary hover:bg-muted hover:text-foreground'
                  }`
                }
              >
                {label}
              </NavLink>
            ))}
          </nav>

          <button
            type="button"
            onClick={() => setMobileMenuOpen((prev) => !prev)}
            aria-expanded={mobileMenuOpen}
            aria-controls="mobile-nav"
            aria-label={mobileMenuOpen ? 'Cerrar menú de navegación' : 'Abrir menú de navegación'}
            className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg border border-border bg-card text-foreground transition-colors hover:bg-muted md:hidden"
          >
            {mobileMenuOpen ? (
              <X className="h-5 w-5" aria-hidden="true" />
            ) : (
              <Menu className="h-5 w-5" aria-hidden="true" />
            )}
          </button>
        </div>

        {mobileMenuOpen && (
          <nav
            id="mobile-nav"
            aria-label="Navegación móvil"
            className="border-t border-border bg-card px-4 py-3 md:hidden"
          >
            <div className="flex flex-col gap-1">
              {NAV_ITEMS.map(({ to, label, end }) => (
                <NavLink
                  key={to}
                  to={to}
                  end={end}
                  onClick={() => setMobileMenuOpen(false)}
                  className={({ isActive }) =>
                    `inline-flex min-h-[44px] items-center rounded-lg px-3.5 py-2.5 text-sm font-semibold transition-colors ${
                      isActive
                        ? 'bg-secondary text-secondary-foreground'
                        : 'text-ink-secondary hover:bg-muted hover:text-foreground'
                    }`
                  }
                >
                  {label}
                </NavLink>
              ))}
            </div>
          </nav>
        )}
      </header>

      <main
        id="main-content"
        className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6 sm:py-8 lg:px-8"
      >
        {children}
      </main>

      <footer className="mt-12 border-t border-border bg-card">
        <div className="mx-auto max-w-7xl space-y-6 px-4 py-8 sm:px-6 lg:px-8">
          <div className="flex flex-col gap-6 sm:flex-row sm:items-center sm:justify-between">
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <img
                  src="/images/brand-mark.svg"
                  alt=""
                  width={22}
                  height={22}
                  aria-hidden="true"
                  className="h-5 w-5 rounded"
                />
                <p className="font-display text-sm font-bold text-foreground">Avícola Los Andes</p>
              </div>
              <p className="text-sm text-muted-foreground">
                Cortes frescos bajo cadena de frío en el Huila · Precios en COP
              </p>
            </div>

            <nav aria-label="Enlaces del pie de página" className="flex flex-wrap items-center gap-x-6 gap-y-2 text-sm">
              {NAV_ITEMS.map(({ to, label }) => (
                <Link
                  key={to}
                  to={to}
                  className="font-medium text-ink-secondary transition-colors hover:text-primary"
                >
                  {label}
                </Link>
              ))}
            </nav>
          </div>

          <div className="flex flex-col gap-1.5 border-t border-border pt-4 text-xs text-muted-foreground sm:flex-row sm:items-center sm:justify-between">
            <p>
              Desarrollado por{' '}
              <span className="font-medium text-ink-secondary">Louis Alberto Mosquera Audor</span>{' '}
              y{' '}
              <span className="font-medium text-ink-secondary">Jorge Fernando Hios</span>
            </p>
            <p>Ingeniería Web · CUN · Ficha 56612</p>
          </div>
        </div>
      </footer>
    </div>
  )
}
