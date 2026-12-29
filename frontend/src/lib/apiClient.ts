import type {
  AdminVerifyResponse,
  Category,
  CategoryCreate,
  CategoryListResponse,
  CategoryUpdate,
  DeleteResponse,
  ErrorDetail,
  ErrorEnvelope,
  HealthResponse,
  Order,
  OrderCreate,
  OrderStatus,
  OrderUpdate,
  PaginatedResponse,
  Product,
  ProductCreate,
  ProductUpdate,
} from '../types/api'

const BASE_URL = (import.meta.env.VITE_API_BASE_URL || 'http://localhost:8000').replace(
  /\/+$/,
  '',
)
const REQUEST_TIMEOUT_MS = 8000
const ADMIN_KEY_STORAGE = 'avicola_los_andes_admin_key'

export class ApiError extends Error {
  readonly status: number
  readonly code: string
  readonly details: ErrorDetail[]

  constructor(
    status: number,
    code: string,
    message: string,
    details: ErrorDetail[] = [],
  ) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.code = code
    this.details = details
  }
}

export function getStoredAdminKey(): string {
  try {
    return window.sessionStorage.getItem(ADMIN_KEY_STORAGE) ?? ''
  } catch {
    return ''
  }
}

export function setStoredAdminKey(key: string): void {
  try {
    if (key.trim() === '') {
      window.sessionStorage.removeItem(ADMIN_KEY_STORAGE)
    } else {
      window.sessionStorage.setItem(ADMIN_KEY_STORAGE, key.trim())
    }
  } catch {
    // Entornos sin sessionStorage disponible
  }
}

export function clearStoredAdminKey(): void {
  try {
    window.sessionStorage.removeItem(ADMIN_KEY_STORAGE)
  } catch {
    // Entornos sin sessionStorage disponible
  }
}

interface RequestOptions extends Omit<RequestInit, 'headers'> {
  requiresAdmin?: boolean
  adminKeyOverride?: string
  headers?: Record<string, string>
}

function isErrorEnvelope(payload: unknown): payload is ErrorEnvelope {
  if (typeof payload !== 'object' || payload === null) {
    return false
  }
  const candidate = payload as Partial<ErrorEnvelope>
  return (
    typeof candidate.error === 'object' &&
    candidate.error !== null &&
    typeof candidate.error.message === 'string'
  )
}

async function request<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const { requiresAdmin = false, adminKeyOverride, headers = {}, ...init } = options

  const controller = new AbortController()
  const timeoutId = window.setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS)

  const finalHeaders: Record<string, string> = {
    Accept: 'application/json',
    ...headers,
  }

  if (init.body !== undefined && !finalHeaders['Content-Type']) {
    finalHeaders['Content-Type'] = 'application/json'
  }

  if (requiresAdmin) {
    const key = adminKeyOverride ?? getStoredAdminKey()
    if (key.trim() !== '') {
      finalHeaders['X-Admin-Key'] = key.trim()
    }
  }

  try {
    const response = await fetch(`${BASE_URL}${path}`, {
      ...init,
      headers: finalHeaders,
      signal: controller.signal,
    })

    const rawText = await response.text()
    let parsed: unknown = null
    if (rawText.trim() !== '') {
      try {
        parsed = JSON.parse(rawText) as unknown
      } catch {
        parsed = null
      }
    }

    if (!response.ok) {
      if (isErrorEnvelope(parsed)) {
        throw new ApiError(
          response.status,
          parsed.error.code || 'API_ERROR',
          parsed.error.message,
          parsed.error.details ?? [],
        )
      }

      if (response.status === 401) {
        throw new ApiError(
          401,
          'UNAUTHORIZED',
          'Se requiere una clave administrativa válida (X-Admin-Key).',
        )
      }
      if (response.status === 403) {
        throw new ApiError(
          403,
          'FORBIDDEN',
          'La clave administrativa ingresada no es correcta.',
        )
      }
      if (response.status === 404) {
        throw new ApiError(404, 'NOT_FOUND', 'El recurso solicitado no existe.')
      }

      throw new ApiError(
        response.status,
        'HTTP_ERROR',
        `Ocurrió un error al comunicarse con el servidor (HTTP ${response.status}).`,
      )
    }

    return parsed as T
  } catch (error) {
    if (error instanceof ApiError) {
      throw error
    }
    if (error instanceof DOMException && error.name === 'AbortError') {
      throw new ApiError(
        408,
        'TIMEOUT',
        'La solicitud tardó demasiado tiempo en responder. Verifica si el backend está en línea.',
      )
    }
    throw new ApiError(
      0,
      'NETWORK_ERROR',
      'No fue posible conectar con el servidor de Avícola Los Andes. Verifica que el backend esté activo.',
    )
  } finally {
    window.clearTimeout(timeoutId)
  }
}

export function getApiBaseUrl(): string {
  return BASE_URL
}

export async function getHealth(): Promise<HealthResponse> {
  return request<HealthResponse>('/health')
}

export async function verifyAdminKey(adminKey: string): Promise<AdminVerifyResponse> {
  return request<AdminVerifyResponse>('/api/v1/admin/verify', {
    method: 'GET',
    requiresAdmin: true,
    adminKeyOverride: adminKey,
  })
}

