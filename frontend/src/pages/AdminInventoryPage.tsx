import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react'
import {
  AlertCircle,
  CheckCircle2,
  FolderKanban,
  Package,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  Trash2,
} from 'lucide-react'
import type { Category, CutType, Product } from '../types/api'
import {
  ApiError,
  createCategory,
  createProduct,
  deleteCategory,
  deleteProduct,
  getCategories,
  getProducts,
  updateCategory,
  updateProduct,
} from '../lib/apiClient'
import {
  CUT_TYPES,
  FALLBACK_CUT_IMAGE,
  PRESET_CUT_IMAGES,
  formatCOP,
  formatWeight,
  isValidImageUrl,
  resolveCutImageUrl,
  slugify,
} from '../lib/formatters'
import { AdminKeyGate } from '../components/AdminKeyGate'
import { SlideOverDrawer } from '../components/SlideOverDrawer'
import { StockBadge } from '../components/StatusBadge'

type InventoryTab = 'products' | 'categories'

interface CategoryFormState {
  name: string
  slug: string
  description: string
  is_active: boolean
}

interface ProductFormState {
  category_id: string
  name: string
  slug: string
  description: string
  cut_type: CutType
  unit_label: string
  weight_grams: string
  price_cop: string
  stock_units: string
  is_available: boolean
  image_url: string
}

const EMPTY_CATEGORY_FORM: CategoryFormState = {
  name: '',
  slug: '',
  description: '',
  is_active: true,
}

const EMPTY_PRODUCT_FORM: ProductFormState = {
  category_id: '',
  name: '',
  slug: '',
  description: '',
  cut_type: 'Pechuga',
  unit_label: '',
  weight_grams: '500',
  price_cop: '14000',
  stock_units: '10',
  is_available: true,
  image_url: '/images/cuts/pechuga.jpg',
}

const SKELETON_ROWS = Array.from({ length: 6 }, (_, i) => i)

