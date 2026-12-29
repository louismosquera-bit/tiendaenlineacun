import type { CutType, OrderStatus } from '../types/api'

const copFormatter = new Intl.NumberFormat('es-CO', {
  style: 'currency',
  currency: 'COP',
  maximumFractionDigits: 0,
})

const bogotaDateFormatter = new Intl.DateTimeFormat('es-CO', {
  timeZone: 'America/Bogota',
  dateStyle: 'medium',
  timeStyle: 'short',
})

export function formatCOP(amount: number): string {
  return copFormatter.format(Math.round(amount))
}

export function formatWeight(grams: number): string {
  if (grams >= 1000 && grams % 100 === 0) {
    const kg = grams / 1000
    return `${kg.toLocaleString('es-CO', { maximumFractionDigits: 1 })} kg (${grams} g)`
  }
  return `${grams.toLocaleString('es-CO')} g`
}

export function formatDateBogota(isoUtc: string): string {
  const parsed = new Date(isoUtc)
  if (Number.isNaN(parsed.getTime())) {
    return isoUtc
  }
  return `${bogotaDateFormatter.format(parsed)} (COT)`
}

/**
 * Normaliza un número telefónico limpiando espacios, guiones y paréntesis
 * manteniendo exactamente la misma regla del backend.
 */
export function cleanPhone(raw: string): string {
  return raw.replace(/[\s\-()]/g, '')
}

export function isValidPhone(raw: string): boolean {
  const trimmed = raw.trim()
  if (trimmed.length === 0 || trimmed.length > 20) {
    return false
  }
  const normalized = cleanPhone(trimmed)
  return /^\+?\d{7,15}$/.test(normalized)
}

export function isValidEmailOptional(raw: string): boolean {
  const trimmed = raw.trim()
  if (trimmed === '') {
    return true
  }
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(trimmed)
}

export function isValidImageUrl(raw: string): boolean {
  const trimmed = raw.trim()
  if (trimmed === '') {
    return true
  }
  if (trimmed.length > 500) {
    return false
  }
  if (trimmed.startsWith('/images/')) {
    return !trimmed.includes('..')
  }
  try {
    const parsed = new URL(trimmed)
    return parsed.protocol === 'http:' || parsed.protocol === 'https:'
  } catch {
    return false
  }
}

export function slugify(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
}

export const CUT_TYPES: readonly CutType[] = [
  'Entero',
  'Pechuga',
  'Muslo y Contramuslo',
  'Alas',
  'Menudencias',
  'Cortes Especiales',
] as const

export interface PresetCutImage {
  label: string
  path: string
}

export const PRESET_CUT_IMAGES: readonly PresetCutImage[] = [
  { label: 'Pollo Entero', path: '/images/cuts/pollo-entero.jpg' },
  { label: 'Pechuga y Filetes', path: '/images/cuts/pechuga.jpg' },
  { label: 'Muslos y Contramuslos', path: '/images/cuts/muslos.jpg' },
  { label: 'Alas Frescas', path: '/images/cuts/alas.jpg' },
  { label: 'Menudencias y Caldos', path: '/images/cuts/menudencias.jpg' },
] as const

export const FALLBACK_CUT_IMAGE = '/images/cuts/pollo-entero.jpg'

const LEGACY_SVG_TO_PHOTO: Record<string, string> = {
  '/images/cuts/pollo-entero.svg': '/images/cuts/pollo-entero.jpg',
  '/images/cuts/pechuga.svg': '/images/cuts/pechuga.jpg',
  '/images/cuts/muslos.svg': '/images/cuts/muslos.jpg',
  '/images/cuts/alas.svg': '/images/cuts/alas.jpg',
  '/images/cuts/menudencias.svg': '/images/cuts/menudencias.jpg',
}

const CUT_TYPE_DEFAULT_PHOTO: Record<CutType, string> = {
  Entero: '/images/cuts/pollo-entero.jpg',
  Pechuga: '/images/cuts/pechuga.jpg',
  'Muslo y Contramuslo': '/images/cuts/muslos.jpg',
  Alas: '/images/cuts/alas.jpg',
  Menudencias: '/images/cuts/menudencias.jpg',
  'Cortes Especiales': '/images/cuts/pechuga.jpg',
}

/**
 * Resuelve la ruta fotográfica local para mostrar en UI, migrando automáticamente
 * las rutas SVG heredadas del backend hacia fotografía gastronómica real.
 */
export function resolveCutImageUrl(
  rawUrl: string | null | undefined,
  cutType?: CutType,
): string {
  const trimmed = rawUrl?.trim() ?? ''
  if (trimmed === '') {
    return cutType ? CUT_TYPE_DEFAULT_PHOTO[cutType] : FALLBACK_CUT_IMAGE
  }
  return LEGACY_SVG_TO_PHOTO[trimmed] ?? trimmed
}

export const ORDER_STATUS_LABELS: Record<OrderStatus, string> = {
  pendiente: 'Pendiente',
  confirmado: 'Confirmado',
  en_preparacion: 'En preparación',
  entregado: 'Entregado',
  cancelado: 'Cancelado',
}

export const ALLOWED_ORDER_TRANSITIONS: Record<OrderStatus, readonly OrderStatus[]> = {
  pendiente: ['pendiente', 'confirmado', 'en_preparacion', 'entregado', 'cancelado'],
  confirmado: ['confirmado', 'en_preparacion', 'entregado', 'cancelado'],
  en_preparacion: ['en_preparacion', 'entregado', 'cancelado'],
  entregado: ['entregado'],
  cancelado: ['cancelado'],
}

export function isTerminalOrderStatus(status: OrderStatus): boolean {
  return status === 'entregado' || status === 'cancelado'
}