// ============================================================================
// Categorías
// ============================================================================

export async function getCategories(activeOnly = false): Promise<CategoryListResponse> {
  const params = new URLSearchParams()
  if (activeOnly) {
    params.set('active_only', 'true')
  }
  const qs = params.toString()
  return request<CategoryListResponse>(`/api/v1/categories${qs ? `?${qs}` : ''}`)
}

export async function createCategory(payload: CategoryCreate): Promise<Category> {
  return request<Category>('/api/v1/categories', {
    method: 'POST',
    requiresAdmin: true,
    body: JSON.stringify(payload),
  })
}

export async function updateCategory(
  categoryId: number,
  payload: CategoryCreate,
): Promise<Category> {
  return request<Category>(`/api/v1/categories/${categoryId}`, {
    method: 'PUT',
    requiresAdmin: true,
    body: JSON.stringify(payload),
  })
}

export async function patchCategory(
  categoryId: number,
  payload: CategoryUpdate,
): Promise<Category> {
  return request<Category>(`/api/v1/categories/${categoryId}`, {
    method: 'PATCH',
    requiresAdmin: true,
    body: JSON.stringify(payload),
  })
}

export async function deleteCategory(categoryId: number): Promise<DeleteResponse> {
  return request<DeleteResponse>(`/api/v1/categories/${categoryId}`, {
    method: 'DELETE',
    requiresAdmin: true,
  })
}

// ============================================================================
// Productos
// ============================================================================

export interface ProductQueryParams {
  search?: string
  category_id?: number
  available_only?: boolean
  include_inactive?: boolean
  cut_type?: string
  page?: number
  page_size?: number
}

export async function getProducts(
  query: ProductQueryParams = {},
): Promise<PaginatedResponse<Product>> {
  const params = new URLSearchParams()
  if (query.search && query.search.trim() !== '') {
    params.set('search', query.search.trim())
  }
  if (query.category_id !== undefined) {
    params.set('category_id', String(query.category_id))
  }
  if (query.available_only) {
    params.set('available_only', 'true')
  }
  if (query.include_inactive) {
    params.set('include_inactive', 'true')
  }
  if (query.cut_type && query.cut_type.trim() !== '') {
    params.set('cut_type', query.cut_type.trim())
  }
  if (query.page !== undefined) {
    params.set('page', String(query.page))
  }
  if (query.page_size !== undefined) {
    params.set('page_size', String(query.page_size))
  }
  const qs = params.toString()
  return request<PaginatedResponse<Product>>(`/api/v1/products${qs ? `?${qs}` : ''}`)
}

export async function getProduct(productId: number): Promise<Product> {
  return request<Product>(`/api/v1/products/${productId}`)
}

export async function createProduct(payload: ProductCreate): Promise<Product> {
  return request<Product>('/api/v1/products', {
    method: 'POST',
    requiresAdmin: true,
    body: JSON.stringify(payload),
  })
}

export async function updateProduct(
  productId: number,
  payload: ProductCreate,
): Promise<Product> {
  return request<Product>(`/api/v1/products/${productId}`, {
    method: 'PUT',
    requiresAdmin: true,
    body: JSON.stringify(payload),
  })
}

export async function patchProduct(
  productId: number,
  payload: ProductUpdate,
): Promise<Product> {
  return request<Product>(`/api/v1/products/${productId}`, {
    method: 'PATCH',
    requiresAdmin: true,
    body: JSON.stringify(payload),
  })
}

export async function deleteProduct(productId: number): Promise<DeleteResponse> {
  return request<DeleteResponse>(`/api/v1/products/${productId}`, {
    method: 'DELETE',
    requiresAdmin: true,
  })
}

// ============================================================================
// Pedidos (Flujo directo sin carrito)
// ============================================================================

export interface OrderQueryParams {
  status?: OrderStatus | ''
  search?: string
  page?: number
  page_size?: number
}

export async function getOrders(
  query: OrderQueryParams = {},
): Promise<PaginatedResponse<Order>> {
  const params = new URLSearchParams()
  if (query.status) {
    params.set('status', query.status)
  }
  if (query.search && query.search.trim() !== '') {
    params.set('search', query.search.trim())
  }
  if (query.page !== undefined) {
    params.set('page', String(query.page))
  }
  if (query.page_size !== undefined) {
    params.set('page_size', String(query.page_size))
  }
  const qs = params.toString()
  return request<PaginatedResponse<Order>>(`/api/v1/orders${qs ? `?${qs}` : ''}`, {
    requiresAdmin: true,
  })
}

export async function createOrder(payload: OrderCreate): Promise<Order> {
  return request<Order>('/api/v1/orders', {
    method: 'POST',
    body: JSON.stringify(payload),
  })
}

export async function patchOrder(orderId: number, payload: OrderUpdate): Promise<Order> {
  return request<Order>(`/api/v1/orders/${orderId}`, {
    method: 'PATCH',
    requiresAdmin: true,
    body: JSON.stringify(payload),
  })
}

export async function deleteOrder(orderId: number): Promise<DeleteResponse> {
  return request<DeleteResponse>(`/api/v1/orders/${orderId}`, {
    method: 'DELETE',
    requiresAdmin: true,
  })
}
