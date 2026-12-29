export type CutType =
  | 'Entero'
  | 'Pechuga'
  | 'Muslo y Contramuslo'
  | 'Alas'
  | 'Menudencias'
  | 'Cortes Especiales'

export type OrderStatus =
  | 'pendiente'
  | 'confirmado'
  | 'en_preparacion'
  | 'entregado'
  | 'cancelado'

export interface Category {
  id: number
  name: string
  slug: string
  description: string
  is_active: boolean
  created_at: string
  updated_at: string
}

export interface CategoryCreate {
  name: string
  slug?: string
  description?: string
  is_active?: boolean
}

export interface CategoryUpdate {
  name?: string
  slug?: string
  description?: string
  is_active?: boolean
}

export interface CategoryListResponse {
  items: Category[]
  total: number
}

export interface Product {
  id: number
  category_id: number
  category_name: string
  name: string
  slug: string
  description: string
  cut_type: CutType
  unit_label: string
  weight_grams: number
  price_cop: number
  stock_units: number
  is_available: boolean
  image_url: string
  created_at: string
  updated_at: string
}

export interface ProductCreate {
  category_id: number
  name: string
  slug?: string
  description?: string
  cut_type: CutType
  unit_label: string
  weight_grams: number
  price_cop: number
  stock_units: number
  is_available?: boolean
  image_url?: string
}

export interface ProductUpdate {
  category_id?: number
  name?: string
  slug?: string
  description?: string
  cut_type?: CutType
  unit_label?: string
  weight_grams?: number
  price_cop?: number
  stock_units?: number
  is_available?: boolean
  image_url?: string
}

export interface PaginatedResponse<T> {
  items: T[]
  total: number
  page: number
  page_size: number
}

export interface Order {
  id: number
  order_code: string
  product_id: number
  product_name: string
  customer_name: string
  customer_phone: string
  customer_email: string
  delivery_address: string
  quantity: number
  unit_price_cop: number
  total_cop: number
  status: OrderStatus
  notes: string
  created_at: string
  updated_at: string
}

export interface OrderCreate {
  product_id: number
  customer_name: string
  customer_phone: string
  customer_email?: string
  delivery_address: string
  quantity: number
  notes?: string
}

export interface OrderUpdate {
  customer_name?: string
  customer_phone?: string
  customer_email?: string
  delivery_address?: string
  status?: OrderStatus
  notes?: string
}

export interface ErrorDetail {
  field?: string
  issue: string
}

export interface ErrorEnvelope {
  error: {
    code: string
    message: string
    details?: ErrorDetail[]
  }
}

export interface DeleteResponse {
  deleted: boolean
  id: number
}

export interface AdminVerifyResponse {
  authenticated: boolean
}

export interface HealthResponse {
  status: string
  service: string
  database: string
  timestamp: string
}