function InventoryContent() {
  const [activeTab, setActiveTab] = useState<InventoryTab>('products')
  const [categories, setCategories] = useState<Category[]>([])
  const [products, setProducts] = useState<Product[]>([])
  const [searchQuery, setSearchQuery] = useState('')
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(
    null,
  )

  // Slide-over categoría
  const [categoryDrawerOpen, setCategoryDrawerOpen] = useState(false)
  const [editingCategoryId, setEditingCategoryId] = useState<number | null>(null)
  const [categoryForm, setCategoryForm] = useState<CategoryFormState>(EMPTY_CATEGORY_FORM)
  const [categoryError, setCategoryError] = useState<string | null>(null)
  const [savingCategory, setSavingCategory] = useState(false)
  const [confirmDeleteCategoryId, setConfirmDeleteCategoryId] = useState<number | null>(null)

  // Slide-over producto
  const [productDrawerOpen, setProductDrawerOpen] = useState(false)
  const [editingProductId, setEditingProductId] = useState<number | null>(null)
  const [productForm, setProductForm] = useState<ProductFormState>(EMPTY_PRODUCT_FORM)
  const [productError, setProductError] = useState<string | null>(null)
  const [savingProduct, setSavingProduct] = useState(false)
  const [confirmDeleteProductId, setConfirmDeleteProductId] = useState<number | null>(null)

  const loadData = useCallback(async () => {
    setLoading(true)
    setLoadError(null)
    try {
      const [catRes, prodRes] = await Promise.all([
        getCategories(false),
        getProducts({ include_inactive: true, page: 1, page_size: 100 }),
      ])
      setCategories(catRes.items)
      setProducts(prodRes.items)
    } catch (error) {
      if (error instanceof ApiError) {
        setLoadError(error.message)
      } else {
        setLoadError('No fue posible cargar el inventario administrativo.')
      }
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void loadData()
  }, [loadData])

  const lowStockCount = useMemo(
    () => products.filter((p) => p.is_available && p.stock_units <= 5).length,
    [products],
  )
  const activeCategoriesCount = useMemo(
    () => categories.filter((c) => c.is_active).length,
    [categories],
  )

  const filteredProducts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    if (!q) return products
    return products.filter(
      (p) =>
        p.name.toLowerCase().includes(q) ||
        p.category_name.toLowerCase().includes(q) ||
        p.cut_type.toLowerCase().includes(q),
    )
  }, [products, searchQuery])

  const filteredCategories = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    if (!q) return categories
    return categories.filter(
      (c) => c.name.toLowerCase().includes(q) || c.slug.toLowerCase().includes(q),
    )
  }, [categories, searchQuery])

  function openNewCategoryDrawer() {
    setEditingCategoryId(null)
    setCategoryForm(EMPTY_CATEGORY_FORM)
    setCategoryError(null)
    setCategoryDrawerOpen(true)
  }

  function startEditCategory(cat: Category) {
    setEditingCategoryId(cat.id)
    setCategoryForm({
      name: cat.name,
      slug: cat.slug,
      description: cat.description,
      is_active: cat.is_active,
    })
    setCategoryError(null)
    setFeedback(null)
    setCategoryDrawerOpen(true)
  }

  function closeCategoryDrawer() {
    if (savingCategory) return
    setCategoryDrawerOpen(false)
    setEditingCategoryId(null)
    setCategoryError(null)
  }

  async function handleSubmitCategory(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setCategoryError(null)
    setFeedback(null)

    const name = categoryForm.name.trim()
    if (name.length < 2) {
      setCategoryError('El nombre de la categoría debe tener al menos 2 caracteres.')
      return
    }
    const slug = categoryForm.slug.trim() || slugify(name)
    if (slug.length < 2) {
      setCategoryError('El slug debe contener al menos 2 caracteres alfanuméricos.')
      return
    }

    setSavingCategory(true)
    try {
      const payload = {
        name,
        slug,
        description: categoryForm.description.trim(),
        is_active: categoryForm.is_active,
      }
      if (editingCategoryId !== null) {
        await updateCategory(editingCategoryId, payload)
        setFeedback({ type: 'success', text: `Categoría "${name}" actualizada.` })
      } else {
        await createCategory(payload)
        setFeedback({ type: 'success', text: `Categoría "${name}" creada.` })
      }
      setCategoryDrawerOpen(false)
      setEditingCategoryId(null)
      setCategoryForm(EMPTY_CATEGORY_FORM)
      await loadData()
    } catch (error) {
      if (error instanceof ApiError) {
        setCategoryError(error.message)
      } else {
        setCategoryError('Error inesperado al guardar la categoría.')
      }
    } finally {
      setSavingCategory(false)
    }
  }

  async function handleDeleteCategory(categoryId: number) {
    setFeedback(null)
    try {
      await deleteCategory(categoryId)
      setConfirmDeleteCategoryId(null)
      if (editingCategoryId === categoryId) {
        setCategoryDrawerOpen(false)
        setEditingCategoryId(null)
      }
      setFeedback({ type: 'success', text: 'Categoría eliminada del sistema.' })
      await loadData()
    } catch (error) {
      setConfirmDeleteCategoryId(null)
      if (error instanceof ApiError) {
        setFeedback({ type: 'error', text: error.message })
      } else {
        setFeedback({ type: 'error', text: 'No se pudo eliminar la categoría.' })
      }
    }
  }

  function openNewProductDrawer() {
    setEditingProductId(null)
    setProductForm({
      ...EMPTY_PRODUCT_FORM,
      category_id: categories.length > 0 ? String(categories[0].id) : '',
    })
    setProductError(null)
    setProductDrawerOpen(true)
  }

  function startEditProduct(prod: Product) {
    setEditingProductId(prod.id)
    setProductForm({
      category_id: String(prod.category_id),
      name: prod.name,
      slug: prod.slug,
      description: prod.description,
      cut_type: prod.cut_type,
      unit_label: prod.unit_label,
      weight_grams: String(prod.weight_grams),
      price_cop: String(prod.price_cop),
      stock_units: String(prod.stock_units),
      is_available: prod.is_available,
      image_url: resolveCutImageUrl(prod.image_url, prod.cut_type),
    })
    setProductError(null)
    setFeedback(null)
    setProductDrawerOpen(true)
  }

  function closeProductDrawer() {
    if (savingProduct) return
    setProductDrawerOpen(false)
    setEditingProductId(null)
    setProductError(null)
  }

  async function handleSubmitProduct(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setProductError(null)
    setFeedback(null)

    const categoryId = Number(productForm.category_id)
    const name = productForm.name.trim()
    const unitLabel = productForm.unit_label.trim()
    const weightGrams = Number(productForm.weight_grams)
    const priceCop = Number(productForm.price_cop)
    const stockUnits = Number(productForm.stock_units)
    const imageUrl = productForm.image_url.trim()

    if (!Number.isInteger(categoryId) || categoryId <= 0) {
      setProductError('Selecciona una categoría válida.')
      return
    }
    if (name.length < 3) {
      setProductError('El nombre del producto debe tener al menos 3 caracteres.')
      return
    }
    if (unitLabel.length < 2) {
      setProductError('Indica la presentación del producto (ej. Bandeja 500 g).')
      return
    }
    if (!Number.isInteger(weightGrams) || weightGrams <= 0) {
      setProductError('El peso en gramos debe ser un entero mayor a 0.')
      return
    }
    if (!Number.isInteger(priceCop) || priceCop <= 0) {
      setProductError('El precio en COP debe ser un entero positivo mayor a 0.')
      return
    }
    if (!Number.isInteger(stockUnits) || stockUnits < 0) {
      setProductError('El stock debe ser un número entero mayor o igual a 0.')
      return
    }
    if (!isValidImageUrl(imageUrl)) {
      setProductError(
        'La URL de imagen debe comenzar por /images/, http:// o https:// (o dejarse vacía).',
      )
      return
    }

    const slug = productForm.slug.trim() || slugify(name)

    setSavingProduct(true)
    try {
      const payload = {
        category_id: categoryId,
        name,
        slug,
        description: productForm.description.trim(),
        cut_type: productForm.cut_type,
        unit_label: unitLabel,
        weight_grams: weightGrams,
        price_cop: priceCop,
        stock_units: stockUnits,
        is_available: productForm.is_available,
        image_url: imageUrl,
      }

      if (editingProductId !== null) {
        await updateProduct(editingProductId, payload)
        setFeedback({ type: 'success', text: `Producto "${name}" actualizado.` })
      } else {
        await createProduct(payload)
        setFeedback({ type: 'success', text: `Producto "${name}" agregado al catálogo.` })
      }
      setProductDrawerOpen(false)
      setEditingProductId(null)
      await loadData()
    } catch (error) {
      if (error instanceof ApiError) {
        setProductError(error.message)
      } else {
        setProductError('Error inesperado al guardar el producto.')
      }
    } finally {
      setSavingProduct(false)
    }
  }

  async function handleDeleteProduct(productId: number) {
    setFeedback(null)
    try {
      await deleteProduct(productId)
      setConfirmDeleteProductId(null)
      if (editingProductId === productId) {
        setProductDrawerOpen(false)
        setEditingProductId(null)
      }
      setFeedback({ type: 'success', text: 'Producto eliminado correctamente.' })
      await loadData()
    } catch (error) {
      setConfirmDeleteProductId(null)
      if (error instanceof ApiError) {
        setFeedback({ type: 'error', text: error.message })
      } else {
        setFeedback({ type: 'error', text: 'No se pudo eliminar el producto.' })
      }
    }
  }

  const isPresetImage = PRESET_CUT_IMAGES.some((item) => item.path === productForm.image_url)

  return (
    <div className="space-y-6">
      {/* Encabezado */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="font-display text-2xl font-extrabold tracking-tight text-foreground sm:text-3xl">
            Inventario
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Control de categorías, precios en COP, stock y disponibilidad de cortes.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void loadData()}
            className="inline-flex min-h-[42px] items-center justify-center gap-2 rounded-lg border border-border bg-card px-3.5 py-2 text-sm font-semibold text-ink-secondary transition-colors hover:border-border-strong hover:text-foreground"
          >
            <RefreshCw className="h-4 w-4" aria-hidden="true" />
            <span>Actualizar</span>
          </button>

          <button
            type="button"
            onClick={activeTab === 'products' ? openNewProductDrawer : openNewCategoryDrawer}
            className="inline-flex min-h-[42px] items-center justify-center gap-2 rounded-lg bg-primary px-4 py-2 text-sm font-semibold whitespace-nowrap text-primary-foreground shadow-card transition-all hover:bg-primary-hover active:scale-[0.98]"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            <span>{activeTab === 'products' ? 'Nuevo producto' : 'Nueva categoría'}</span>
          </button>
        </div>
      </div>

      {/* Métricas operativas compactas */}
      <dl className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div className="rounded-xl border border-border bg-card px-4 py-3.5 shadow-card">
          <dt className="text-xs font-medium text-muted-foreground">Total cortes</dt>
          <dd className="mt-1 font-display text-2xl font-extrabold text-foreground tabular-nums">
            {loading ? '—' : products.length}
          </dd>
        </div>
        <div className="rounded-xl border border-border bg-card px-4 py-3.5 shadow-card">
          <dt className="text-xs font-medium text-muted-foreground">Stock bajo (≤ 5 uds)</dt>
          <dd
            className={`mt-1 font-display text-2xl font-extrabold tabular-nums ${
              !loading && lowStockCount > 0 ? 'text-warning' : 'text-foreground'
            }`}
          >
            {loading ? '—' : lowStockCount}
          </dd>
        </div>
        <div className="rounded-xl border border-border bg-card px-4 py-3.5 shadow-card">
          <dt className="text-xs font-medium text-muted-foreground">Categorías activas</dt>
          <dd className="mt-1 font-display text-2xl font-extrabold text-foreground tabular-nums">
            {loading ? '—' : activeCategoriesCount}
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

      {/* Barra de pestañas + buscador */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div
          role="tablist"
          aria-label="Secciones de inventario"
          className="inline-flex w-fit rounded-lg border border-border bg-surface-subtle p-1"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'products'}
            onClick={() => {
              setActiveTab('products')
              setSearchQuery('')
            }}
            className={`inline-flex min-h-[38px] items-center gap-2 rounded-md px-3.5 py-1.5 text-sm font-semibold whitespace-nowrap transition-colors ${
              activeTab === 'products'
                ? 'bg-card text-foreground shadow-card'
                : 'text-muted-foreground hover:text-foreground'
            }`}
          >
            <Package className="h-4 w-4" aria-hidden="true" />
            <span>Productos ({products.length})</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'categories'}
            onClick={() => {
              setActiveTab('categories')
              setSearchQuery('')
            }}
            className={`inline-flex min-h-[38px] items-center gap-2 rounded-md px-3.5 py-1.5 text-sm font-semibold whitespace-nowrap transition-colors ${
              activeTab === 'categories'
                ? 'bg-card text-foreground shadow-card'
                : 'text-muted-foreground hover:text-foreground'
            }`}
          >
            <FolderKanban className="h-4 w-4" aria-hidden="true" />
            <span>Categorías ({categories.length})</span>
          </button>
        </div>

        <div className="relative w-full sm:w-72">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
            aria-hidden="true"
          />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            aria-label={activeTab === 'products' ? 'Filtrar productos' : 'Filtrar categorías'}
            placeholder={
              activeTab === 'products' ? 'Filtrar por nombre o corte...' : 'Filtrar por nombre o slug...'
            }
            className="min-h-[42px] w-full rounded-lg border border-border-strong bg-card py-2 pl-9 pr-3.5 text-sm text-foreground placeholder:text-placeholder"
          />
        </div>
      </div>

      {/* Contenido principal */}
      {loading ? (
        <div
          aria-busy="true"
          aria-label="Cargando inventario"
          className="overflow-hidden rounded-xl border border-border bg-card shadow-card"
        >
          <div className="divide-y divide-border">
            {SKELETON_ROWS.map((row) => (
              <div key={row} className="flex items-center justify-between gap-4 p-4">
                <div className="flex items-center gap-3">
                  <div className="h-12 w-16 animate-pulse rounded-lg bg-surface-subtle" />
                  <div className="space-y-2">
                    <div className="h-4 w-44 animate-pulse rounded bg-surface-subtle" />
                    <div className="h-3 w-28 animate-pulse rounded bg-muted" />
                  </div>
                </div>
                <div className="hidden h-5 w-20 animate-pulse rounded bg-surface-subtle md:block" />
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
            onClick={() => void loadData()}
            className="mt-3 inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground hover:bg-primary-hover"
          >
            Reintentar
          </button>
        </div>
      ) : activeTab === 'products' ? (
        filteredProducts.length === 0 ? (
          <div className="rounded-xl border border-border bg-card p-10 text-center text-sm text-muted-foreground shadow-card">
            No se encontraron productos con el filtro actual.
          </div>
        ) : (
          <>
            {/* Tabla de escritorio */}
            <div className="hidden overflow-hidden rounded-xl border border-border bg-card shadow-card md:block">
              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-left text-sm">
                  <thead>
                    <tr className="border-b border-border bg-surface-subtle text-xs font-semibold text-muted-foreground">
                      <th className="px-4 py-3">Producto</th>
                      <th className="px-4 py-3">Categoría</th>
                      <th className="px-4 py-3">Presentación</th>
                      <th className="px-4 py-3 text-right">Precio COP</th>
                      <th className="px-4 py-3">Estado</th>
                      <th className="px-4 py-3 text-right">Acciones</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {filteredProducts.map((prod) => (
                      <tr key={prod.id} className="transition-colors hover:bg-background/70">
                        <td className="px-4 py-3">
                          <div className="flex items-center gap-3">
                            <img
                              src={resolveCutImageUrl(prod.image_url, prod.cut_type)}
                              alt={prod.name}
                              onError={(e) => {
                                if (!e.currentTarget.src.endsWith(FALLBACK_CUT_IMAGE)) {
                                  e.currentTarget.src = FALLBACK_CUT_IMAGE
                                }
                              }}
                              className="h-12 w-16 shrink-0 rounded-md border border-border bg-surface-subtle object-cover"
                            />
                            <div className="min-w-0">
                              <p className="font-display font-bold text-foreground">{prod.name}</p>
                              <p className="text-xs text-muted-foreground">{prod.cut_type}</p>
                            </div>
                          </div>
                        </td>
                        <td className="px-4 py-3 text-ink-secondary">{prod.category_name}</td>
                        <td className="px-4 py-3 text-ink-secondary tabular-nums">
                          <p>{prod.unit_label}</p>
                          <p className="text-xs text-muted-foreground">
                            {formatWeight(prod.weight_grams)}
                          </p>
                        </td>
                        <td className="px-4 py-3 text-right font-display font-bold text-foreground tabular-nums">
                          {formatCOP(prod.price_cop)}
                        </td>
                        <td className="px-4 py-3">
                          <StockBadge
                            stockUnits={prod.stock_units}
                            isAvailable={prod.is_available}
                          />
                        </td>
                        <td className="px-4 py-3">
                          <div className="flex items-center justify-end gap-1.5">
                            <button
                              type="button"
                              onClick={() => startEditProduct(prod)}
                              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-border bg-card px-2.5 py-1.5 text-xs font-semibold text-ink-secondary transition-colors hover:border-border-strong hover:bg-muted hover:text-foreground"
                            >
                              <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                              <span>Editar</span>
                            </button>

                            {confirmDeleteProductId === prod.id ? (
                              <div className="flex items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() => void handleDeleteProduct(prod.id)}
                                  className="inline-flex min-h-[36px] items-center rounded-lg bg-destructive px-2.5 py-1.5 text-xs font-semibold text-primary-foreground hover:opacity-90"
                                >
                                  Confirmar
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteProductId(null)}
                                  className="inline-flex min-h-[36px] items-center rounded-lg border border-border bg-card px-2.5 py-1.5 text-xs font-semibold text-ink-secondary hover:bg-muted"
                                >
                                  No
                                </button>
                              </div>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteProductId(prod.id)}
                                aria-label={`Eliminar ${prod.name}`}
                                className="inline-flex min-h-[36px] min-w-[36px] items-center justify-center rounded-lg border border-transparent text-muted-foreground transition-colors hover:border-destructive-border hover:bg-destructive-surface hover:text-destructive"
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

            {/* Tarjetas móvil */}
            <div className="space-y-3 md:hidden">
              {filteredProducts.map((prod) => (
                <article
                  key={prod.id}
                  className="space-y-3 rounded-xl border border-border bg-card p-4 shadow-card"
                >
                  <div className="flex items-start gap-3">
                    <img
                      src={resolveCutImageUrl(prod.image_url, prod.cut_type)}
                      alt={prod.name}
                      onError={(e) => {
                        if (!e.currentTarget.src.endsWith(FALLBACK_CUT_IMAGE)) {
                          e.currentTarget.src = FALLBACK_CUT_IMAGE
                        }
                      }}
                      className="h-16 w-20 shrink-0 rounded-lg border border-border bg-surface-subtle object-cover"
                    />
                    <div className="min-w-0 flex-1">
                      <p className="font-display text-base font-bold text-foreground">{prod.name}</p>
                      <p className="text-xs text-muted-foreground">
                        {prod.category_name} · {prod.unit_label}
                      </p>
                      <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                        <span className="font-display text-base font-extrabold text-foreground tabular-nums">
                          {formatCOP(prod.price_cop)}
                        </span>
                        <StockBadge stockUnits={prod.stock_units} isAvailable={prod.is_available} />
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 border-t border-border pt-3">
                    <button
                      type="button"
                      onClick={() => startEditProduct(prod)}
                      className="inline-flex min-h-[40px] flex-1 items-center justify-center gap-1.5 rounded-lg border border-border bg-background px-3 py-2 text-xs font-semibold text-foreground hover:bg-muted"
                    >
                      <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Editar</span>
                    </button>

                    {confirmDeleteProductId === prod.id ? (
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => void handleDeleteProduct(prod.id)}
                          className="inline-flex min-h-[40px] items-center rounded-lg bg-destructive px-3 py-2 text-xs font-semibold text-primary-foreground"
                        >
                          Confirmar
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteProductId(null)}
                          className="inline-flex min-h-[40px] items-center rounded-lg border border-border bg-card px-3 py-2 text-xs font-semibold text-foreground"
                        >
                          Cancelar
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteProductId(prod.id)}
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
        )
      ) : filteredCategories.length === 0 ? (
        <div className="rounded-xl border border-border bg-card p-10 text-center text-sm text-muted-foreground shadow-card">
          No se encontraron categorías con el filtro actual.
        </div>
      ) : (
        <>
          {/* Tabla de categorías en escritorio */}
          <div className="hidden overflow-hidden rounded-xl border border-border bg-card shadow-card md:block">
            <table className="w-full border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-border bg-surface-subtle text-xs font-semibold text-muted-foreground">
                  <th className="px-4 py-3">Categoría</th>
                  <th className="px-4 py-3">Slug</th>
                  <th className="px-4 py-3">Descripción</th>
                  <th className="px-4 py-3">Estado</th>
                  <th className="px-4 py-3 text-right">Acciones</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {filteredCategories.map((cat) => (
                  <tr key={cat.id} className="transition-colors hover:bg-background/70">
                    <td className="px-4 py-3 font-display font-bold text-foreground">{cat.name}</td>
                    <td className="px-4 py-3 font-mono text-xs text-muted-foreground">
                      {cat.slug}
                    </td>
                    <td className="max-w-xs truncate px-4 py-3 text-ink-secondary">
                      {cat.description || '—'}
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-semibold ${
                          cat.is_active
                            ? 'border-success-border bg-success-surface text-success'
                            : 'border-border bg-surface-subtle text-ink-secondary'
                        }`}
                      >
                        <span
                          className={`h-1.5 w-1.5 rounded-full ${
                            cat.is_active ? 'bg-success' : 'bg-ink-secondary/60'
                          }`}
                          aria-hidden="true"
                        />
                        <span>{cat.is_active ? 'Activa' : 'Inactiva'}</span>
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center justify-end gap-1.5">
                        <button
                          type="button"
                          onClick={() => startEditCategory(cat)}
                          className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-border bg-card px-2.5 py-1.5 text-xs font-semibold text-ink-secondary hover:border-border-strong hover:bg-muted hover:text-foreground"
                        >
                          <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Editar</span>
                        </button>

                        {confirmDeleteCategoryId === cat.id ? (
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => void handleDeleteCategory(cat.id)}
                              className="inline-flex min-h-[36px] items-center rounded-lg bg-destructive px-2.5 py-1.5 text-xs font-semibold text-primary-foreground"
                            >
                              Confirmar
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteCategoryId(null)}
                              className="inline-flex min-h-[36px] items-center rounded-lg border border-border bg-card px-2.5 py-1.5 text-xs font-semibold text-ink-secondary"
                            >
                              No
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteCategoryId(cat.id)}
                            aria-label={`Eliminar ${cat.name}`}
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

          {/* Tarjetas categorías en móvil */}
          <div className="space-y-3 md:hidden">
            {filteredCategories.map((cat) => (
              <article
                key={cat.id}
                className="space-y-3 rounded-xl border border-border bg-card p-4 shadow-card"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h3 className="font-display text-base font-bold text-foreground">{cat.name}</h3>
                    <p className="font-mono text-xs text-muted-foreground">{cat.slug}</p>
                  </div>
                  <span
                    className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-semibold ${
                      cat.is_active
                        ? 'border-success-border bg-success-surface text-success'
                        : 'border-border bg-surface-subtle text-ink-secondary'
                    }`}
                  >
                    {cat.is_active ? 'Activa' : 'Inactiva'}
                  </span>
                </div>
                {cat.description && <p className="text-sm text-muted-foreground">{cat.description}</p>}
                <div className="flex items-center gap-2 border-t border-border pt-3">
                  <button
                    type="button"
                    onClick={() => startEditCategory(cat)}
                    className="inline-flex min-h-[40px] flex-1 items-center justify-center gap-1.5 rounded-lg border border-border bg-background px-3 py-2 text-xs font-semibold text-foreground"
                  >
                    <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Editar</span>
                  </button>
                  {confirmDeleteCategoryId === cat.id ? (
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => void handleDeleteCategory(cat.id)}
                        className="inline-flex min-h-[40px] items-center rounded-lg bg-destructive px-3 py-2 text-xs font-semibold text-primary-foreground"
                      >
                        Confirmar
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteCategoryId(null)}
                        className="inline-flex min-h-[40px] items-center rounded-lg border border-border bg-card px-3 py-2 text-xs font-semibold text-foreground"
                      >
                        Cancelar
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteCategoryId(cat.id)}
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

      {/* Slide-over Categoría */}
      <SlideOverDrawer
        isOpen={categoryDrawerOpen}
        onClose={closeCategoryDrawer}
        disableClose={savingCategory}
        subtitle="Gestión de categorías"
        title={editingCategoryId !== null ? 'Editar categoría' : 'Nueva categoría'}
      >
        {categoryError && (
          <div
            role="alert"
            className="mb-4 rounded-lg border border-destructive-border bg-destructive-surface px-3.5 py-2.5 text-xs font-semibold text-destructive"
          >
            {categoryError}
          </div>
        )}

        <form onSubmit={handleSubmitCategory} className="space-y-4">
          <div className="space-y-1.5">
            <label htmlFor="cat-name" className="block text-sm font-semibold text-foreground">
              Nombre <span className="text-destructive">*</span>
            </label>
            <input
              id="cat-name"
              type="text"
              required
              value={categoryForm.name}
              onChange={(e) => {
                const val = e.target.value
                setCategoryForm((prev) => ({
                  ...prev,
                  name: val,
                  slug: editingCategoryId === null ? slugify(val) : prev.slug,
                }))
              }}
              placeholder="Ej. Cortes Maridados"
              className="min-h-[44px] w-full rounded-lg border border-border-strong bg-background px-3.5 py-2 text-sm text-foreground placeholder:text-placeholder"
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="cat-slug" className="block text-sm font-semibold text-foreground">
              Slug (URL amigable)
            </label>
            <input
              id="cat-slug"
              type="text"
              value={categoryForm.slug}
              onChange={(e) => setCategoryForm((prev) => ({ ...prev, slug: e.target.value }))}
              placeholder="cortes-maridados"
              className="min-h-[44px] w-full rounded-lg border border-border-strong bg-background px-3.5 py-2 font-mono text-sm text-foreground placeholder:font-sans placeholder:text-placeholder"
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="cat-desc" className="block text-sm font-semibold text-foreground">
              Descripción
            </label>
            <textarea
              id="cat-desc"
              rows={3}
              value={categoryForm.description}
              onChange={(e) =>
                setCategoryForm((prev) => ({ ...prev, description: e.target.value }))
              }
              placeholder="Breve descripción de la línea de cortes..."
              className="w-full rounded-lg border border-border-strong bg-background px-3.5 py-2 text-sm text-foreground placeholder:text-placeholder"
            />
          </div>

          <label
            htmlFor="cat-active"
            className="inline-flex min-h-[44px] cursor-pointer items-center gap-2.5 text-sm font-medium text-foreground"
          >
            <input
              id="cat-active"
              type="checkbox"
              checked={categoryForm.is_active}
              onChange={(e) =>
                setCategoryForm((prev) => ({ ...prev, is_active: e.target.checked }))
              }
              className="h-4 w-4 accent-[#1b4332]"
            />
            <span>Visible en el catálogo público</span>
          </label>

          <div className="flex flex-col-reverse gap-2 border-t border-border pt-4 sm:flex-row sm:justify-end">
            <button
              type="button"
              onClick={closeCategoryDrawer}
              disabled={savingCategory}
              className="inline-flex min-h-[44px] items-center justify-center rounded-lg border border-border bg-card px-4 py-2 text-sm font-semibold text-ink-secondary hover:bg-muted"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={savingCategory}
              className="inline-flex min-h-[44px] items-center justify-center rounded-lg bg-primary px-5 py-2 text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary-hover disabled:opacity-60"
            >
              {savingCategory
                ? 'Guardando...'
                : editingCategoryId !== null
                  ? 'Guardar cambios'
                  : 'Crear categoría'}
            </button>
          </div>
        </form>
      </SlideOverDrawer>

      {/* Slide-over Producto */}
      <SlideOverDrawer
        isOpen={productDrawerOpen}
        onClose={closeProductDrawer}
        disableClose={savingProduct}
        subtitle="Gestión de catálogo"
        title={editingProductId !== null ? 'Editar producto' : 'Nuevo producto'}
      >
        {productError && (
          <div
            role="alert"
            className="mb-4 rounded-lg border border-destructive-border bg-destructive-surface px-3.5 py-2.5 text-xs font-semibold text-destructive"
          >
            {productError}
          </div>
        )}

        <form onSubmit={handleSubmitProduct} className="space-y-4">
          <div className="space-y-1.5">
            <label htmlFor="prod-category" className="block text-sm font-semibold text-foreground">
              Categoría <span className="text-destructive">*</span>
            </label>
            <select
              id="prod-category"
              required
              value={productForm.category_id}
              onChange={(e) =>
                setProductForm((prev) => ({ ...prev, category_id: e.target.value }))
              }
              className="min-h-[44px] w-full rounded-lg border border-border-strong bg-background px-3.5 py-2 text-sm text-foreground"
            >
              <option value="">Selecciona una categoría</option>
              {categories.map((cat) => (
                <option key={cat.id} value={cat.id}>
                  {cat.name} {!cat.is_active ? '(Inactiva)' : ''}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="prod-name" className="block text-sm font-semibold text-foreground">
              Nombre del corte <span className="text-destructive">*</span>
            </label>
            <input
              id="prod-name"
              type="text"
              required
              value={productForm.name}
              onChange={(e) => {
                const val = e.target.value
                setProductForm((prev) => ({
                  ...prev,
                  name: val,
                  slug: editingProductId === null ? slugify(val) : prev.slug,
                }))
              }}
              placeholder="Ej. Pechuga Campesina Sin Piel"
              className="min-h-[44px] w-full rounded-lg border border-border-strong bg-background px-3.5 py-2 text-sm text-foreground placeholder:text-placeholder"
            />
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <label htmlFor="prod-cut-type" className="block text-sm font-semibold text-foreground">
                Tipo de corte <span className="text-destructive">*</span>
              </label>
              <select
                id="prod-cut-type"
                value={productForm.cut_type}
                onChange={(e) =>
                  setProductForm((prev) => ({
                    ...prev,
                    cut_type: e.target.value as CutType,
                  }))
                }
                className="min-h-[44px] w-full rounded-lg border border-border-strong bg-background px-3 py-2 text-sm text-foreground"
              >
                {CUT_TYPES.map((cut) => (
                  <option key={cut} value={cut}>
                    {cut}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="prod-unit-label" className="block text-sm font-semibold text-foreground">
                Presentación <span className="text-destructive">*</span>
              </label>
              <input
                id="prod-unit-label"
                type="text"
                required
                value={productForm.unit_label}
                onChange={(e) =>
                  setProductForm((prev) => ({ ...prev, unit_label: e.target.value }))
                }
                placeholder="Bandeja 500 g"
                className="min-h-[44px] w-full rounded-lg border border-border-strong bg-background px-3.5 py-2 text-sm text-foreground placeholder:text-placeholder"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div className="space-y-1.5">
              <label htmlFor="prod-weight" className="block text-sm font-semibold text-foreground">
                Peso (g) <span className="text-destructive">*</span>
              </label>
              <input
                id="prod-weight"
                type="number"
                min={1}
                step={1}
                required
                value={productForm.weight_grams}
                onChange={(e) =>
                  setProductForm((prev) => ({ ...prev, weight_grams: e.target.value }))
                }
                className="min-h-[44px] w-full rounded-lg border border-border-strong bg-background px-3 py-2 text-sm text-foreground tabular-nums"
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="prod-price" className="block text-sm font-semibold text-foreground">
                Precio COP <span className="text-destructive">*</span>
              </label>
              <input
                id="prod-price"
                type="number"
                min={1}
                step={1}
                required
                value={productForm.price_cop}
                onChange={(e) =>
                  setProductForm((prev) => ({ ...prev, price_cop: e.target.value }))
                }
                className="min-h-[44px] w-full rounded-lg border border-border-strong bg-background px-3 py-2 text-sm text-foreground tabular-nums"
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="prod-stock" className="block text-sm font-semibold text-foreground">
                Stock (uds) <span className="text-destructive">*</span>
              </label>
              <input
                id="prod-stock"
                type="number"
                min={0}
                step={1}
                required
                value={productForm.stock_units}
                onChange={(e) =>
                  setProductForm((prev) => ({ ...prev, stock_units: e.target.value }))
                }
                className="min-h-[44px] w-full rounded-lg border border-border-strong bg-background px-3 py-2 text-sm text-foreground tabular-nums"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="prod-preset-img" className="block text-sm font-semibold text-foreground">
              Fotografía de estudio
            </label>
            <div className="flex items-center gap-3">
              <img
                src={resolveCutImageUrl(productForm.image_url, productForm.cut_type)}
                alt="Vista previa del corte"
                onError={(e) => {
                  if (!e.currentTarget.src.endsWith(FALLBACK_CUT_IMAGE)) {
                    e.currentTarget.src = FALLBACK_CUT_IMAGE
                  }
                }}
                className="h-11 w-14 shrink-0 rounded-md border border-border bg-surface-subtle object-cover"
              />
              <select
                id="prod-preset-img"
                value={isPresetImage ? productForm.image_url : 'custom'}
                onChange={(e) => {
                  if (e.target.value !== 'custom') {
                    setProductForm((prev) => ({ ...prev, image_url: e.target.value }))
                  }
                }}
                className="min-h-[44px] flex-1 rounded-lg border border-border-strong bg-background px-3 py-2 text-sm text-foreground"
              >
                {PRESET_CUT_IMAGES.map((img) => (
                  <option key={img.path} value={img.path}>
                    {img.label}
                  </option>
                ))}
                <option value="custom">URL personalizada</option>
              </select>
            </div>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="prod-img-url" className="block text-sm font-semibold text-foreground">
              Ruta o URL de imagen
            </label>
            <input
              id="prod-img-url"
              type="text"
              value={productForm.image_url}
              onChange={(e) =>
                setProductForm((prev) => ({ ...prev, image_url: e.target.value }))
              }
              placeholder="/images/cuts/pechuga.jpg o https://..."
              className="min-h-[44px] w-full rounded-lg border border-border-strong bg-background px-3.5 py-2 font-mono text-xs text-foreground placeholder:font-sans placeholder:text-placeholder"
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="prod-desc" className="block text-sm font-semibold text-foreground">
              Descripción
            </label>
            <textarea
              id="prod-desc"
              rows={3}
              value={productForm.description}
              onChange={(e) =>
                setProductForm((prev) => ({ ...prev, description: e.target.value }))
              }
              placeholder="Detalles del corte, limpieza y conservación..."
              className="w-full rounded-lg border border-border-strong bg-background px-3.5 py-2 text-sm text-foreground placeholder:text-placeholder"
            />
          </div>

          <label
            htmlFor="prod-available"
            className="inline-flex min-h-[44px] cursor-pointer items-center gap-2.5 text-sm font-medium text-foreground"
          >
            <input
              id="prod-available"
              type="checkbox"
              checked={productForm.is_available}
              onChange={(e) =>
                setProductForm((prev) => ({ ...prev, is_available: e.target.checked }))
              }
              className="h-4 w-4 accent-[#1b4332]"
            />
            <span>Visible en el catálogo público</span>
          </label>

          <div className="flex flex-col-reverse gap-2 border-t border-border pt-4 sm:flex-row sm:justify-end">
            <button
              type="button"
              onClick={closeProductDrawer}
              disabled={savingProduct}
              className="inline-flex min-h-[44px] items-center justify-center rounded-lg border border-border bg-card px-4 py-2 text-sm font-semibold text-ink-secondary hover:bg-muted"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={savingProduct}
              className="inline-flex min-h-[44px] items-center justify-center rounded-lg bg-primary px-5 py-2 text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary-hover disabled:opacity-60"
            >
              {savingProduct
                ? 'Guardando...'
                : editingProductId !== null
                  ? 'Guardar producto'
                  : 'Crear producto'}
            </button>
          </div>
        </form>
      </SlideOverDrawer>
    </div>
  )
}

export function AdminInventoryPage() {
  return (
    <AdminKeyGate sectionTitle="Panel de Inventario">
      <InventoryContent />
    </AdminKeyGate>
  )
}
