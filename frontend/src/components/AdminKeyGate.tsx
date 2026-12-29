import { useEffect, useState, type FormEvent, type ReactNode } from 'react'
import { Eye, EyeOff, KeyRound, Loader2, LogOut, ShieldCheck } from 'lucide-react'
import {
  ApiError,
  clearStoredAdminKey,
  getStoredAdminKey,
  setStoredAdminKey,
  verifyAdminKey,
} from '../lib/apiClient'

interface AdminKeyGateProps {
  sectionTitle: string
  children: ReactNode
}

export function AdminKeyGate({ sectionTitle, children }: AdminKeyGateProps) {
  const [inputKey, setInputKey] = useState(() => getStoredAdminKey())
  const [showKey, setShowKey] = useState(false)
  const [verified, setVerified] = useState(false)
  const [checking, setChecking] = useState(() => getStoredAdminKey().trim() !== '')
  const [errorMessage, setErrorMessage] = useState<string | null>(null)

  useEffect(() => {
    const existing = getStoredAdminKey().trim()
    if (!existing) {
      setChecking(false)
      setVerified(false)
      return
    }

    let cancelled = false
    setChecking(true)
    verifyAdminKey(existing)
      .then(() => {
        if (!cancelled) {
          setVerified(true)
          setErrorMessage(null)
        }
      })
      .catch((error) => {
        if (!cancelled) {
          clearStoredAdminKey()
          setVerified(false)
          if (error instanceof ApiError) {
            setErrorMessage(error.message)
          } else {
            setErrorMessage('No fue posible validar la clave administrativa.')
          }
        }
      })
      .finally(() => {
        if (!cancelled) {
          setChecking(false)
        }
      })

    return () => {
      cancelled = true
    }
  }, [])

  async function handleVerify(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const trimmed = inputKey.trim()
    if (!trimmed) {
      setErrorMessage('Ingresa la clave administrativa (X-Admin-Key) para continuar.')
      return
    }

    setChecking(true)
    setErrorMessage(null)
    try {
      await verifyAdminKey(trimmed)
      setStoredAdminKey(trimmed)
      setVerified(true)
    } catch (error) {
      clearStoredAdminKey()
      setVerified(false)
      if (error instanceof ApiError) {
        if (error.status === 401 || error.status === 403) {
          setErrorMessage(
            'Clave administrativa incorrecta o rechazada por el servidor. Verifica e intenta de nuevo.',
          )
        } else {
          setErrorMessage(error.message)
        }
      } else {
        setErrorMessage('No fue posible validar la clave administrativa.')
      }
    } finally {
      setChecking(false)
    }
  }

  function handleLogout() {
    clearStoredAdminKey()
    setInputKey('')
    setVerified(false)
    setErrorMessage(null)
  }

  if (checking && !verified) {
    return (
      <div
        aria-busy="true"
        aria-label="Validando sesión administrativa"
        className="mx-auto my-8 max-w-md space-y-4 rounded-xl border border-border bg-card p-7 shadow-card"
      >
        <div className="flex items-center gap-3">
          <div className="h-11 w-11 animate-pulse rounded-lg bg-surface-subtle" />
          <div className="flex-1 space-y-2">
            <div className="h-3 w-24 animate-pulse rounded bg-surface-subtle" />
            <div className="h-5 w-48 animate-pulse rounded bg-surface-subtle" />
          </div>
        </div>
        <div className="h-10 w-full animate-pulse rounded-lg bg-surface-subtle" />
        <div className="h-11 w-full animate-pulse rounded-lg bg-surface-subtle" />
      </div>
    )
  }

  if (!verified) {
    return (
      <section
        aria-labelledby="admin-gate-title"
        className="mx-auto my-6 max-w-md rounded-xl border border-border bg-card p-6 shadow-card animate-fade-up sm:p-8"
      >
        <div className="flex items-center gap-3.5">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-secondary text-primary">
            <KeyRound className="h-5 w-5" aria-hidden="true" />
          </span>
          <div>
            <p className="font-mono text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">
              Acceso protegido
            </p>
            <h1 id="admin-gate-title" className="font-display text-xl font-bold tracking-tight text-foreground">
              {sectionTitle}
            </h1>
          </div>
        </div>

        <p className="mt-4 text-sm leading-relaxed text-muted-foreground">
          Ingresa la clave administrativa (
          <code className="rounded bg-surface-subtle px-1.5 py-0.5 font-mono text-xs text-foreground">
            X-Admin-Key
          </code>
          ) configurada en el servidor para operar la tienda.
        </p>

        {import.meta.env.DEV && (
          <div className="mt-4 rounded-lg border border-secondary-border bg-secondary-soft px-3.5 py-2.5 text-xs text-ink-secondary">
            <span className="font-semibold text-foreground">Entorno local:</span> clave por defecto{' '}
            <code className="rounded bg-card px-1.5 py-0.5 font-mono text-[11px] font-semibold text-primary">
              cun-avicola-admin-2026
            </code>
          </div>
        )}

        {errorMessage && (
          <div
            role="alert"
            aria-live="polite"
            className="mt-4 rounded-lg border border-destructive-border bg-destructive-surface px-3.5 py-2.5 text-sm font-medium text-destructive"
          >
            {errorMessage}
          </div>
        )}

        <form onSubmit={handleVerify} className="mt-5 space-y-4">
          <div className="space-y-1.5">
            <label htmlFor="admin-key-input" className="block text-sm font-semibold text-foreground">
              Clave administrativa
            </label>
            <div className="relative flex items-center">
              <input
                id="admin-key-input"
                type={showKey ? 'text' : 'password'}
                value={inputKey}
                onChange={(e) => setInputKey(e.target.value)}
                placeholder="Ingresa la clave"
                autoComplete="current-password"
                className="min-h-[44px] w-full rounded-lg border border-border-strong bg-background py-2 pl-3.5 pr-12 font-mono text-sm text-foreground placeholder:font-sans placeholder:text-placeholder"
              />
              <button
                type="button"
                onClick={() => setShowKey((prev) => !prev)}
                aria-label={showKey ? 'Ocultar clave' : 'Mostrar clave'}
                className="absolute right-0 inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
              >
                {showKey ? (
                  <EyeOff className="h-4 w-4" aria-hidden="true" />
                ) : (
                  <Eye className="h-4 w-4" aria-hidden="true" />
                )}
              </button>
            </div>
          </div>

          <button
            type="submit"
            disabled={checking}
            className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-lg bg-primary px-5 py-2.5 text-sm font-semibold text-primary-foreground transition-all hover:bg-primary-hover active:scale-[0.98] disabled:opacity-60"
          >
            {checking ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                <span>Verificando...</span>
              </>
            ) : (
              <span>Ingresar al panel</span>
            )}
          </button>
        </form>
      </section>
    )
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-secondary-border bg-secondary-soft px-4 py-2.5 text-sm">
        <div className="flex items-center gap-2 text-secondary-foreground">
          <ShieldCheck className="h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
          <span className="font-semibold">Sesión administrativa activa</span>
          <span className="hidden text-muted-foreground sm:inline">· {sectionTitle}</span>
        </div>

        <button
          type="button"
          onClick={handleLogout}
          className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-secondary-border bg-card px-3 py-1.5 text-xs font-semibold text-ink-secondary transition-colors hover:bg-secondary hover:text-secondary-foreground"
        >
          <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Cerrar sesión</span>
        </button>
      </div>

      {children}
    </div>
  )
}
