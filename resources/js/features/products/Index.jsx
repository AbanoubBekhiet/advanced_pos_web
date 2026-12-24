import { useState, useRef, useEffect, useCallback } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import AppLayout from '../../shared/layouts/AppLayout'
import { Button, SearchInput, BarcodeSvg, showConfirm } from '../../shared/components'
import CategoryFilter from './components/CategoryFilter'
import BarcodeModal from './components/BarcodeModal'
import { Plus, Edit2, Trash2, X, Image as ImageIcon, UploadCloud, Info, Download, Tag, Printer, ChevronDown, Check, History, Truck, EyeOff, Barcode, Wand2, AlertTriangle } from 'lucide-react'
import api, { getLogoUrl } from '../../shared/services/api'

function BarcodeField({ value, error, onChange, onGenerate, generating, compact = false }) {
    return (
        <div className={compact ? 'space-y-1.5' : 'space-y-2'}>
            <div className="flex items-center justify-between gap-2 flex-wrap">
                <label className={compact ? 'block text-xs font-semibold' : 'block text-sm font-semibold'} style={{ color: '#5C5950' }}>
                    الباركود <span className="text-[10px] font-normal text-[#9A978F]">(اختياري — يُنشأ تلقائياً)</span>
                </label>
                <button
                    type="button"
                    onClick={onGenerate}
                    disabled={generating}
                    className="flex items-center gap-1 px-2.5 py-0.5 rounded-lg text-[11px] font-bold bg-[#EEF4F1] text-[#2E5A44] border border-[#ADCBBB] hover:bg-[#D5E6DC] transition-colors disabled:opacity-50 cursor-pointer"
                >
                    <Wand2 className="w-3 h-3" />
                    <span>{generating ? 'جاري التوليد...' : 'توليد باركود'}</span>
                </button>
            </div>
            <div className={compact ? 'flex items-center gap-2' : 'space-y-2'}>
                <input
                    type="text"
                    dir="ltr"
                    placeholder="امسح الباركود أو اتركه فارغاً للتوليد التلقائي"
                    value={value || ''}
                    onChange={(e) => onChange(e.target.value)}
                    onKeyDown={(e) => {
                        if (e.key === 'Enter') e.preventDefault()
                    }}
                    className={`w-full px-3 ${compact ? 'py-2 text-xs' : 'py-2.5 text-sm'} rounded-xl font-mono transition-all focus:outline-none text-left`}
                    style={{ backgroundColor: '#F4F3EF', border: '1px solid #E2E0DA', color: '#1A2D23' }}
                />
                {compact && value && value.trim() && (
                    <div className="px-2 py-1 bg-[#FAF9F6] border border-[#EAE8E2] rounded-xl flex-shrink-0 flex items-center justify-center">
                        <BarcodeSvg code={value.trim()} height={22} showText={false} className="w-24" />
                    </div>
                )}
            </div>
            {error && <p className="text-xs text-[#C0392B]">{Array.isArray(error) ? error[0] : error}</p>}
            {!compact && value && value.trim() && (
                <div className="p-2.5 bg-[#FAF9F6] border border-[#EAE8E2] rounded-xl flex justify-center">
                    <BarcodeSvg code={value.trim()} height={36} className="w-full max-w-[200px]" />
                </div>
            )}
        </div>
    )
}

function ProfitMarginHint({ priceRaw, costVal }) {
    if (!costVal || costVal <= 0) return null
    if (priceRaw === '' || priceRaw === null || priceRaw === undefined) return null
    const priceVal = parseFloat(priceRaw)
    if (isNaN(priceVal)) return null

    const profit = Math.round((priceVal - costVal) * 100) / 100
    const pct = Math.round(((profit / costVal) * 100) * 10) / 10
    const isPos = profit > 0.0001
    const isNeg = profit < -0.0001

    return (
        <div
            className={`mt-1 px-1.5 py-0.5 rounded-lg text-[10px] font-bold flex items-center justify-between gap-1 border whitespace-nowrap ${
                isPos
                    ? 'bg-[#EAF6EE] border-[#ADCBBB] text-[#2E5A44]'
                    : isNeg
                    ? 'bg-[#FDEEEC] border-[#F5C2C0] text-[#C0392B]'
                    : 'bg-[#F4F3EF] border-[#E2E0DA] text-[#5C5950]'
            }`}
            title={`الربح = ${profit.toFixed(2)} ج.م (${pct.toFixed(1)}% من التكلفة)`}
        >
            <span>{isNeg ? 'خسارة' : 'ربح'}: {isPos ? '+' : ''}{pct.toFixed(1)}%</span>
            <span className="font-mono" dir="ltr">{isPos ? '+' : ''}{profit.toFixed(2)} ج</span>
        </div>
    )
}

function ProductPricingFields({ formData, setFormData, formErrors }) {
    const wholesaleRaw = formData.wholesale_price !== '' ? formData.wholesale_price : formData.price
    const wholesaleVal = parseFloat(wholesaleRaw) || 0
    const costVal = parseFloat(formData.cost_price) || 0
    const minVal = formData.min_price !== '' && formData.min_price !== null && formData.min_price !== undefined
        ? parseFloat(formData.min_price)
        : null
    const effectiveAppPriceRaw = formData.app_price !== '' && formData.app_price !== null && formData.app_price !== undefined
        ? formData.app_price
        : wholesaleRaw

    return (
        <div className="p-3 rounded-2xl border border-[#EAE8E2] bg-[#FAF9F6] space-y-2">
            <div className="flex items-center justify-between gap-2 flex-wrap">
                <h4 className="text-xs font-bold text-[#1A2D23]">أسعار المنتج</h4>
                {costVal > 0 && (
                    <span className="text-[10px] font-semibold text-[#7C7870]">
                        نسبة الربح محسوبة من سعر التكلفة ({costVal.toFixed(2)} ج)
                    </span>
                )}
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
                <div>
                    <label className="block text-[11px] font-bold mb-1 text-[#2E5A44] whitespace-nowrap">سعر الجملة (الافتراضي) *</label>
                    <input
                        type="number"
                        step="0.01"
                        min="0"
                        placeholder="0.00"
                        value={wholesaleRaw}
                        onWheel={(e) => e.target.blur()}
                        onChange={(e) => setFormData(prev => ({
                            ...prev,
                            wholesale_price: e.target.value,
                            price: e.target.value,
                        }))}
                        className="w-full px-2.5 py-1.5 rounded-xl text-sm transition-all focus:outline-none text-right font-bold bg-white border border-[#ADCBBB] text-[#1A2D23]"
                        required
                    />
                    <ProfitMarginHint priceRaw={wholesaleRaw} costVal={costVal} />
                    {(formErrors.wholesale_price || formErrors.price) && (
                        <p className="text-xs text-[#C0392B] mt-1">{formErrors.wholesale_price || formErrors.price}</p>
                    )}
                </div>
                <div>
                    <label className="block text-[11px] font-bold mb-1 text-[#1D4ED8] whitespace-nowrap">سعر التجزئة</label>
                    <input
                        type="number"
                        step="0.01"
                        min="0"
                        placeholder="اختياري"
                        value={formData.retail_price}
                        onWheel={(e) => e.target.blur()}
                        onChange={(e) => setFormData(prev => ({ ...prev, retail_price: e.target.value }))}
                        className="w-full px-2.5 py-1.5 rounded-xl text-sm transition-all focus:outline-none text-right font-medium bg-[#EFF6FF]/40 border border-[#BFDBFE] text-[#1A2D23]"
                    />
                    <ProfitMarginHint priceRaw={formData.retail_price} costVal={costVal} />
                    {formErrors.retail_price && <p className="text-xs text-[#C0392B] mt-1">{formErrors.retail_price}</p>}
                </div>
                <div>
                    <label className="block text-[11px] font-bold mb-1 text-[#6B21A8] whitespace-nowrap">جملة الجملة</label>
                    <input
                        type="number"
                        step="0.01"
                        min="0"
                        placeholder="اختياري"
                        value={formData.super_wholesale_price}
                        onWheel={(e) => e.target.blur()}
                        onChange={(e) => setFormData(prev => ({ ...prev, super_wholesale_price: e.target.value }))}
                        className="w-full px-2.5 py-1.5 rounded-xl text-sm transition-all focus:outline-none text-right font-medium bg-[#F3E8FF]/40 border border-[#E9D5FF] text-[#1A2D23]"
                    />
                    <ProfitMarginHint priceRaw={formData.super_wholesale_price} costVal={costVal} />
                    {formErrors.super_wholesale_price && <p className="text-xs text-[#C0392B] mt-1">{formErrors.super_wholesale_price}</p>}
                </div>
                <div>
                    <label className="block text-[11px] font-semibold mb-1 text-[#5C5950] whitespace-nowrap">سعر التطبيق</label>
                    <input
                        type="number"
                        step="0.01"
                        min="0"
                        placeholder="نفس الجملة"
                        value={formData.app_price}
                        onWheel={(e) => e.target.blur()}
                        onChange={(e) => setFormData(prev => ({ ...prev, app_price: e.target.value }))}
                        className="w-full px-2.5 py-1.5 rounded-xl text-sm transition-all focus:outline-none text-right font-medium bg-white border border-[#E2E0DA] text-[#1A2D23]"
                    />
                    <ProfitMarginHint priceRaw={effectiveAppPriceRaw} costVal={costVal} />
                    {formErrors.app_price && <p className="text-xs text-[#C0392B] mt-1">{formErrors.app_price}</p>}
                </div>
                <div>
                    <label className="block text-[11px] font-bold mb-1 text-[#C0392B] whitespace-nowrap">الحد الأدنى</label>
                    <input
                        type="number"
                        step="0.01"
                        min="0"
                        placeholder="غير محدد"
                        value={formData.min_price}
                        onWheel={(e) => e.target.blur()}
                        onChange={(e) => setFormData(prev => ({ ...prev, min_price: e.target.value }))}
                        className="w-full px-2.5 py-1.5 rounded-xl text-sm transition-all focus:outline-none text-right font-medium bg-white border border-[#F5C2C0] text-[#1A2D23]"
                    />
                    <ProfitMarginHint priceRaw={formData.min_price} costVal={costVal} />
                    {formErrors.min_price && <p className="text-xs text-[#C0392B] mt-1">{formErrors.min_price}</p>}
                </div>
                <div>
                    <label className="block text-[11px] font-semibold mb-1 text-[#5C5950] whitespace-nowrap">سعر التكلفة</label>
                    <input
                        type="number"
                        step="0.01"
                        min="0"
                        placeholder="0.00"
                        value={formData.cost_price}
                        onWheel={(e) => e.target.blur()}
                        onChange={(e) => setFormData(prev => ({ ...prev, cost_price: e.target.value }))}
                        className="w-full px-2.5 py-1.5 rounded-xl text-sm transition-all focus:outline-none text-right font-medium bg-white border border-[#FDE68A] text-[#1A2D23]"
                    />
                    {formErrors.cost_price && <p className="text-xs text-[#C0392B] mt-1">{formErrors.cost_price}</p>}
                </div>
            </div>

            {costVal > 0 && wholesaleVal < costVal && (
                <div className="bg-[#FEF2F2] border border-[#FCA5A5] text-[#991B1B] p-2.5 rounded-xl text-xs font-bold flex items-center gap-2">
                    <AlertTriangle className="w-4 h-4 flex-shrink-0" />
                    <span>تنبيه: سعر الجملة أقل من سعر التكلفة!</span>
                </div>
            )}

            {minVal !== null && costVal > 0 && minVal < costVal && (
                <div className="bg-[#FFFBEB] border border-[#FCD34D] text-[#92400E] p-2.5 rounded-xl text-xs font-bold flex items-center gap-2">
                    <AlertTriangle className="w-4 h-4 flex-shrink-0" />
                    <span>ملاحظة: الحد الأدنى لسعر البيع ({minVal.toFixed(2)} ج) أقل من سعر التكلفة ({costVal.toFixed(2)} ج).</span>
                </div>
            )}
        </div>
    )
}

export default function ProductsIndex({ products: initialProducts, total_count: initialTotalCount, categories: initialCategories, filters: initialFilters }) {
    const queryClient = useQueryClient()
    const [alert, setAlert] = useState(null)
    const [search, setSearch] = useState(initialFilters?.search || '')
    const [selectedCategory, setSelectedCategory] = useState(initialFilters?.category_id || 'all')
    const [stockFilter, setStockFilter] = useState(() => {
        if (initialFilters?.stock_status) return initialFilters.stock_status
        if (typeof window !== 'undefined') {
            const params = new URLSearchParams(window.location.search)
            const s = params.get('stock_status') || params.get('stock_filter')
            if (['all', 'in_stock', 'low_stock', 'out_of_stock'].includes(s)) return s
        }
        return 'all'
    })
    const [sortBy, setSortBy] = useState(initialFilters?.sort_by || 'latest')
    const [appFilter, setAppFilter] = useState(initialFilters?.app_status || 'all')
    
    const [isAddOpen, setIsAddOpen] = useState(false)
    const [editingProduct, setEditingProduct] = useState(null)
    const [imagePreview, setImagePreview] = useState(null)
    const [isImportOpen, setIsImportOpen] = useState(false)
    const [importFile, setImportFile] = useState(null)
    const [barcodeProduct, setBarcodeProduct] = useState(null)
    const [generatingBarcode, setGeneratingBarcode] = useState(false)
    const [historyProduct, setHistoryProduct] = useState(null)
    const [supplyHistory, setSupplyHistory] = useState([])
    const [supplySummary, setSupplySummary] = useState(null)
    const [loadingHistory, setLoadingHistory] = useState(false)
    const [historyError, setHistoryError] = useState(null)

    const openSupplyHistoryModal = async (product) => {
        setHistoryProduct(product)
        setSupplyHistory([])
        setSupplySummary(null)
        setHistoryError(null)
        setLoadingHistory(true)
        try {
            const res = await api.get(`/products/${product.id}/supply-history`)
            setSupplyHistory(res.data?.history || [])
            setSupplySummary(res.data?.summary || { total_count: 0, total_qty: 0, total_amount: 0 })
        } catch (err) {
            setHistoryError(err.response?.data?.message || 'حدث خطأ أثناء تحميل سجل التوريدات')
        } finally {
            setLoadingHistory(false)
        }
    }

    // Offer Modal State
    const [offerProduct, setOfferProduct] = useState(null)
    const [priceWarning, setPriceWarning] = useState(null)
    const [offerFormData, setOfferFormData] = useState({
        offer_price: '',
        offer_max_quantity: '',
        expires_at: '',
    })
    const [offerFormErrors, setOfferFormErrors] = useState({})

    const setPresetDurationDays = (days) => {
        const d = new Date()
        d.setDate(d.getDate() + days)
        const year = d.getFullYear()
        const month = String(d.getMonth() + 1).padStart(2, '0')
        const day = String(d.getDate()).padStart(2, '0')
        const hours = String(d.getHours()).padStart(2, '0')
        const mins = String(d.getMinutes()).padStart(2, '0')
        setOfferFormData(prev => ({ ...prev, expires_at: `${year}-${month}-${day}T${hours}:${mins}` }))
    }

    const openOfferModal = (product) => {
        setOfferProduct(product)
        setOfferFormErrors({})
        const d = new Date()
        d.setDate(d.getDate() + 3)
        const year = d.getFullYear()
        const month = String(d.getMonth() + 1).padStart(2, '0')
        const day = String(d.getDate()).padStart(2, '0')
        const hours = String(d.getHours()).padStart(2, '0')
        const mins = String(d.getMinutes()).padStart(2, '0')

        setOfferFormData({
            offer_price: product.price ? String(product.price) : '',
            offer_max_quantity: product.max_app_order_quantity ? String(product.max_app_order_quantity) : '',
            expires_at: `${year}-${month}-${day}T${hours}:${mins}`,
        })
    }

    const offerMutation = useMutation({
        mutationFn: async (payload) => {
            const res = await api.post('/offers', payload)
            return res.data
        },
        onSuccess: (data) => {
            setAlert({ type: 'success', message: data.message || 'تم إضافة العرض بنجاح وإرسال إشعار للعملاء!' })
            setOfferProduct(null)
            setOfferFormErrors({})
            queryClient.invalidateQueries({ queryKey: ['products'] })
            queryClient.invalidateQueries({ queryKey: ['offers'] })
        },
        onError: (err) => {
            const errData = err.response?.data
            const msg = errData?.message || (errData?.errors ? Object.values(errData.errors)[0]?.[0] : null) || 'حدث خطأ أثناء إضافة العرض'
            setAlert({ type: 'error', message: msg })
            if (errData?.errors) {
                setOfferFormErrors(errData.errors)
            }
        }
    })

    const handleOfferSubmit = (e) => {
        e.preventDefault()
        setOfferFormErrors({})

        if (!offerProduct) return
        if (!offerFormData.offer_price || !offerFormData.expires_at) {
            setAlert({ type: 'error', message: 'يرجى ملء سعر العرض وتاريخ الانتهاء' })
            return
        }

        const payload = {
            product_id: offerProduct.id,
            offer_price: parseFloat(offerFormData.offer_price),
            expires_at: offerFormData.expires_at.replace('T', ' '),
        }
        if (offerFormData.offer_max_quantity) {
            payload.offer_max_quantity = parseInt(offerFormData.offer_max_quantity)
        }

        offerMutation.mutate(payload)
    }

    const [formData, setFormData] = useState({
        name: '',
        barcode: '',
        price: '',
        wholesale_price: '',
        retail_price: '',
        super_wholesale_price: '',
        app_price: '',
        min_price: '',
        cost_price: '',
        stock: '',
        unit: 'علبة',
        number_of_items_in_unit: 1,
        category_id: '',
        description: '',
        image: null,
    })
    const [formErrors, setFormErrors] = useState({})

    const [isExportModalOpen, setIsExportModalOpen] = useState(false)
    const [exportSelectedCategories, setExportSelectedCategories] = useState(['all'])
    const [exportStockStatus, setExportStockStatus] = useState('all')
    const [exportAppStatus, setExportAppStatus] = useState('all')
    const [exportColumns, setExportColumns] = useState({
        id: true,
        name: true,
        category: true,
        cost_price: true,
        price: true,
        stock: true,
        unit: false,
        stock_status: true,
        app_status: true,
    })

    const toggleExportColumn = (colKey) => {
        setExportColumns(prev => ({
            ...prev,
            [colKey]: !prev[colKey]
        }))
    }

    const selectAllColumns = (val = true) => {
        setExportColumns(prev => {
            const next = {}
            Object.keys(prev).forEach(k => {
                next[k] = val
            })
            return next
        })
    }

    // Infinite scroll page state
    const [page, setPage] = useState(1)
    const [allProducts, setAllProducts] = useState(() => {
        if (initialProducts?.data) return initialProducts.data
        if (Array.isArray(initialProducts)) return initialProducts
        return []
    })
    const [hasMore, setHasMore] = useState(() => initialProducts?.next_page != null)
    const [isLoadingMore, setIsLoadingMore] = useState(false)
    const loadMoreRef = useRef(null)
    const scrollContainerRef = useRef(null)

    // Reset pagination when search, category, or filters change
    useEffect(() => {
        setAllProducts([])
        setHasMore(true)
        setPage(1)
    }, [search, selectedCategory, stockFilter, sortBy, appFilter])

    const fetchProducts = useCallback(async (pageNum) => {
        const res = await api.get('/products', {
            params: {
                search: search || undefined,
                category_id: selectedCategory !== 'all' ? selectedCategory : undefined,
                stock_status: stockFilter !== 'all' ? stockFilter : undefined,
                sort_by: sortBy !== 'latest' ? sortBy : undefined,
                app_status: appFilter !== 'all' ? appFilter : undefined,
                page: pageNum,
            }
        })
        return res.data
    }, [search, selectedCategory, stockFilter, sortBy, appFilter])

    // React Query: Fetch first page
    const { data: productsData, isLoading: isProductsLoading } = useQuery({
        queryKey: ['products', search, selectedCategory, stockFilter, sortBy, appFilter],
        queryFn: async () => fetchProducts(1),
        placeholderData: (!search && selectedCategory === 'all' && stockFilter === 'all' && sortBy === 'latest' && appFilter === 'all') ? {
            products: initialProducts,
            total_count: initialTotalCount,
            categories: initialCategories,
        } : undefined,
        staleTime: 0,
    })

    // Seed and sync allProducts on first page
    useEffect(() => {
        if (!productsData) return
        const firstPageData = productsData.products?.data || []
        setAllProducts(prev => {
            if (!prev || prev.length === 0) return firstPageData
            const firstPageMap = new Map(firstPageData.map(item => [item.id, item]))
            return prev.map(item => firstPageMap.has(item.id) ? firstPageMap.get(item.id) : item)
        })
        setHasMore(!!productsData.products?.next_page)
    }, [productsData])

    // Infinite scroll observer
    useEffect(() => {
        if (!loadMoreRef.current) return
        const observer = new IntersectionObserver(
            (entries) => {
                if (entries[0].isIntersecting && hasMore && !isLoadingMore && !isProductsLoading) {
                    const nextPage = page + 1
                    setIsLoadingMore(true)
                    fetchProducts(nextPage).then(res => {
                        const more = res.products?.data || []
                        setAllProducts(prev => [...prev, ...more])
                        setHasMore(!!res.products?.next_page)
                        setPage(nextPage)
                        setIsLoadingMore(false)
                    }).catch(() => setIsLoadingMore(false))
                }
            },
            { root: scrollContainerRef.current || null, threshold: 0.1 }
        )
        observer.observe(loadMoreRef.current)
        return () => observer.disconnect()
    }, [hasMore, isLoadingMore, isProductsLoading, page, fetchProducts])

    // React Query: Fetch Categories
    const { data: categoriesData = [] } = useQuery({
        queryKey: ['categories'],
        queryFn: async () => {
            const res = await api.get('/categories')
            return res.data.categories || []
        },
        initialData: initialCategories || undefined,
    })

    // React Query: Fetch Units
    const { data: units = [] } = useQuery({
        queryKey: ['units'],
        queryFn: async () => {
            const res = await api.get('/units')
            return res.data.units || []
        },
    })

    const loadedProducts = allProducts
    const totalCount = productsData?.total_count || 0
    const categories = categoriesData.length ? categoriesData : (productsData?.categories || [])

    // Add Product Mutation
    const addMutation = useMutation({
        mutationFn: async (payload) => {
            const res = await api.post('/products', payload)
            return res.data
        },
        onSuccess: (data) => {
            setAlert({ type: 'success', message: data.message || 'تم إضافة المنتج بنجاح!' })
            setIsAddOpen(false)
            setImagePreview(null)
            queryClient.invalidateQueries({ queryKey: ['products'] })
        },
        onError: (err) => {
            const errData = err.response?.data
            if (errData?.errors) {
                setFormErrors(errData.errors)
            } else {
                setAlert({ type: 'error', message: errData?.message || 'حدث خطأ أثناء إضافة المنتج' })
            }
        }
    })

    // Edit Product Mutation
    const editMutation = useMutation({
        mutationFn: async ({ id, payload }) => {
            const res = await api.post(`/products/${id}`, payload)
            return res.data
        },
        onSuccess: (data) => {
            setAlert({ type: 'success', message: data.message || 'تم تحديث المنتج بنجاح!' })
            setEditingProduct(null)
            setImagePreview(null)
            if (data.product) {
                setAllProducts(prev => prev.map(p => p.id === data.product.id ? data.product : p))
            }
            queryClient.invalidateQueries({ queryKey: ['products'] })
        },
        onError: (err) => {
            const errData = err.response?.data
            if (errData?.errors) {
                setFormErrors(errData.errors)
            } else {
                setAlert({ type: 'error', message: errData?.message || 'حدث خطأ أثناء تحديث المنتج' })
            }
        }
    })

    // Hide Product Mutation
    const hideMutation = useMutation({
        mutationFn: async (id) => {
            const res = await api.post(`/products/${id}/hide`)
            return { data: res.data, id }
        },
        onSuccess: ({ data, id }) => {
            setAllProducts(prev => prev.filter(p => p.id !== id))
            setAlert({ type: 'success', message: data.message || 'تم إخفاء المنتج بنجاح!' })
            queryClient.invalidateQueries({ queryKey: ['products'] })
            queryClient.invalidateQueries({ queryKey: ['hidden-products'] })
            queryClient.invalidateQueries({ queryKey: ['pos'] })
            queryClient.invalidateQueries({ queryKey: ['offers'] })
            queryClient.invalidateQueries({ queryKey: ['categories'] })
            queryClient.invalidateQueries({ queryKey: ['dashboard'] })
        },
        onError: (err) => {
            setAlert({ type: 'error', message: err.response?.data?.message || 'حدث خطأ أثناء إخفاء المنتج' })
        }
    })

    // Delete Product Mutation
    const deleteMutation = useMutation({
        mutationFn: async (id) => {
            const res = await api.delete(`/products/${id}`)
            return { data: res.data, id }
        },
        onSuccess: ({ data, id }) => {
            setAllProducts(prev => prev.filter(p => p.id !== id))
            setAlert({ type: 'success', message: data.message || 'تم حذف المنتج بنجاح!' })
            queryClient.invalidateQueries({ queryKey: ['products'] })
        },
        onError: async (err, id) => {
            const errData = err.response?.data
            if (errData?.can_hide) {
                const ok = await showConfirm({
                    title: 'إخفاء المنتج بدلاً من الحذف',
                    message: `${errData.message}\n\nهل تريد إخفاء المنتج ونقله إلى صفحة المنتجات المخفية بدلاً من الحذف؟`,
                    confirmLabel: 'إخفاء المنتج',
                    danger: false,
                })
                if (ok) {
                    hideMutation.mutate(id)
                    return
                }
            }
            setAlert({ type: 'error', message: errData?.message || 'حدث خطأ أثناء حذف المنتج' })
        }
    })

    // Import Products Mutation
    const importMutation = useMutation({
        mutationFn: async (payload) => {
            const res = await api.post('/products/import', payload)
            return res.data
        },
        onSuccess: (data) => {
            setAlert({ type: 'success', message: data.message || 'تم استيراد المنتجات بنجاح!' })
            setIsImportOpen(false)
            setImportFile(null)
            queryClient.invalidateQueries({ queryKey: ['products'] })
        },
        onError: (err) => {
            setAlert({ type: 'error', message: err.response?.data?.message || 'حدث خطأ أثناء استيراد المنتجات' })
        }
    })

    const handleImageChange = (e) => {
        const file = e.target.files[0]
        if (file) {
            setFormData(prev => ({ ...prev, image: file }))
            const reader = new FileReader()
            reader.onloadend = () => setImagePreview(reader.result)
            reader.readAsDataURL(file)
        }
    }

    const handleGenerateBarcode = async () => {
        if (generatingBarcode) return
        setGeneratingBarcode(true)
        try {
            const res = await api.get('/products/generate-barcode')
            if (res.data?.barcode) {
                setFormData(prev => ({ ...prev, barcode: res.data.barcode }))
                setFormErrors(prev => ({ ...prev, barcode: undefined }))
            }
        } catch (err) {
            console.error('Failed to generate barcode', err)
        } finally {
            setGeneratingBarcode(false)
        }
    }

    const openAddModal = () => {
        setFormErrors({})
        setFormData({
            name: '',
            barcode: '',
            price: '',
            wholesale_price: '',
            retail_price: '',
            super_wholesale_price: '',
            app_price: '',
            min_price: '',
            cost_price: '',
            stock: '',
            unit: units[0]?.name || 'علبة',
            number_of_items_in_unit: 1,
            category_id: categories[0]?.id || '',
            description: '',
            is_available_on_app: true,
            max_app_order_quantity: '',
            image: null,
        })
        setImagePreview(null)
        setIsAddOpen(true)
    }

    const openEditModal = (product) => {
        setFormErrors({})
        setEditingProduct(product)
        const wholesale = product.wholesale_price ?? product.price ?? ''
        setFormData({
            name: product.name,
            barcode: product.barcode || '',
            price: wholesale,
            wholesale_price: wholesale,
            retail_price: product.retail_price ?? '',
            super_wholesale_price: product.super_wholesale_price ?? '',
            app_price: product.app_price ?? '',
            min_price: product.min_price ?? '',
            cost_price: product.cost_price || '',
            stock: product.stock,
            unit: product.unit,
            number_of_items_in_unit: product.number_of_items_in_unit,
            category_id: product.category_id,
            description: product.description || '',
            is_available_on_app: product.is_available_on_app !== undefined ? product.is_available_on_app : true,
            max_app_order_quantity: product.max_app_order_quantity !== null && product.max_app_order_quantity !== undefined ? product.max_app_order_quantity : '',
            image: null,
        })
        setImagePreview(product.image_url || null)
    }

    const validatePricesNotBelowCost = (form) => {
        const cost = parseFloat(form.cost_price)
        if (isNaN(cost) || cost <= 0) return []
        const checks = [
            { key: 'wholesale_price', label: 'سعر الجملة (الافتراضي)', raw: form.wholesale_price !== '' && form.wholesale_price !== null && form.wholesale_price !== undefined ? form.wholesale_price : form.price },
            { key: 'retail_price', label: 'سعر التجزئة', raw: form.retail_price },
            { key: 'super_wholesale_price', label: 'جملة الجملة', raw: form.super_wholesale_price },
            { key: 'app_price', label: 'سعر التطبيق', raw: form.app_price },
            { key: 'min_price', label: 'الحد الأدنى', raw: form.min_price },
        ]
        const issues = []
        checks.forEach(({ key, label, raw }) => {
            if (raw === '' || raw === null || raw === undefined) return
            const val = parseFloat(raw)
            if (!isNaN(val) && val < cost - 0.0001) {
                issues.push({
                    key,
                    label,
                    price: val,
                    cost,
                    loss: Math.round((cost - val) * 100) / 100,
                })
            }
        })
        return issues
    }

    const handleAddSubmit = (e) => {
        e.preventDefault()
        setFormErrors({})
        const issues = validatePricesNotBelowCost(formData)
        if (issues.length > 0) {
            const errs = {}
            issues.forEach((item) => {
                errs[item.key] = `${item.label} لا يمكن أن يكون أقل من سعر التكلفة (${item.cost.toFixed(2)} ج.م)`
            })
            setFormErrors(errs)
            setPriceWarning({ action: 'add', issues })
            return
        }
        const payload = new FormData()
        Object.keys(formData).forEach(key => {
            if (formData[key] !== null && formData[key] !== undefined) {
                if (key === 'is_available_on_app') {
                    payload.append(key, formData[key] ? '1' : '0')
                } else {
                    payload.append(key, formData[key])
                }
            }
        })
        addMutation.mutate(payload)
    }

    const handleEditSubmit = (e) => {
        e.preventDefault()
        setFormErrors({})
        const issues = validatePricesNotBelowCost(formData)
        if (issues.length > 0) {
            const errs = {}
            issues.forEach((item) => {
                errs[item.key] = `${item.label} لا يمكن أن يكون أقل من سعر التكلفة (${item.cost.toFixed(2)} ج.م)`
            })
            setFormErrors(errs)
            setPriceWarning({ action: 'edit', issues })
            return
        }
        const payload = new FormData()
        payload.append('_method', 'PUT')
        Object.keys(formData).forEach(key => {
            if (formData[key] !== null && formData[key] !== undefined) {
                if (key === 'is_available_on_app') {
                    payload.append(key, formData[key] ? '1' : '0')
                } else {
                    payload.append(key, formData[key])
                }
            }
        })
        editMutation.mutate({ id: editingProduct.id, payload })
    }

    const handleDelete = async (product) => {
        const ok = await showConfirm({
            title: 'حذف المنتج',
            message: 'هل أنت متأكد من حذف هذا المنتج؟ لا يمكن التراجع عن هذا الإجراء.',
            confirmLabel: 'حذف',
        })
        if (ok) {
            deleteMutation.mutate(product.id)
        }
    }

    const handleHide = async (product) => {
        const ok = await showConfirm({
            title: 'إخفاء المنتج',
            message: `هل تريد إخفاء المنتج «${product.name}»؟\n\nسيختفي من صفحة المنتجات والكاشير (POS) والموردين والتطبيق، ويمكنك استعادته في أي وقت من صفحة المنتجات المخفية.`,
            confirmLabel: 'إخفاء',
            danger: false,
        })
        if (ok) {
            hideMutation.mutate(product.id)
        }
    }

    const handleImportSubmit = (e) => {
        e.preventDefault()
        if (!importFile) return
        const payload = new FormData()
        payload.append('file', importFile)
        importMutation.mutate(payload)
    }

    const downloadProductTemplate = () => {
        const headers = ['name', 'barcode', 'price', 'cost_price', 'category', 'stock', 'unit', 'number_of_items_in_unit', 'description']
        const sampleRow = ['منتج تجريبي', '', '150', '100', 'عام', '50', 'علبة', '12', 'وصف المنتج التجريبي']
        const csvContent = '\uFEFF' + [headers.join(','), sampleRow.join(',')].join('\n')
        const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' })
        const url = URL.createObjectURL(blob)
        const link = document.createElement('a')
        link.href = url
        link.setAttribute('download', 'products_import_template.csv')
        document.body.appendChild(link)
        link.click()
        document.body.removeChild(link)
    }

    const handleExportExcel = async () => {
        try {
            const res = await api.post('/products/export', {
                category_ids: exportSelectedCategories,
                stock_status: exportStockStatus,
                app_status: exportAppStatus,
                columns: exportColumns,
            }, { responseType: 'blob' })
            
            const url = window.URL.createObjectURL(new Blob([res.data]))
            const link = document.createElement('a')
            link.href = url
            link.setAttribute('download', 'products-report.xlsx')
            document.body.appendChild(link)
            link.click()
            link.remove()
            setIsExportModalOpen(false)
        } catch (e) {
            setAlert({ type: 'error', message: 'حدث خطأ أثناء تصدير الملف' })
        }
    }

    const handlePrintPDF = async () => {
        try {
            const res = await api.post('/products/print', {
                category_ids: exportSelectedCategories,
                stock_status: exportStockStatus,
                app_status: exportAppStatus,
                columns: exportColumns,
            })
            
            const printWindow = window.open('', '_blank')
            printWindow.document.write(res.data)
            printWindow.document.close()
            setIsExportModalOpen(false)
        } catch (e) {
            setAlert({ type: 'error', message: 'حدث خطأ أثناء فتح شاشة الطباعة' })
        }
    }

    const toggleExportCategory = (id) => {
        setExportSelectedCategories(prev => {
            if (id === 'all') {
                return ['all']
            }
            const withoutAll = prev.filter(c => c !== 'all')
            if (withoutAll.includes(id)) {
                const newArr = withoutAll.filter(c => c !== id)
                return newArr.length === 0 ? ['all'] : newArr
            } else {
                return [...withoutAll, id]
            }
        })
    }

    return (
        <AppLayout
            title="المنتجات"
            subtitle={`إجمالي ${totalCount || loadedProducts.length} منتج متوفر`}
            leftScrollbar
            scrollRef={scrollContainerRef}
        >
            {/* Status/Flash Alerts */}
            {alert && (
                <div 
                    className="p-4 rounded-xl text-sm font-semibold text-center mb-6 border transition-all animate-fade-in relative flex items-center justify-between gap-4"
                    style={{
                        backgroundColor: alert.type === 'success' ? '#EBF5EF' : '#FDEEEC',
                        borderColor: alert.type === 'success' ? '#ADCBBB' : '#E8A09A',
                        color: alert.type === 'success' ? '#2E5A44' : '#922B21'
                    }}
                    dir="rtl"
                >
                    <span className="flex-1 text-right">{alert.message}</span>
                    <button 
                        onClick={() => setAlert(null)}
                        className="opacity-70 hover:opacity-100 transition-opacity"
                    >
                        <X className="w-4 h-4" />
                    </button>
                </div>
            )}

            {/* Toolbar */}
            <div className="flex flex-col gap-3.5 mb-6" dir="rtl">
                {/* Row 1: Grab-scrollable Categories */}
                <div className="w-full min-w-0">
                    <CategoryFilter
                        categories={categories}
                        selected={selectedCategory}
                        onChange={setSelectedCategory}
                    />
                </div>

                {/* Row 2: Search Input */}
                <div className="w-full">
                    <SearchInput
                        placeholder="البحث عن المنتجات بالاسم أو الباركود..."
                        value={search}
                        onChange={(e) => setSearch(e.target.value)}
                        className="w-full sm:max-w-md"
                    />
                </div>

                {/* Row 3: Filters + Actions */}
                <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3">
                    <div className="flex flex-wrap items-center gap-2.5">
                        {/* الترتيب الطبيعي / حسب الكمية */}
                        <div className="relative">
                            <select
                                value={sortBy}
                                onChange={(e) => setSortBy(e.target.value)}
                                className="h-10 px-3.5 pl-8 rounded-xl border border-[#D6D4CE] bg-white text-xs sm:text-sm font-bold text-[#1A2D23] focus:outline-none focus:border-[#2E5A44] transition-colors appearance-none cursor-pointer"
                            >
                                <option value="latest">الترتيب الطبيعي (الأحدث)</option>
                                <option value="stock_desc">ترتيب تنازلي حسب الكمية</option>
                                <option value="stock_asc">ترتيب تصاعدي حسب الكمية</option>
                            </select>
                            <div className="absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none text-[#7C7870]">
                                <ChevronDown className="w-4 h-4" />
                            </div>
                        </div>

                        {/* تطبيق الموبايل */}
                        <div className="relative">
                            <select
                                value={appFilter}
                                onChange={(e) => setAppFilter(e.target.value)}
                                className="h-10 px-3.5 pl-8 rounded-xl border border-[#D6D4CE] bg-white text-xs sm:text-sm font-bold text-[#1A2D23] focus:outline-none focus:border-[#2E5A44] transition-colors appearance-none cursor-pointer"
                            >
                                <option value="all">تطبيق الموبايل (الكل)</option>
                                <option value="available">معروض في التطبيق</option>
                                <option value="unavailable">مش معروض في التطبيق</option>
                            </select>
                            <div className="absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none text-[#7C7870]">
                                <ChevronDown className="w-4 h-4" />
                            </div>
                        </div>

                        {/* كل المنتجات / حالة المخزون */}
                        <div className="relative">
                            <select
                                value={stockFilter}
                                onChange={(e) => setStockFilter(e.target.value)}
                                className="h-10 px-3.5 pl-8 rounded-xl border border-[#D6D4CE] bg-white text-xs sm:text-sm font-bold text-[#1A2D23] focus:outline-none focus:border-[#2E5A44] transition-colors appearance-none cursor-pointer"
                            >
                                <option value="all">كل المنتجات (المخزون)</option>
                                <option value="in_stock">فيها كمية (متوفر)</option>
                                <option value="low_stock">قربت تنفذ (≤ 5)</option>
                                <option value="out_of_stock">نفذت (غير متوفر)</option>
                            </select>
                            <div className="absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none text-[#7C7870]">
                                <ChevronDown className="w-4 h-4" />
                            </div>
                        </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                        <button
                            onClick={() => setIsImportOpen(true)}
                            className="h-10 px-4 rounded-xl font-bold text-xs sm:text-sm border border-[#2E5A44] text-[#2E5A44] bg-white transition-all hover:bg-[#EEF4F1] active:scale-95 flex items-center justify-center gap-2 whitespace-nowrap"
                        >
                            <UploadCloud className="w-4 h-4" />
                            استيراد (CSV)
                        </button>
                        <button
                            onClick={() => {
                                setExportSelectedCategories(['all']);
                                setIsExportModalOpen(true);
                            }}
                            className="h-10 px-4 rounded-xl font-bold text-xs sm:text-sm border border-[#2E5A44] text-[#2E5A44] bg-white transition-all hover:bg-[#EEF4F1] active:scale-95 flex items-center justify-center gap-2 whitespace-nowrap"
                        >
                            <Printer className="w-4 h-4" />
                            تصدير / طباعة
                        </button>
                        <Button icon={Plus} onClick={openAddModal} className="h-10 whitespace-nowrap">إضافة منتج</Button>
                    </div>
                </div>
            </div>

            {/* Product List (Rows Only) */}
            <div className="bg-white rounded-2xl border border-[#EAE8E2] overflow-hidden text-right" dir="rtl">
                <div className="overflow-x-auto">
                    <table className="w-full text-right">
                        <thead>
                            <tr className="border-b border-[#EAE8E2]" style={{ backgroundColor: '#FAF9F6' }}>
                                <th className="text-center text-[11px] sm:text-xs font-semibold text-[#9A978F] uppercase tracking-wider px-1.5 sm:px-3 py-2 w-9 sm:w-14">#</th>
                                <th className="text-right text-[11px] sm:text-xs font-semibold text-[#9A978F] uppercase tracking-wider px-2 sm:px-5 py-2">المنتج</th>
                                <th className="text-right text-xs font-semibold text-[#9A978F] uppercase tracking-wider px-3 py-2 hidden md:table-cell">الباركود</th>
                                <th className="text-right text-xs font-semibold text-[#9A978F] uppercase tracking-wider px-5 py-2 hidden sm:table-cell">القسم</th>
                                <th className="text-right text-[11px] sm:text-xs font-semibold text-[#9A978F] uppercase tracking-wider px-2 sm:px-5 py-2 whitespace-nowrap">سعر البيع</th>
                                <th className="text-right text-xs font-semibold text-[#9A978F] uppercase tracking-wider px-5 py-2 hidden lg:table-cell">سعر التكلفة</th>
                                <th className="text-right text-xs font-semibold text-[#9A978F] uppercase tracking-wider px-5 py-2 hidden md:table-cell">المخزون</th>
                                <th className="text-left text-[11px] sm:text-xs font-semibold text-[#9A978F] uppercase tracking-wider px-2 sm:px-5 py-2">الخيارات</th>
                            </tr>
                        </thead>
                        <tbody>
                            {loadedProducts.map((product, i) => (
                                <tr key={product.id} className="border-b border-[#FAF9F6] hover:bg-[#FAF9F6]/50 transition-colors">
                                    <td className="px-1.5 sm:px-3 py-2 sm:py-1.5 text-center align-middle">
                                        <span className="text-[11px] sm:text-xs font-bold text-[#2E5A44] bg-[#EBF5EF] px-1.5 sm:px-2 py-0.5 rounded-md font-mono" dir="ltr">
                                            #{i + 1}
                                        </span>
                                    </td>
                                    <td className="px-2 sm:px-5 py-2 sm:py-1.5 align-middle">
                                        <div className="flex items-center gap-2 sm:gap-2.5 min-w-0">
                                            {product.image_url ? (
                                                <img 
                                                    src={product.image_url} 
                                                    alt={product.name} 
                                                    className="w-8 h-8 rounded-lg object-cover border border-[#EAE8E2] flex-shrink-0"
                                                />
                                            ) : (
                                                <img
                                                    src="/logo.jpeg"
                                                    alt={product.name}
                                                    className="w-8 h-8 rounded-lg object-contain bg-white border border-[#EAE8E2] flex-shrink-0"
                                                />
                                            )}
                                            <div className="min-w-0 flex-1">
                                                <span className="text-xs sm:text-sm font-semibold text-[#1A2D23] block break-words leading-snug">
                                                    {product.name}
                                                </span>
                                                <div className="flex items-center flex-wrap gap-1 mt-1 md:hidden text-[10px] font-semibold">
                                                    {product.category_name && (
                                                        <span className="sm:hidden px-1.5 py-0.5 rounded bg-[#FAF9F6] border border-[#EAE8E2] text-[#7C7870]">
                                                            {product.category_name}
                                                        </span>
                                                    )}
                                                    {product.stock === 0 ? (
                                                        <span className="px-1.5 py-0.5 rounded bg-[#FDEEEC] text-[#C0392B] font-bold">
                                                            نفذت الكمية
                                                        </span>
                                                    ) : product.stock <= 5 ? (
                                                        <span className="px-1.5 py-0.5 rounded bg-[#FEF3C7] text-[#92400E] font-bold">
                                                            منخفض ({Number(product.stock).toLocaleString('en-US')} {product.unit})
                                                        </span>
                                                    ) : (
                                                        <span className="px-1.5 py-0.5 rounded bg-[#EBF5EF] text-[#2E5A44]">
                                                            {Number(product.stock).toLocaleString('en-US')} {product.unit}
                                                        </span>
                                                    )}
                                                    {product.cost_price > 0 && (
                                                        <span className="lg:hidden px-1.5 py-0.5 rounded bg-[#FEF3C7] text-[#92400E]">
                                                            تكلفة: {Number(product.cost_price).toFixed(2)}
                                                        </span>
                                                    )}
                                                </div>
                                            </div>
                                        </div>
                                    </td>
                                    <td className="px-3 py-1.5 hidden md:table-cell align-middle">
                                        {product.barcode ? (
                                            <button
                                                type="button"
                                                onClick={() => setBarcodeProduct(product)}
                                                title="عرض وطباعة الباركود"
                                                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[#FAF9F6] border border-[#EAE8E2] hover:border-[#2E5A44] hover:bg-[#EEF4F1] text-[11px] font-mono font-bold text-[#1A2D23] transition-colors cursor-pointer"
                                                dir="ltr"
                                            >
                                                <Barcode className="w-3 h-3 text-[#2E5A44]" />
                                                <span>{product.barcode}</span>
                                            </button>
                                        ) : (
                                            <span className="text-xs text-[#B8B5AE]">—</span>
                                        )}
                                    </td>
                                    <td className="px-5 py-1.5 text-sm text-[#7C7870] hidden sm:table-cell">{product.category_name}</td>
                                    <td className="px-2 sm:px-5 py-2 sm:py-1.5 align-middle">
                                        <div className="flex flex-col gap-0.5">
                                            <span className="text-xs sm:text-sm font-bold text-[#1A2D23] whitespace-nowrap">
                                                {Number(product.wholesale_price ?? product.price ?? 0).toFixed(2)} ج
                                            </span>
                                            {(product.retail_price != null || product.super_wholesale_price != null || product.app_price != null || product.min_price != null) && (
                                                <div className="flex items-center gap-1 flex-wrap text-[9px] sm:text-[10px] font-bold">
                                                    {product.retail_price != null && (
                                                        <span className="px-1 sm:px-1.5 py-0.5 rounded bg-[#EFF6FF] border border-[#BFDBFE] text-[#1D4ED8] whitespace-nowrap">تجزئة: {Number(product.retail_price).toFixed(2)}</span>
                                                    )}
                                                    {product.super_wholesale_price != null && (
                                                        <span className="px-1 sm:px-1.5 py-0.5 rounded bg-[#F3E8FF] border border-[#E9D5FF] text-[#6B21A8] whitespace-nowrap">ج.ج: {Number(product.super_wholesale_price).toFixed(2)}</span>
                                                    )}
                                                    {product.app_price != null && (
                                                        <span className="px-1 sm:px-1.5 py-0.5 rounded bg-[#EEF4F1] border border-[#ADCBBB] text-[#2E5A44] whitespace-nowrap">تطبيق: {Number(product.app_price).toFixed(2)}</span>
                                                    )}
                                                    {product.min_price != null && (
                                                        <span className="px-1 sm:px-1.5 py-0.5 rounded bg-[#FDEEEC] border border-[#F5C2C0] text-[#C0392B] whitespace-nowrap">أدنى: {Number(product.min_price).toFixed(2)}</span>
                                                    )}
                                                </div>
                                            )}
                                        </div>
                                    </td>
                                    <td className="px-5 py-1.5 hidden lg:table-cell">
                                        {product.cost_price > 0
                                            ? <span className="text-xs font-bold px-2 py-0.5 rounded-full" style={{ backgroundColor: '#FEF3C7', color: '#92400E' }}>{Number(product.cost_price).toFixed(2)} ج.م</span>
                                            : <span className="text-xs text-[#B8B5AE]">—</span>
                                        }
                                    </td>
                                    <td className="px-5 py-1.5 text-sm text-[#7C7870] hidden md:table-cell">
                                        {product.stock === 0 ? (
                                            <span className="text-[#C0392B] font-semibold">نفذت الكمية</span>
                                        ) : product.stock <= 5 ? (
                                            <span className="text-[#D4A017] font-semibold">مخزون منخفض ({Number(product.stock).toLocaleString('en-US')} {product.unit})</span>
                                        ) : (
                                            <span>{Number(product.stock).toLocaleString('en-US')} {product.unit}</span>
                                        )}
                                    </td>
                                    <td className="px-1.5 sm:px-5 py-2 sm:py-1.5 text-left align-middle">
                                        <div className="flex flex-wrap sm:flex-nowrap items-center justify-end gap-1 sm:gap-1.5 max-w-[100px] sm:max-w-none mr-auto sm:mr-0">
                                            {product.barcode && (
                                                <button
                                                    onClick={() => setBarcodeProduct(product)}
                                                    className="p-1 rounded-lg hover:bg-[#EEF4F1] text-[#7C7870] hover:text-[#2E5A44] transition-colors cursor-pointer"
                                                    title="عرض وطباعة الباركود"
                                                >
                                                    <Barcode className="w-4 h-4" />
                                                </button>
                                            )}
                                            <button
                                                onClick={() => openSupplyHistoryModal(product)}
                                                className="p-1 rounded-lg hover:bg-blue-50 text-[#7C7870] hover:text-blue-700 transition-colors"
                                                title="سجل التوريدات"
                                            >
                                                <History className="w-4 h-4" />
                                            </button>
                                            <button
                                                onClick={() => openOfferModal(product)}
                                                className="p-1 rounded-lg hover:bg-[#EBF5EF] text-[#7C7870] hover:text-[#2E5A44] transition-colors"
                                                title="إضافة عرض"
                                            >
                                                <Tag className="w-4 h-4" />
                                            </button>
                                            <button
                                                onClick={() => openEditModal(product)}
                                                className="p-1 rounded-lg hover:bg-[#FAF9F6] text-[#7C7870] hover:text-[#2E5A44] transition-colors"
                                                title="تعديل"
                                            >
                                                <Edit2 className="w-4 h-4" />
                                            </button>
                                            <button
                                                onClick={() => handleHide(product)}
                                                className="p-1 rounded-lg hover:bg-amber-50 text-[#7C7870] hover:text-amber-700 transition-colors"
                                                title="إخفاء المنتج"
                                            >
                                                <EyeOff className="w-4 h-4" />
                                            </button>
                                            <button
                                                onClick={() => handleDelete(product)}
                                                className="p-1 rounded-lg hover:bg-[#FAF9F6] text-[#7C7870] hover:text-[#C0392B] transition-colors"
                                                title="حذف"
                                            >
                                                <Trash2 className="w-4 h-4" />
                                            </button>
                                        </div>
                                    </td>
                                </tr>
                            ))}
                            {loadedProducts.length === 0 && (
                                <tr>
                                    <td colSpan="8" className="px-6 py-12 text-center text-sm font-semibold text-[#9A978F]">
                                        {isProductsLoading ? 'جاري تحميل المنتجات...' : 'لم يتم العثور على أي منتج مطابق للبحث'}
                                    </td>
                                </tr>
                            )}
                        </tbody>
                    </table>
                </div>
            </div>

            {/* Infinite Scroll Sentinel */}
            {hasMore && (
                <div ref={loadMoreRef} className="h-24 w-full flex items-center justify-center">
                    {isLoadingMore && (
                        <div className="flex flex-col items-center gap-2">
                            <div className="animate-spin w-6 h-6 border-2 border-[#2E5A44] border-t-transparent rounded-full" />
                            <span className="text-xs font-semibold text-[#7C7870]">جاري تحميل المزيد...</span>
                        </div>
                    )}
                </div>
            )}

            {/* EXPORT MODAL */}
            {isExportModalOpen && (
                <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#FAF9F6]/70 backdrop-blur-md overflow-y-auto animate-fade-in">
                    <div className="bg-white rounded-3xl border border-[#EAE8E2] w-full max-w-2xl p-6 sm:p-8 shadow-2xl relative max-h-[90vh] flex flex-col">
                        {/* Header */}
                        <div className="flex items-center justify-between pb-4 border-b border-[#EAE8E2]">
                            <button
                                onClick={() => setIsExportModalOpen(false)}
                                className="p-2 rounded-xl hover:bg-[#FAF9F6] text-[#9A978F] hover:text-[#1A2D23] transition-colors"
                            >
                                <X className="w-5 h-5" />
                            </button>
                            <div className="text-right">
                                <h3 className="text-lg font-bold text-[#1A2D23]">تصدير وطباعة المنتجات</h3>
                                <p className="text-xs text-[#9A978F] mt-0.5">خصص الفلاتر والأعمدة المطلوبة للتقرير بصيغة Excel أو PDF</p>
                            </div>
                        </div>

                        {/* Modal Body with smooth scrolling */}
                        <div className="flex-1 overflow-y-auto py-5 space-y-5 text-right pr-1" dir="rtl">
                            {/* Section 1: Categories */}
                            <div className="bg-[#FAF9F6] p-4 rounded-2xl border border-[#EAE8E2]">
                                <div className="flex items-center justify-between mb-3">
                                    <label className="text-sm font-bold text-[#1A2D23]">التصنيفات</label>
                                    <span className="text-xs text-[#9A978F]">
                                        {exportSelectedCategories.includes('all') ? 'تم اختيار جميع التصنيفات' : `${exportSelectedCategories.length} تصنيف محدد`}
                                    </span>
                                </div>
                                <div className="flex flex-wrap gap-2 max-h-36 overflow-y-auto p-1">
                                    <button
                                        type="button"
                                        onClick={() => toggleExportCategory('all')}
                                        className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 ${
                                            exportSelectedCategories.includes('all')
                                                ? 'bg-[#2E5A44] text-white shadow-sm'
                                                : 'bg-white border border-[#EAE8E2] text-[#5C5950] hover:bg-[#F3F1EC]'
                                        }`}
                                    >
                                        {exportSelectedCategories.includes('all') && <Check className="w-3.5 h-3.5" />}
                                        كل التصنيفات
                                    </button>
                                    {categories.map(c => {
                                        const isChecked = exportSelectedCategories.includes(c.id);
                                        return (
                                            <button
                                                key={c.id}
                                                type="button"
                                                onClick={() => toggleExportCategory(c.id)}
                                                className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 ${
                                                    isChecked
                                                        ? 'bg-[#2E5A44] text-white shadow-sm'
                                                        : 'bg-white border border-[#EAE8E2] text-[#5C5950] hover:bg-[#F3F1EC]'
                                                }`}
                                            >
                                                {isChecked && <Check className="w-3.5 h-3.5" />}
                                                {c.name}
                                            </button>
                                        );
                                    })}
                                </div>
                            </div>

                            {/* Section 2: Filters Grid (Stock Status & App Availability) */}
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                {/* Stock Status Filter */}
                                <div className="bg-[#FAF9F6] p-4 rounded-2xl border border-[#EAE8E2]">
                                    <label className="block text-sm font-bold text-[#1A2D23] mb-2.5">حالة المخزون</label>
                                    <div className="grid grid-cols-3 gap-1.5 bg-white p-1 rounded-xl border border-[#EAE8E2]">
                                        <button
                                            type="button"
                                            onClick={() => setExportStockStatus('all')}
                                            className={`py-1.5 px-1 text-xs font-bold rounded-lg transition-all text-center ${
                                                exportStockStatus === 'all'
                                                    ? 'bg-[#2E5A44] text-white shadow-sm'
                                                    : 'text-[#5C5950] hover:bg-[#FAF9F6]'
                                            }`}
                                        >
                                            الكل
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() => setExportStockStatus('in_stock')}
                                            className={`py-1.5 px-1 text-xs font-bold rounded-lg transition-all text-center ${
                                                exportStockStatus === 'in_stock'
                                                    ? 'bg-[#2E5A44] text-white shadow-sm'
                                                    : 'text-[#5C5950] hover:bg-[#FAF9F6]'
                                            }`}
                                        >
                                            متوفر فقط
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() => setExportStockStatus('out_of_stock')}
                                            className={`py-1.5 px-1 text-xs font-bold rounded-lg transition-all text-center ${
                                                exportStockStatus === 'out_of_stock'
                                                    ? 'bg-[#BA1A1A] text-white shadow-sm'
                                                    : 'text-[#5C5950] hover:bg-[#FAF9F6]'
                                            }`}
                                        >
                                            نفذت الكمية
                                        </button>
                                    </div>
                                </div>

                                {/* App Availability Filter */}
                                <div className="bg-[#FAF9F6] p-4 rounded-2xl border border-[#EAE8E2]">
                                    <label className="block text-sm font-bold text-[#1A2D23] mb-2.5">الظهور في التطبيق</label>
                                    <div className="grid grid-cols-3 gap-1.5 bg-white p-1 rounded-xl border border-[#EAE8E2]">
                                        <button
                                            type="button"
                                            onClick={() => setExportAppStatus('all')}
                                            className={`py-1.5 px-1 text-xs font-bold rounded-lg transition-all text-center ${
                                                exportAppStatus === 'all'
                                                    ? 'bg-[#2E5A44] text-white shadow-sm'
                                                    : 'text-[#5C5950] hover:bg-[#FAF9F6]'
                                            }`}
                                        >
                                            الكل
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() => setExportAppStatus('available')}
                                            className={`py-1.5 px-1 text-xs font-bold rounded-lg transition-all text-center ${
                                                exportAppStatus === 'available'
                                                    ? 'bg-[#2E5A44] text-white shadow-sm'
                                                    : 'text-[#5C5950] hover:bg-[#FAF9F6]'
                                            }`}
                                        >
                                            معروض
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() => setExportAppStatus('unavailable')}
                                            className={`py-1.5 px-1 text-xs font-bold rounded-lg transition-all text-center ${
                                                exportAppStatus === 'unavailable'
                                                    ? 'bg-[#5C5950] text-white shadow-sm'
                                                    : 'text-[#5C5950] hover:bg-[#FAF9F6]'
                                            }`}
                                        >
                                            غير معروض
                                        </button>
                                    </div>
                                </div>
                            </div>

                            {/* Section 3: Visible Columns / Fields */}
                            <div className="bg-[#FAF9F6] p-4 rounded-2xl border border-[#EAE8E2]">
                                <div className="flex items-center justify-between mb-3">
                                    <label className="text-sm font-bold text-[#1A2D23]">الحقول والأعمدة المطلوب إظهارها في التقرير</label>
                                    <div className="flex items-center gap-2">
                                        <button
                                            type="button"
                                            onClick={() => selectAllColumns(true)}
                                            className="text-[11px] font-bold text-[#2E5A44] hover:underline"
                                        >
                                            تحديد الكل
                                        </button>
                                        <span className="text-[#EAE8E2]">|</span>
                                        <button
                                            type="button"
                                            onClick={() => selectAllColumns(false)}
                                            className="text-[11px] font-bold text-[#BA1A1A] hover:underline"
                                        >
                                            إلغاء التحديد
                                        </button>
                                    </div>
                                </div>

                                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                                    {[
                                        { key: 'id', label: 'كود المنتج' },
                                        { key: 'name', label: 'اسم المنتج' },
                                        { key: 'category', label: 'التصنيف' },
                                        { key: 'cost_price', label: 'سعر التكلفة' },
                                        { key: 'price', label: 'سعر البيع' },
                                        { key: 'stock', label: 'الكمية المتوفرة (المخزون)' },
                                        { key: 'unit', label: 'الوحدة' },
                                        { key: 'stock_status', label: 'حالة المخزون (متوفر / نفذ)' },
                                        { key: 'app_status', label: 'الظهور بالتطبيق' },
                                    ].map(col => {
                                        const isChecked = Boolean(exportColumns[col.key]);
                                        return (
                                            <label
                                                key={col.key}
                                                className={`flex items-center gap-2.5 p-2.5 rounded-xl border transition-all cursor-pointer ${
                                                    isChecked
                                                        ? 'bg-white border-[#2E5A44]/40 shadow-xs text-[#1A2D23]'
                                                        : 'bg-white/60 border-[#EAE8E2] text-[#9A978F] hover:bg-white'
                                                }`}
                                            >
                                                <input
                                                    type="checkbox"
                                                    checked={isChecked}
                                                    onChange={() => toggleExportColumn(col.key)}
                                                    className="w-4 h-4 rounded text-[#2E5A44] border-[#EAE8E2] focus:ring-[#2E5A44]"
                                                />
                                                <span className="text-xs font-semibold">{col.label}</span>
                                            </label>
                                        );
                                    })}
                                </div>
                            </div>
                        </div>

                        {/* Modal Footer with Actions */}
                        <div className="pt-4 border-t border-[#EAE8E2] flex gap-3">
                            <button
                                onClick={handleExportExcel}
                                className="flex-1 py-3 px-4 rounded-xl font-bold text-sm text-[#2E5A44] bg-[#EBF5EF] hover:bg-[#D7EBE1] active:scale-[0.99] transition-all flex items-center justify-center gap-2 border border-[#D7EBE1]"
                            >
                                <Download className="w-4 h-4" />
                                تحميل كـ Excel
                            </button>
                            <button
                                onClick={handlePrintPDF}
                                className="flex-1 py-3 px-4 rounded-xl font-bold text-sm text-white bg-[#2E5A44] hover:bg-[#234735] active:scale-[0.99] transition-all flex items-center justify-center gap-2 shadow-sm"
                            >
                                <Printer className="w-4 h-4" />
                                طباعة / حفظ كـ PDF
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* ADD MODAL with BLURRED BACKGROUND */}
            {isAddOpen && (
                <div className="fixed inset-0 z-50 flex items-start sm:items-center justify-center p-2 sm:p-4 bg-[#FAF9F6]/70 backdrop-blur-md overflow-y-auto animate-fade-in">
                    <div className="bg-white rounded-3xl border border-[#EAE8E2] w-full max-w-4xl p-4 sm:p-6 shadow-2xl relative my-auto max-h-[96vh] overflow-y-auto">
                        <button
                            onClick={() => setIsAddOpen(false)}
                            className="absolute left-4 top-4 p-2 rounded-xl hover:bg-[#FAF9F6] text-[#9A978F] hover:text-[#1A2D23] transition-colors cursor-pointer"
                        >
                            <X className="w-5 h-5" />
                        </button>

                        <h3 className="text-base sm:text-lg font-bold text-[#1A2D23] mb-3.5 text-right">إضافة منتج جديد</h3>

                        <form onSubmit={handleAddSubmit} className="space-y-3 text-right" dir="rtl">
                            {/* Top Row: Image + Name/Category/Barcode */}
                            <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-stretch">
                                <div className="sm:col-span-3">
                                    <label className="block text-xs font-semibold mb-1" style={{ color: '#5C5950' }}>صورة المنتج</label>
                                    <label className="flex flex-col items-center justify-center w-full h-[118px] border-2 border-dashed rounded-2xl cursor-pointer hover:bg-[#FAF9F6] transition-colors overflow-hidden p-1.5" style={{ borderColor: '#E2E0DA' }}>
                                        {imagePreview ? (
                                            <img src={imagePreview} alt="Preview" className="w-full h-full object-contain rounded-xl" />
                                        ) : (
                                            <div className="flex flex-col items-center justify-center text-center">
                                                <UploadCloud className="w-6 h-6 text-[#9A978F] mb-1" />
                                                <p className="text-[11px] font-semibold text-[#5C5950]">رفع صورة</p>
                                                <p className="text-[9px] text-[#B8B5AE] mt-0.5">PNG / JPG</p>
                                            </div>
                                        )}
                                        <input type="file" accept="image/*" onChange={handleImageChange} className="hidden" />
                                    </label>
                                    {formErrors.image && <p className="text-xs text-[#C0392B] mt-1">{formErrors.image}</p>}
                                </div>

                                <div className="sm:col-span-9 flex flex-col justify-between gap-2.5">
                                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                                        <div className="sm:col-span-2">
                                            <label className="block text-xs font-semibold mb-1" style={{ color: '#5C5950' }}>اسم المنتج *</label>
                                            <input
                                                type="text"
                                                placeholder="مثال: سماد عضوي 10كجم"
                                                value={formData.name}
                                                onChange={(e) => setFormData(prev => ({ ...prev, name: e.target.value }))}
                                                className="w-full px-3 py-2 rounded-xl text-sm transition-all focus:outline-none text-right font-medium"
                                                style={{ backgroundColor: '#F4F3EF', border: '1px solid #E2E0DA', color: '#1A2D23' }}
                                                required
                                            />
                                            {formErrors.name && <p className="text-xs text-[#C0392B] mt-1">{formErrors.name}</p>}
                                        </div>

                                        <div>
                                            <label className="block text-xs font-semibold mb-1" style={{ color: '#5C5950' }}>القسم *</label>
                                            <select
                                                value={formData.category_id}
                                                onChange={(e) => setFormData(prev => ({ ...prev, category_id: e.target.value }))}
                                                className="w-full px-3 py-2 rounded-xl text-sm transition-all focus:outline-none text-right font-medium appearance-none"
                                                style={{ backgroundColor: '#F4F3EF', border: '1px solid #E2E0DA', color: '#1A2D23' }}
                                                required
                                            >
                                                <option value="" disabled>اختر القسم</option>
                                                {categories.map((cat) => (
                                                    <option key={cat.id} value={cat.id}>{cat.name}</option>
                                                ))}
                                            </select>
                                            {formErrors.category_id && <p className="text-xs text-[#C0392B] mt-1">{formErrors.category_id}</p>}
                                        </div>
                                    </div>

                                    <BarcodeField
                                        value={formData.barcode}
                                        error={formErrors.barcode}
                                        onChange={(val) => setFormData(prev => ({ ...prev, barcode: val }))}
                                        onGenerate={handleGenerateBarcode}
                                        generating={generatingBarcode}
                                        compact
                                    />
                                </div>
                            </div>

                            {/* Price row (all 6 prices visible in 1 row on desktop) */}
                            <ProductPricingFields formData={formData} setFormData={setFormData} formErrors={formErrors} />

                            {/* Stock / Unit / Items row */}
                            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                                <div>
                                    <label className="block text-xs font-semibold mb-1" style={{ color: '#5C5950' }}>الكمية المتوفرة *</label>
                                    <input type="number" step="any" placeholder="0" value={formData.stock}
                                        onWheel={(e) => e.target.blur()}
                                        onChange={(e) => setFormData(prev => ({ ...prev, stock: e.target.value }))}
                                        className="w-full px-3 py-2 rounded-xl text-sm transition-all focus:outline-none text-right font-medium"
                                        style={{ backgroundColor: '#F4F3EF', border: '1px solid #E2E0DA', color: '#1A2D23' }} required />
                                    {formErrors.stock && <p className="text-xs text-[#C0392B] mt-1">{formErrors.stock}</p>}
                                </div>
                                <div>
                                    <label className="block text-xs font-semibold mb-1" style={{ color: '#5C5950' }}>الوحدة *</label>
                                    <select value={formData.unit} onChange={(e) => setFormData(prev => ({ ...prev, unit: e.target.value }))}
                                        className="w-full px-3 py-2 rounded-xl text-sm transition-all focus:outline-none text-right font-medium appearance-none"
                                        style={{ backgroundColor: '#F4F3EF', border: '1px solid #E2E0DA', color: '#1A2D23' }} required>
                                        {(units.length > 0 ? units.map((u) => u.name) : ['شكارة', 'علبة', 'كرتونة', 'شريط', 'دستة', 'لفة', 'قطعة']).concat(
                                            formData.unit && !(units.length > 0 ? units.some((u) => u.name === formData.unit) : ['شكارة', 'علبة', 'كرتونة', 'شريط', 'دستة', 'لفة', 'قطعة'].includes(formData.unit))
                                                ? [formData.unit]
                                                : []
                                        ).map((u) => (
                                            <option key={u} value={u}>{u}</option>
                                        ))}
                                    </select>
                                    {formErrors.unit && <p className="text-xs text-[#C0392B] mt-1">{formErrors.unit}</p>}
                                </div>
                                <div>
                                    <label className="block text-xs font-semibold mb-1" style={{ color: '#5C5950' }}>القطع داخل الوحدة *</label>
                                    <input type="number" placeholder="1" value={formData.number_of_items_in_unit}
                                        onWheel={(e) => e.target.blur()}
                                        onChange={(e) => setFormData(prev => ({ ...prev, number_of_items_in_unit: e.target.value }))}
                                        className="w-full px-3 py-2 rounded-xl text-sm transition-all focus:outline-none text-right font-medium"
                                        style={{ backgroundColor: '#F4F3EF', border: '1px solid #E2E0DA', color: '#1A2D23' }} required />
                                    {formErrors.number_of_items_in_unit && <p className="text-xs text-[#C0392B] mt-1">{formErrors.number_of_items_in_unit}</p>}
                                </div>
                            </div>

                            {/* Description + App Specific Options side-by-side */}
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 items-stretch">
                                <div className="flex flex-col">
                                    <label className="block text-xs font-semibold mb-1" style={{ color: '#5C5950' }}>الوصف</label>
                                    <textarea
                                        placeholder="اكتب وصفاً مبسطاً للمنتج..."
                                        value={formData.description}
                                        onChange={(e) => setFormData(prev => ({ ...prev, description: e.target.value }))}
                                        rows="2"
                                        className="w-full flex-1 px-3 py-2 rounded-xl text-sm transition-all focus:outline-none text-right font-medium resize-none"
                                        style={{ backgroundColor: '#F4F3EF', border: '1px solid #E2E0DA', color: '#1A2D23' }}
                                    />
                                    {formErrors.description && <p className="text-xs text-[#C0392B] mt-1">{formErrors.description}</p>}
                                </div>

                                <div className="p-3 rounded-2xl border border-[#ADCBBB] bg-[#EBF5EF] flex flex-col justify-between gap-2">
                                    <h4 className="text-xs font-bold text-[#2E5A44]">
                                        إعدادات العرض على تطبيق الموبايل
                                    </h4>
                                    <div className="flex flex-col sm:flex-row sm:items-center gap-2.5">
                                        <label className="flex items-center gap-2 cursor-pointer flex-shrink-0">
                                            <input
                                                type="checkbox"
                                                checked={formData.is_available_on_app}
                                                onChange={(e) => setFormData(prev => ({ ...prev, is_available_on_app: e.target.checked }))}
                                                className="w-4 h-4 text-[#2E5A44] rounded focus:ring-0"
                                            />
                                            <span className="text-xs font-bold text-[#1A2D23] whitespace-nowrap">متاح على التطبيق</span>
                                        </label>

                                        <div className="flex-1 min-w-0">
                                            <input
                                                type="number"
                                                min="1"
                                                placeholder="أقصى كمية بالتطبيق (مفتوح)"
                                                value={formData.max_app_order_quantity}
                                                onChange={(e) => setFormData(prev => ({ ...prev, max_app_order_quantity: e.target.value }))}
                                                className="w-full px-3 py-1.5 rounded-xl text-xs bg-white border border-[#EAE8E2]"
                                            />
                                            {formErrors.max_app_order_quantity && <p className="text-xs text-[#C0392B] mt-1">{formErrors.max_app_order_quantity}</p>}
                                        </div>
                                    </div>
                                </div>
                            </div>

                            <div className="flex gap-3 pt-1">
                                <button
                                    type="submit"
                                    disabled={addMutation.isPending}
                                    className="flex-1 py-2.5 rounded-xl font-bold text-sm text-white transition-all hover:opacity-95 active:scale-95 shadow-md flex items-center justify-center gap-2 cursor-pointer"
                                    style={{ backgroundColor: '#2E5A44' }}
                                >
                                    {addMutation.isPending ? 'جاري الحفظ...' : 'إضافة المنتج'}
                                </button>
                                <button
                                    type="button"
                                    onClick={() => setIsAddOpen(false)}
                                    className="flex-1 py-2.5 rounded-xl font-bold text-sm transition-all hover:bg-[#EAE8E2] border border-[#E2E0DA] cursor-pointer"
                                    style={{ color: '#5C5950' }}
                                >
                                    إلغاء
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}

            {/* EDIT MODAL with BLURRED BACKGROUND */}
            {editingProduct && (
                <div className="fixed inset-0 z-50 flex items-start sm:items-center justify-center p-2 sm:p-4 bg-[#FAF9F6]/70 backdrop-blur-md overflow-y-auto animate-fade-in">
                    <div className="bg-white rounded-3xl border border-[#EAE8E2] w-full max-w-4xl p-4 sm:p-6 shadow-2xl relative my-auto max-h-[96vh] overflow-y-auto">
                        <button
                            onClick={() => setEditingProduct(null)}
                            className="absolute left-4 top-4 p-2 rounded-xl hover:bg-[#FAF9F6] text-[#9A978F] hover:text-[#1A2D23] transition-colors cursor-pointer"
                        >
                            <X className="w-5 h-5" />
                        </button>

                        <div className="flex items-center justify-between mb-3.5 text-right pl-10" dir="rtl">
                            <h3 className="text-base sm:text-lg font-bold text-[#1A2D23]">تعديل المنتج</h3>
                            <span className="text-xs font-semibold text-[#7C7870] bg-[#FAF9F6] px-2.5 py-1 rounded-lg border border-[#EAE8E2] max-w-[260px] truncate">
                                {editingProduct.name}
                            </span>
                        </div>

                        <form onSubmit={handleEditSubmit} className="space-y-3 text-right" dir="rtl">
                            {/* Top Row: Image + Name/Category/Barcode */}
                            <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-stretch">
                                <div className="sm:col-span-3">
                                    <label className="block text-xs font-semibold mb-1" style={{ color: '#5C5950' }}>صورة المنتج</label>
                                    <label className="relative group flex flex-col items-center justify-center w-full h-[118px] border-2 border-dashed rounded-2xl cursor-pointer hover:bg-[#FAF9F6] transition-colors overflow-hidden p-1.5" style={{ borderColor: '#E2E0DA' }}>
                                        {imagePreview ? (
                                            <>
                                                <img src={imagePreview} alt="Preview" className="w-full h-full object-contain rounded-xl" />
                                                <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 flex items-center justify-center transition-opacity backdrop-blur-[1px]">
                                                    <span className="bg-white text-[#1A2D23] px-2.5 py-1 rounded-lg text-[10px] font-bold shadow flex items-center gap-1">
                                                        <UploadCloud className="w-3 h-3 text-[#2E5A44]" />
                                                        تغيير الصورة
                                                    </span>
                                                </div>
                                            </>
                                        ) : (
                                            <div className="flex flex-col items-center justify-center text-center">
                                                <UploadCloud className="w-6 h-6 text-[#9A978F] mb-1" />
                                                <p className="text-[11px] font-semibold text-[#5C5950]">رفع صورة</p>
                                                <p className="text-[9px] text-[#B8B5AE] mt-0.5">PNG / JPG</p>
                                            </div>
                                        )}
                                        <input type="file" accept="image/*" onChange={handleImageChange} className="hidden" />
                                    </label>
                                    {formErrors.image && <p className="text-xs text-[#C0392B] mt-1">{formErrors.image}</p>}
                                </div>

                                <div className="sm:col-span-9 flex flex-col justify-between gap-2.5">
                                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                                        <div className="sm:col-span-2">
                                            <label className="block text-xs font-semibold mb-1" style={{ color: '#5C5950' }}>اسم المنتج *</label>
                                            <input
                                                type="text"
                                                placeholder="مثال: سماد عضوي 10كجم"
                                                value={formData.name}
                                                onChange={(e) => setFormData(prev => ({ ...prev, name: e.target.value }))}
                                                className="w-full px-3 py-2 rounded-xl text-sm transition-all focus:outline-none text-right font-medium"
                                                style={{ backgroundColor: '#F4F3EF', border: '1px solid #E2E0DA', color: '#1A2D23' }}
                                                required
                                            />
                                            {formErrors.name && <p className="text-xs text-[#C0392B] mt-1">{formErrors.name}</p>}
                                        </div>

                                        <div>
                                            <label className="block text-xs font-semibold mb-1" style={{ color: '#5C5950' }}>القسم *</label>
                                            <select
                                                value={formData.category_id}
                                                onChange={(e) => setFormData(prev => ({ ...prev, category_id: e.target.value }))}
                                                className="w-full px-3 py-2 rounded-xl text-sm transition-all focus:outline-none text-right font-medium appearance-none"
                                                style={{ backgroundColor: '#F4F3EF', border: '1px solid #E2E0DA', color: '#1A2D23' }}
                                                required
                                            >
                                                <option value="" disabled>اختر القسم</option>
                                                {categories.map((cat) => (
                                                    <option key={cat.id} value={cat.id}>{cat.name}</option>
                                                ))}
                                            </select>
                                            {formErrors.category_id && <p className="text-xs text-[#C0392B] mt-1">{formErrors.category_id}</p>}
                                        </div>
                                    </div>

                                    <BarcodeField
                                        value={formData.barcode}
                                        error={formErrors.barcode}
                                        onChange={(val) => setFormData(prev => ({ ...prev, barcode: val }))}
                                        onGenerate={handleGenerateBarcode}
                                        generating={generatingBarcode}
                                        compact
                                    />
                                </div>
                            </div>

                            {/* Price row (all 6 prices visible in 1 row on desktop) */}
                            <ProductPricingFields formData={formData} setFormData={setFormData} formErrors={formErrors} />

                            {/* Stock / Unit / Items row */}
                            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                                <div>
                                    <label className="block text-xs font-semibold mb-1" style={{ color: '#5C5950' }}>الكمية المتوفرة *</label>
                                    <input type="number" step="any" placeholder="0" value={formData.stock}
                                        onWheel={(e) => e.target.blur()}
                                        onChange={(e) => setFormData(prev => ({ ...prev, stock: e.target.value }))}
                                        className="w-full px-3 py-2 rounded-xl text-sm transition-all focus:outline-none text-right font-medium"
                                        style={{ backgroundColor: '#F4F3EF', border: '1px solid #E2E0DA', color: '#1A2D23' }} required />
                                    {formErrors.stock && <p className="text-xs text-[#C0392B] mt-1">{formErrors.stock}</p>}
                                </div>
                                <div>
                                    <label className="block text-xs font-semibold mb-1" style={{ color: '#5C5950' }}>الوحدة *</label>
                                    <select value={formData.unit} onChange={(e) => setFormData(prev => ({ ...prev, unit: e.target.value }))}
                                        className="w-full px-3 py-2 rounded-xl text-sm transition-all focus:outline-none text-right font-medium appearance-none"
                                        style={{ backgroundColor: '#F4F3EF', border: '1px solid #E2E0DA', color: '#1A2D23' }} required>
                                        {(units.length > 0 ? units.map((u) => u.name) : ['شكارة', 'علبة', 'كرتونة', 'شريط', 'دستة', 'لفة', 'قطعة']).concat(
                                            formData.unit && !(units.length > 0 ? units.some((u) => u.name === formData.unit) : ['شكارة', 'علبة', 'كرتونة', 'شريط', 'دستة', 'لفة', 'قطعة'].includes(formData.unit))
                                                ? [formData.unit]
                                                : []
                                        ).map((u) => (
                                            <option key={u} value={u}>{u}</option>
                                        ))}
                                    </select>
                                    {formErrors.unit && <p className="text-xs text-[#C0392B] mt-1">{formErrors.unit}</p>}
                                </div>
                                <div>
                                    <label className="block text-xs font-semibold mb-1" style={{ color: '#5C5950' }}>القطع داخل الوحدة *</label>
                                    <input type="number" placeholder="1" value={formData.number_of_items_in_unit}
                                        onWheel={(e) => e.target.blur()}
                                        onChange={(e) => setFormData(prev => ({ ...prev, number_of_items_in_unit: e.target.value }))}
                                        className="w-full px-3 py-2 rounded-xl text-sm transition-all focus:outline-none text-right font-medium"
                                        style={{ backgroundColor: '#F4F3EF', border: '1px solid #E2E0DA', color: '#1A2D23' }} required />
                                    {formErrors.number_of_items_in_unit && <p className="text-xs text-[#C0392B] mt-1">{formErrors.number_of_items_in_unit}</p>}
                                </div>
                            </div>

                            {/* Description + App Specific Options side-by-side */}
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 items-stretch">
                                <div className="flex flex-col">
                                    <label className="block text-xs font-semibold mb-1" style={{ color: '#5C5950' }}>الوصف</label>
                                    <textarea
                                        placeholder="اكتب وصفاً مبسطاً للمنتج..."
                                        value={formData.description}
                                        onChange={(e) => setFormData(prev => ({ ...prev, description: e.target.value }))}
                                        rows="2"
                                        className="w-full flex-1 px-3 py-2 rounded-xl text-sm transition-all focus:outline-none text-right font-medium resize-none"
                                        style={{ backgroundColor: '#F4F3EF', border: '1px solid #E2E0DA', color: '#1A2D23' }}
                                    />
                                    {formErrors.description && <p className="text-xs text-[#C0392B] mt-1">{formErrors.description}</p>}
                                </div>

                                <div className="p-3 rounded-2xl border border-[#ADCBBB] bg-[#EBF5EF] flex flex-col justify-between gap-2">
                                    <h4 className="text-xs font-bold text-[#2E5A44]">
                                        إعدادات العرض على تطبيق الموبايل
                                    </h4>
                                    <div className="flex flex-col sm:flex-row sm:items-center gap-2.5">
                                        <label className="flex items-center gap-2 cursor-pointer flex-shrink-0">
                                            <input
                                                type="checkbox"
                                                checked={formData.is_available_on_app}
                                                onChange={(e) => setFormData(prev => ({ ...prev, is_available_on_app: e.target.checked }))}
                                                className="w-4 h-4 text-[#2E5A44] rounded focus:ring-0"
                                            />
                                            <span className="text-xs font-bold text-[#1A2D23] whitespace-nowrap">متاح على التطبيق</span>
                                        </label>

                                        <div className="flex-1 min-w-0">
                                            <input
                                                type="number"
                                                min="1"
                                                placeholder="أقصى كمية بالتطبيق (مفتوح)"
                                                value={formData.max_app_order_quantity}
                                                onChange={(e) => setFormData(prev => ({ ...prev, max_app_order_quantity: e.target.value }))}
                                                className="w-full px-3 py-1.5 rounded-xl text-xs bg-white border border-[#EAE8E2]"
                                            />
                                            {formErrors.max_app_order_quantity && <p className="text-xs text-[#C0392B] mt-1">{formErrors.max_app_order_quantity}</p>}
                                        </div>
                                    </div>
                                </div>
                            </div>

                            <div className="flex gap-3 pt-1">
                                <button
                                    type="submit"
                                    disabled={editMutation.isPending}
                                    className="flex-1 py-2.5 rounded-xl font-bold text-sm text-white transition-all hover:opacity-95 active:scale-95 shadow-md flex items-center justify-center gap-2 cursor-pointer"
                                    style={{ backgroundColor: '#2E5A44' }}
                                >
                                    {editMutation.isPending ? 'جاري الحفظ...' : 'تعديل المنتج'}
                                </button>
                                <button
                                    type="button"
                                    onClick={() => setEditingProduct(null)}
                                    className="flex-1 py-2.5 rounded-xl font-bold text-sm transition-all hover:bg-[#EAE8E2] border border-[#E2E0DA] cursor-pointer"
                                    style={{ color: '#5C5950' }}
                                >
                                    إلغاء
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}

            {/* Import Excel/CSV Modal */}
            {isImportOpen && (
                <div className="fixed inset-0 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4 z-50 animate-fade-in">
                    <div className="bg-white rounded-2xl w-full max-w-md overflow-hidden border border-[#EAE8E2] shadow-2xl">
                        <div className="px-6 py-4 border-b border-[#FAF9F6] flex items-center justify-between bg-[#FAF9F6]">
                            <h3 className="font-bold text-lg text-[#1A2D23] flex items-center gap-2">
                                <UploadCloud className="w-5 h-5 text-primary-600" />
                                استيراد منتجات من ملف إكسل (CSV)
                            </h3>
                            <button onClick={() => setIsImportOpen(false)} className="p-1 rounded-lg hover:bg-white transition-colors">
                                <X className="w-5 h-5 text-[#9A978F]" />
                            </button>
                        </div>
                        <form onSubmit={handleImportSubmit} className="p-6 space-y-4">
                            <div className="bg-[#FAF9F6] border border-[#EAE8E2] p-4 rounded-xl space-y-3 text-right">
                                <h4 className="font-bold text-xs text-[#1A2D23] flex items-center gap-1.5 justify-end">
                                    <span>تعليمات هامة للاستيراد (Database Column Headers)</span>
                                    <Info className="w-4 h-4 text-primary-600" />
                                </h4>
                                <p className="text-xs text-[#7C7870] leading-relaxed font-semibold">
                                    يرجى حفظ ملف الإكسل بصيغة <strong>CSV (Comma Delimited)</strong>. أسماء الأعمدة في الصف الأول بالإنجليزية حسب أسماء الجدول في قاعدة البيانات:
                                </p>
                                <div className="bg-[#EEF4F1] p-3 rounded-lg border border-[#ADCBBB] text-xs font-mono text-[#2E5A44] text-center select-all block overflow-x-auto whitespace-nowrap dir-ltr">
                                    name, barcode, price, cost_price, category, stock, unit, number_of_items_in_unit, description
                                </div>
                                <p className="text-[10px] text-[#9A978F]">
                                    * أعمدة "name" و "price" و "category" مطلوبة أساسياً (ويمكن استخدام المسميات بالعربية: الاسم، السعر، التصنيف).
                                </p>
                                <button
                                    type="button"
                                    onClick={downloadProductTemplate}
                                    className="w-full py-2 px-3 bg-white hover:bg-[#EEF4F1] text-[#2E5A44] font-bold text-xs rounded-xl transition-all flex items-center justify-center gap-2 border border-[#ADCBBB] shadow-sm active:scale-98"
                                >
                                    <Download className="w-4 h-4" />
                                    تنزيل نموذج ملف استيراد المنتجات (CSV Template)
                                </button>
                            </div>

                            <div className="space-y-1 text-right">
                                <label className="text-xs font-bold text-[#7C7870]">اختر ملف CSV أو Excel</label>
                                <input
                                    type="file"
                                    accept=".csv,.xlsx,.xls,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel"
                                    onChange={e => setImportFile(e.target.files[0])}
                                    className="w-full px-3 py-2 border border-[#EAE8E2] rounded-xl text-sm focus:outline-none focus:border-[#2E5A44]"
                                    required
                                />
                            </div>

                            <div className="flex items-center justify-end gap-3 pt-4 border-t border-[#FAF9F6]">
                                <button
                                    type="button"
                                    onClick={() => setIsImportOpen(false)}
                                    className="px-4 py-2 border border-[#EAE8E2] rounded-xl text-sm font-bold text-[#7C7870] hover:bg-[#FAF9F6]"
                                >
                                    إلغاء
                                </button>
                                <button
                                    type="submit"
                                    disabled={!importFile}
                                    className="px-5 py-2 rounded-xl text-sm font-bold text-white transition-all disabled:opacity-50"
                                    style={{ backgroundColor: '#2E5A44' }}
                                >
                                    بدء الاستيراد
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}

            {/* QUICK OFFER MODAL */}
            {offerProduct && (
                <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#FAF9F6]/70 backdrop-blur-md overflow-y-auto animate-fade-in">
                    <div className="bg-white rounded-3xl border border-[#EAE8E2] w-full max-w-md p-6 shadow-2xl relative" dir="rtl">
                        <button
                            onClick={() => setOfferProduct(null)}
                            className="absolute left-6 top-6 p-2 rounded-xl hover:bg-[#FAF9F6] text-[#9A978F] hover:text-[#1A2D23] transition-colors"
                        >
                            <X className="w-5 h-5" />
                        </button>

                        <div className="flex items-center gap-2 mb-4">
                            <Tag className="w-5 h-5 text-[#2E5A44]" />
                            <h3 className="text-lg font-bold text-[#1A2D23]">إضافة عرض على المنتج</h3>
                        </div>

                        <div className="p-3 rounded-2xl bg-[#EEF4F1] border border-[#ADCBBB] flex items-center gap-3 mb-5">
                            {offerProduct.image_url ? (
                                <img src={offerProduct.image_url} alt="" className="w-12 h-12 rounded-xl object-cover" />
                            ) : (
                                <img src="/logo.jpeg" alt={offerProduct.name} className="w-12 h-12 rounded-xl object-contain bg-white border border-[#EAE8E2] flex-shrink-0" />
                            )}
                            <div>
                                <p className="text-sm font-bold text-[#1A2D23]">{offerProduct.name}</p>
                                <p className="text-xs text-[#5C5950]">السعر الحالي: {offerProduct.price} ج.م</p>
                            </div>
                        </div>

                        <form onSubmit={handleOfferSubmit} className="space-y-4 text-right">
                            <div>
                                <label className="block text-xs font-bold mb-1.5 text-[#1A2D23]">سعر العرض الجديد (ج.م) *</label>
                                <input
                                    type="number"
                                    step="0.01"
                                    min="0"
                                    value={offerFormData.offer_price}
                                    onChange={e => setOfferFormData(prev => ({ ...prev, offer_price: e.target.value }))}
                                    placeholder="أدخل سعر العرض"
                                    className="w-full px-4 py-2.5 rounded-xl border text-sm font-bold bg-[#F4F3EF] border-[#E2E0DA] focus:outline-none focus:border-[#2E5A44]"
                                    required
                                />
                                {offerFormData.offer_price && parseFloat(offerFormData.offer_price) < offerProduct.price && (
                                    <p className="text-xs mt-1 font-bold text-[#2E5A44]">
                                        نسبة الخصم: {Math.round((1 - parseFloat(offerFormData.offer_price) / offerProduct.price) * 100)}%
                                    </p>
                                )}
                                {offerFormErrors.offer_price && (
                                    <p className="text-xs text-red-600 mt-1">{offerFormErrors.offer_price[0]}</p>
                                )}
                            </div>

                            <div>
                                <label className="block text-xs font-bold mb-1.5 text-[#1A2D23]">حد الشراء (اختياري)</label>
                                <input
                                    type="number"
                                    min="1"
                                    value={offerFormData.offer_max_quantity}
                                    onChange={e => setOfferFormData(prev => ({ ...prev, offer_max_quantity: e.target.value }))}
                                    placeholder="مثال: 3 قطع لكل عميل"
                                    className="w-full px-4 py-2.5 rounded-xl border text-sm font-medium bg-[#F4F3EF] border-[#E2E0DA] focus:outline-none focus:border-[#2E5A44]"
                                />
                            </div>

                            <div>
                                <label className="block text-xs font-bold mb-1.5 text-[#1A2D23]">مدة العرض والتاريخ *</label>
                                <div className="flex gap-2 mb-2">
                                    {[
                                        { label: 'يوم', days: 1 },
                                        { label: '3 أيام', days: 3 },
                                        { label: 'أسبوع', days: 7 },
                                        { label: 'شهر', days: 30 },
                                    ].map(b => (
                                        <button
                                            key={b.days}
                                            type="button"
                                            onClick={() => setPresetDurationDays(b.days)}
                                            className="px-3 py-1.5 rounded-lg border text-xs font-bold transition-all hover:bg-[#EEF4F1] hover:border-[#2E5A44]"
                                            style={{ backgroundColor: '#F4F3EF', borderColor: '#E2E0DA', color: '#2E5A44' }}
                                        >
                                            {b.label}
                                        </button>
                                    ))}
                                </div>
                                <input
                                    type="datetime-local"
                                    value={offerFormData.expires_at}
                                    onChange={e => setOfferFormData(prev => ({ ...prev, expires_at: e.target.value }))}
                                    className="w-full px-4 py-2.5 rounded-xl border text-sm font-medium bg-[#F4F3EF] border-[#E2E0DA] focus:outline-none focus:border-[#2E5A44]"
                                    required
                                />
                                {offerFormErrors.expires_at && (
                                    <p className="text-xs text-red-600 mt-1">{offerFormErrors.expires_at[0]}</p>
                                )}
                            </div>

                            <div className="flex gap-3 pt-3">
                                <button
                                    type="button"
                                    onClick={() => setOfferProduct(null)}
                                    className="flex-1 py-2.5 rounded-xl border border-[#E2E0DA] text-sm font-bold text-[#5C5950] hover:bg-[#FAF9F6]"
                                >
                                    إلغاء
                                </button>
                                <button
                                    type="submit"
                                    disabled={offerMutation.isPending}
                                    className="flex-1 py-2.5 rounded-xl text-sm font-bold text-white flex items-center justify-center gap-2"
                                    style={{ backgroundColor: '#2E5A44', opacity: offerMutation.isPending ? 0.7 : 1 }}
                                >
                                    {offerMutation.isPending ? (
                                        <div className="animate-spin w-4 h-4 border-2 border-white border-t-transparent rounded-full" />
                                    ) : (
                                        <>
                                            <Tag className="w-4 h-4" />
                                            <span>حفظ وإرسال إشعار 🚀</span>
                                        </>
                                    )}
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}

            {/* PRODUCT SUPPLY HISTORY MODAL */}
            {historyProduct && (
                <div className="fixed inset-0 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4 z-50 animate-fade-in" dir="rtl">
                    <div className="bg-white rounded-2xl w-full max-w-3xl max-h-[85vh] flex flex-col overflow-hidden border border-[#EAE8E2] shadow-2xl">
                        <div className="px-6 py-4 border-b border-[#EAE8E2] flex items-center justify-between bg-[#FAF9F6]">
                            <div className="flex items-center gap-3">
                                <div className="w-10 h-10 rounded-xl bg-blue-50 text-blue-700 flex items-center justify-center border border-blue-100">
                                    <Truck className="w-5 h-5" />
                                </div>
                                <div>
                                    <h3 className="font-bold text-base text-[#1A2D23]">سجل توريدات المنتج: {historyProduct.name}</h3>
                                    <p className="text-xs text-[#7C7870]">
                                        المخزون الحالي: {Number(historyProduct.stock || 0).toLocaleString('en-US')} {historyProduct.unit} • سعر التكلفة الحالي: {Number(historyProduct.cost_price || 0).toFixed(2)} ج.م
                                    </p>
                                </div>
                            </div>
                            <button
                                type="button"
                                onClick={() => setHistoryProduct(null)}
                                className="p-1.5 rounded-lg hover:bg-white text-[#9A978F] hover:text-[#1A2D23] transition-colors"
                            >
                                <X className="w-5 h-5" />
                            </button>
                        </div>

                        <div className="p-6 overflow-y-auto flex-1 space-y-4">
                            {supplySummary && (
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                    <div className="bg-[#FAF9F6] border border-[#EAE8E2] rounded-xl p-3 text-right">
                                        <div className="text-[11px] font-bold text-[#7C7870]">عدد مرات التوريد</div>
                                        <div className="text-lg font-extrabold text-[#1A2D23] mt-0.5">{supplySummary.total_count}</div>
                                    </div>
                                    <div className="bg-blue-50/70 border border-blue-200 rounded-xl p-3 text-right">
                                        <div className="text-[11px] font-bold text-blue-800">آخر سعر للتوريد</div>
                                        <div className="text-lg font-extrabold text-blue-900 mt-0.5">
                                            {supplySummary.last_supply_price !== null && supplySummary.last_supply_price !== undefined
                                                ? `${Number(supplySummary.last_supply_price).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ج.م`
                                                : '—'}
                                        </div>
                                    </div>
                                </div>
                            )}

                            {loadingHistory ? (
                                <div className="py-12 flex flex-col items-center justify-center gap-3">
                                    <div className="animate-spin w-7 h-7 border-2 border-[#2E5A44] border-t-transparent rounded-full" />
                                    <span className="text-xs font-semibold text-[#7C7870]">جاري تحميل سجل التوريدات...</span>
                                </div>
                            ) : historyError ? (
                                <div className="p-4 rounded-xl bg-red-50 border border-red-200 text-red-700 text-sm font-semibold text-center">
                                    {historyError}
                                </div>
                            ) : supplyHistory.length === 0 ? (
                                <div className="py-12 text-center space-y-2">
                                    <History className="w-10 h-10 text-[#C9C6BE] mx-auto" />
                                    <p className="text-sm font-bold text-[#7C7870]">لا توجد توريدات مسجلة لهذا المنتج حتى الآن</p>
                                    <p className="text-xs text-[#9A978F]">عند استيراد بضاعة لهذا المنتج من صفحة الموردين سيظهر السجل هنا تلقائياً.</p>
                                </div>
                            ) : (
                                <div className="border border-[#EAE8E2] rounded-xl overflow-hidden">
                                    <table className="w-full text-right text-sm">
                                        <thead className="bg-[#FAF9F6] border-b border-[#EAE8E2] text-xs text-[#7C7870]">
                                            <tr>
                                                <th className="px-3 py-2.5 font-bold">الفاتورة</th>
                                                <th className="px-3 py-2.5 font-bold">المورد</th>
                                                <th className="px-3 py-2.5 font-bold">الكمية</th>
                                                <th className="px-3 py-2.5 font-bold">سعر الوحدة</th>
                                                <th className="px-3 py-2.5 font-bold">الإجمالي</th>
                                                <th className="px-3 py-2.5 font-bold">الدفع</th>
                                                <th className="px-3 py-2.5 font-bold">التاريخ</th>
                                            </tr>
                                        </thead>
                                        <tbody className="divide-y divide-[#FAF9F6]">
                                            {supplyHistory.map((item) => (
                                                <tr key={item.id} className="hover:bg-[#FAF9F6]/70">
                                                    <td className="px-3 py-2 font-mono text-xs font-bold text-[#2E5A44]" dir="ltr">
                                                        {item.order_number}
                                                    </td>
                                                    <td className="px-3 py-2">
                                                        <div className="font-semibold text-[#1A2D23]">{item.supplier_name}</div>
                                                        {item.supplier_phone && (
                                                            <div className="text-[11px] text-[#7C7870]" dir="ltr">{item.supplier_phone}</div>
                                                        )}
                                                    </td>
                                                    <td className="px-3 py-2 font-bold text-[#1A2D23]">
                                                        {Number(item.quantity).toLocaleString('en-US')} {item.unit}
                                                    </td>
                                                    <td className="px-3 py-2 text-[#5C5950]">
                                                        {Number(item.unit_price).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ج.م
                                                    </td>
                                                    <td className="px-3 py-2 font-bold text-[#2E5A44]">
                                                        {Number(item.total_price).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ج.م
                                                    </td>
                                                    <td className="px-3 py-2">
                                                        <span className={`text-[11px] font-bold px-2 py-0.5 rounded-full ${item.payment_type === 'آجل' ? 'bg-amber-50 text-amber-700' : 'bg-emerald-50 text-emerald-700'}`}>
                                                            {item.payment_type}
                                                        </span>
                                                    </td>
                                                    <td className="px-3 py-2 text-xs text-[#7C7870]">
                                                        <div>{item.date}</div>
                                                        {item.notes && (
                                                            <div className="text-[11px] text-[#9A978F] mt-0.5">ملاحظة: {item.notes}</div>
                                                        )}
                                                    </td>
                                                </tr>
                                            ))}
                                        </tbody>
                                    </table>
                                </div>
                            )}
                        </div>
                    </div>
                </div>
            )}

            <BarcodeModal
                product={barcodeProduct}
                onClose={() => setBarcodeProduct(null)}
            />

            {priceWarning && (
                <div
                    className="fixed inset-0 z-[110] flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm animate-fade-in"
                    dir="rtl"
                    onClick={() => setPriceWarning(null)}
                >
                    <div
                        className="bg-white rounded-3xl border border-[#F5C2C0] w-full max-w-md p-6 shadow-2xl text-right space-y-4"
                        onClick={(e) => e.stopPropagation()}
                    >
                        <div className="flex items-start gap-3">
                            <div className="w-11 h-11 rounded-2xl bg-[#FDEEEC] border border-[#F5C2C0] flex items-center justify-center flex-shrink-0 text-[#C0392B]">
                                <AlertTriangle className="w-6 h-6" />
                            </div>
                            <div className="flex-1 min-w-0">
                                <h3 className="text-base font-extrabold text-[#C0392B]">
                                    تحذير: سعر البيع أقل من سعر التكلفة!
                                </h3>
                                <p className="text-xs font-medium text-[#5C5950] mt-1 leading-relaxed">
                                    لا يمكن {priceWarning.action === 'add' ? 'إضافة المنتج' : 'تعديل المنتج'} لأن الأسعار التالية أقل من سعر التكلفة:
                                </p>
                            </div>
                        </div>

                        <div className="space-y-2 max-h-56 overflow-y-auto">
                            {priceWarning.issues.map((item) => (
                                <div
                                    key={item.key}
                                    className="rounded-xl border border-[#F5C2C0] bg-[#FDF6F5] px-3.5 py-2.5 space-y-1 text-xs"
                                >
                                    <div className="font-bold text-[#1A2D23]">{item.label}</div>
                                    <div className="flex items-center justify-between text-[#5C5950]">
                                        <span>السعر المُدخل: <strong className="text-[#C0392B] font-mono">{item.price.toFixed(2)} ج.م</strong></span>
                                        <span>التكلفة: <strong className="text-[#1A2D23] font-mono">{item.cost.toFixed(2)} ج.م</strong></span>
                                    </div>
                                    <div className="text-[11px] font-bold text-[#C0392B]">
                                        مقدار الخسارة للوحدة: <span className="font-mono">-{item.loss.toFixed(2)} ج.م</span>
                                    </div>
                                </div>
                            ))}
                        </div>

                        <button
                            type="button"
                            autoFocus
                            onClick={() => setPriceWarning(null)}
                            className="w-full py-2.5 rounded-xl font-bold text-sm text-white bg-[#C0392B] hover:bg-[#A93226] transition-colors cursor-pointer"
                        >
                            حسناً، سأقوم بالتعديل
                        </button>
                    </div>
                </div>
            )}

        </AppLayout>
    )
}
