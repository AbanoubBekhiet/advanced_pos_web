import { useState, useRef, useEffect, useCallback } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import AppLayout from '../../shared/layouts/AppLayout'
import { Button, SearchInput } from '../../shared/components'
import ProductCard from './components/ProductCard'
import CategoryFilter from './components/CategoryFilter'
import { Plus, LayoutGrid, List, Edit2, Trash2, X, Image as ImageIcon, UploadCloud, Info, Download, Tag, Printer, ChevronUp, ChevronDown, Check, History, Truck } from 'lucide-react'
import api, { getLogoUrl } from '../../shared/services/api'

function ProductPricingFields({ formData, setFormData, formErrors }) {
    return (
        <div className="p-4 rounded-2xl border border-[#EAE8E2] bg-[#FAF9F6] space-y-3">
            <h4 className="text-xs font-bold text-[#1A2D23]">أسعار المنتج</h4>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                <div>
                    <label className="block text-xs font-bold mb-1 text-[#2E5A44]">سعر الجملة (الافتراضي) *</label>
                    <input
                        type="number"
                        step="0.01"
                        min="0"
                        placeholder="0.00"
                        value={formData.wholesale_price}
                        onWheel={(e) => e.target.blur()}
                        onChange={(e) => setFormData(prev => ({
                            ...prev,
                            wholesale_price: e.target.value,
                            price: e.target.value,
                        }))}
                        className="w-full px-3 py-2 rounded-xl text-sm transition-all focus:outline-none text-right font-bold bg-white border border-[#ADCBBB] text-[#1A2D23]"
                        required
                    />
                    {(formErrors.wholesale_price || formErrors.price) && (
                        <p className="text-xs text-[#C0392B] mt-1">{formErrors.wholesale_price || formErrors.price}</p>
                    )}
                </div>
                <div>
                    <label className="block text-xs font-semibold mb-1 text-[#5C5950]">سعر التجزئة</label>
                    <input
                        type="number"
                        step="0.01"
                        min="0"
                        placeholder="اختياري"
                        value={formData.retail_price}
                        onWheel={(e) => e.target.blur()}
                        onChange={(e) => setFormData(prev => ({ ...prev, retail_price: e.target.value }))}
                        className="w-full px-3 py-2 rounded-xl text-sm transition-all focus:outline-none text-right font-medium bg-white border border-[#E2E0DA] text-[#1A2D23]"
                    />
                    {formErrors.retail_price && <p className="text-xs text-[#C0392B] mt-1">{formErrors.retail_price}</p>}
                </div>
                <div>
                    <label className="block text-xs font-semibold mb-1 text-[#5C5950]">سعر جملة الجملة</label>
                    <input
                        type="number"
                        step="0.01"
                        min="0"
                        placeholder="اختياري"
                        value={formData.super_wholesale_price}
                        onWheel={(e) => e.target.blur()}
                        onChange={(e) => setFormData(prev => ({ ...prev, super_wholesale_price: e.target.value }))}
                        className="w-full px-3 py-2 rounded-xl text-sm transition-all focus:outline-none text-right font-medium bg-white border border-[#E2E0DA] text-[#1A2D23]"
                    />
                    {formErrors.super_wholesale_price && <p className="text-xs text-[#C0392B] mt-1">{formErrors.super_wholesale_price}</p>}
                </div>
                <div>
                    <label className="block text-xs font-semibold mb-1 text-[#5C5950]">سعر التطبيق</label>
                    <input
                        type="number"
                        step="0.01"
                        min="0"
                        placeholder="نفس سعر الجملة"
                        value={formData.app_price}
                        onWheel={(e) => e.target.blur()}
                        onChange={(e) => setFormData(prev => ({ ...prev, app_price: e.target.value }))}
                        className="w-full px-3 py-2 rounded-xl text-sm transition-all focus:outline-none text-right font-medium bg-white border border-[#E2E0DA] text-[#1A2D23]"
                    />
                    {formErrors.app_price && <p className="text-xs text-[#C0392B] mt-1">{formErrors.app_price}</p>}
                </div>
                <div>
                    <label className="block text-xs font-bold mb-1 text-[#C0392B]">أقل سعر بيع (حد أدنى)</label>
                    <input
                        type="number"
                        step="0.01"
                        min="0"
                        placeholder="غير محدد"
                        value={formData.min_price}
                        onWheel={(e) => e.target.blur()}
                        onChange={(e) => setFormData(prev => ({ ...prev, min_price: e.target.value }))}
                        className="w-full px-3 py-2 rounded-xl text-sm transition-all focus:outline-none text-right font-medium bg-white border border-[#F5C2C0] text-[#1A2D23]"
                    />
                    {formErrors.min_price && <p className="text-xs text-[#C0392B] mt-1">{formErrors.min_price}</p>}
                </div>
                <div>
                    <label className="block text-xs font-semibold mb-1 text-[#5C5950]">سعر التكلفة</label>
                    <input
                        type="number"
                        step="0.01"
                        min="0"
                        placeholder="0.00"
                        value={formData.cost_price}
                        onWheel={(e) => e.target.blur()}
                        onChange={(e) => setFormData(prev => ({ ...prev, cost_price: e.target.value }))}
                        className="w-full px-3 py-2 rounded-xl text-sm transition-all focus:outline-none text-right font-medium bg-white border border-[#FDE68A] text-[#1A2D23]"
                    />
                    {formErrors.cost_price && <p className="text-xs text-[#C0392B] mt-1">{formErrors.cost_price}</p>}
                </div>
            </div>
        </div>
    )
}

export default function ProductsIndex({ products: initialProducts, total_count: initialTotalCount, categories: initialCategories, filters: initialFilters }) {
    const queryClient = useQueryClient()
    const [alert, setAlert] = useState(null)
    const [search, setSearch] = useState(initialFilters?.search || '')
    const [selectedCategory, setSelectedCategory] = useState(initialFilters?.category_id || 'all')
    const [stockFilter, setStockFilter] = useState(initialFilters?.stock_status || 'all')
    const [sortBy, setSortBy] = useState(initialFilters?.sort_by || 'latest')
    const [appFilter, setAppFilter] = useState(initialFilters?.app_status || 'all')
    const [viewMode, setViewMode] = useState('list')
    
    const [isAddOpen, setIsAddOpen] = useState(false)
    const [editingProduct, setEditingProduct] = useState(null)
    const [imagePreview, setImagePreview] = useState(null)
    const [isImportOpen, setIsImportOpen] = useState(false)
    const [importFile, setImportFile] = useState(null)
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

    // Floating Side Scroll State & Handlers
    const [scrollProgress, setScrollProgress] = useState(0)

    useEffect(() => {
        const handleScroll = () => {
            const scrollTop = window.scrollY || document.documentElement.scrollTop
            const scrollHeight = document.documentElement.scrollHeight - document.documentElement.clientHeight
            if (scrollHeight > 0) {
                setScrollProgress(Math.min(100, Math.max(0, Math.round((scrollTop / scrollHeight) * 100))))
            } else {
                setScrollProgress(0)
            }
        }

        window.addEventListener('scroll', handleScroll, { passive: true })
        handleScroll()
        return () => window.removeEventListener('scroll', handleScroll)
    }, [])

    const scrollToTop = () => {
        window.scrollTo({ top: 0, behavior: 'smooth' })
    }

    const scrollToBottom = () => {
        window.scrollTo({ top: document.documentElement.scrollHeight, behavior: 'smooth' })
    }

    const handleTrackClick = (e) => {
        const rect = e.currentTarget.getBoundingClientRect()
        const clickRatio = Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height))
        const scrollHeight = document.documentElement.scrollHeight - document.documentElement.clientHeight
        window.scrollTo({ top: clickRatio * scrollHeight, behavior: 'smooth' })
    }

    // Offer Modal State
    const [offerProduct, setOfferProduct] = useState(null)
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
            { threshold: 0.1 }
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

    // Delete Product Mutation
    const deleteMutation = useMutation({
        mutationFn: async (id) => {
            const res = await api.delete(`/products/${id}`)
            return res.data
        },
        onSuccess: (data) => {
            setAlert({ type: 'success', message: data.message || 'تم حذف المنتج بنجاح!' })
            queryClient.invalidateQueries({ queryKey: ['products'] })
        },
        onError: (err) => {
            setAlert({ type: 'error', message: err.response?.data?.message || 'حدث خطأ أثناء حذف المنتج' })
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

    const openAddModal = () => {
        setFormErrors({})
        setFormData({
            name: '',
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

    const handleAddSubmit = (e) => {
        e.preventDefault()
        setFormErrors({})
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

    const handleDelete = (product) => {
        if (window.confirm('هل أنت متأكد من حذف هذا المنتج؟')) {
            deleteMutation.mutate(product.id)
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
        const headers = ['name', 'price', 'cost_price', 'category', 'stock', 'unit', 'number_of_items_in_unit', 'description']
        const sampleRow = ['منتج تجريبي', '150', '100', 'عام', '50', 'علبة', '12', 'وصف المنتج التجريبي']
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
        <AppLayout title="المنتجات" subtitle={`إجمالي ${totalCount || loadedProducts.length} منتج متوفر`}>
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
            <div className="flex flex-col gap-4 mb-6" dir="rtl">
                {/* Top Row: Category Filter and View Toggle */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div className="flex-1 flex overflow-x-auto pb-1 -mb-1">
                        <CategoryFilter
                            categories={categories}
                            selected={selectedCategory}
                            onChange={setSelectedCategory}
                        />
                    </div>
                    <div className="flex items-center bg-[#EAE8E2] rounded-xl p-1 flex-shrink-0">
                        <button
                            onClick={() => setViewMode('list')}
                            className={`p-2 rounded-lg transition-all ${viewMode === 'list' ? 'bg-white shadow-sm text-primary-600' : 'text-[#7C7870]'}`}
                            title="عرض كصفوف"
                        >
                            <List className="w-4 h-4" />
                        </button>
                        <button
                            onClick={() => setViewMode('grid')}
                            className={`p-2 rounded-lg transition-all ${viewMode === 'grid' ? 'bg-white shadow-sm text-primary-600' : 'text-[#7C7870]'}`}
                            title="عرض ككروت"
                        >
                            <LayoutGrid className="w-4 h-4" />
                        </button>
                    </div>
                </div>

                {/* Bottom Row: Search, Filters and Action Buttons */}
                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                    <div className="flex flex-wrap items-center gap-2.5 flex-1">
                        <SearchInput
                            placeholder="البحث عن المنتجات..."
                            value={search}
                            onChange={(e) => setSearch(e.target.value)}
                            className="w-full sm:w-64"
                        />

                        {/* فلتر حالة المخزون (الكل / فيها كمية / قربت تنفذ / نفذت) */}
                        <div className="relative">
                            <select
                                value={stockFilter}
                                onChange={(e) => setStockFilter(e.target.value)}
                                className="h-11 px-3.5 pl-8 rounded-xl border border-[#D6D4CE] bg-white text-xs sm:text-sm font-bold text-[#1A2D23] focus:outline-none focus:border-[#2E5A44] transition-colors appearance-none cursor-pointer"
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

                        {/* فلتر الترتيب التنازلي / التصاعدي */}
                        <div className="relative">
                            <select
                                value={sortBy}
                                onChange={(e) => setSortBy(e.target.value)}
                                className="h-11 px-3.5 pl-8 rounded-xl border border-[#D6D4CE] bg-white text-xs sm:text-sm font-bold text-[#1A2D23] focus:outline-none focus:border-[#2E5A44] transition-colors appearance-none cursor-pointer"
                            >
                                <option value="latest">الترتيب الطبيعي (الأحدث)</option>
                                <option value="stock_desc">ترتيب تنازلي حسب الكمية</option>
                                <option value="stock_asc">ترتيب تصاعدي حسب الكمية</option>
                            </select>
                            <div className="absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none text-[#7C7870]">
                                <ChevronDown className="w-4 h-4" />
                            </div>
                        </div>

                        {/* فلتر تطبيق الموبايل (Select: الترتيب الطبيعي / معروض في التطبيق / مش معروض في التطبيق) */}
                        <div className="relative">
                            <select
                                value={appFilter}
                                onChange={(e) => setAppFilter(e.target.value)}
                                className="h-11 px-3.5 pl-8 rounded-xl border border-[#D6D4CE] bg-white text-xs sm:text-sm font-bold text-[#1A2D23] focus:outline-none focus:border-[#2E5A44] transition-colors appearance-none cursor-pointer"
                            >
                                <option value="all">تطبيق الموبايل (الكل)</option>
                                <option value="available">معروض في التطبيق</option>
                                <option value="unavailable">مش معروض في التطبيق</option>
                            </select>
                            <div className="absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none text-[#7C7870]">
                                <ChevronDown className="w-4 h-4" />
                            </div>
                        </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                        <button
                            onClick={() => setIsImportOpen(true)}
                            className="px-4 py-2.5 rounded-xl font-bold text-sm border border-[#2E5A44] text-[#2E5A44] transition-all hover:bg-[#EEF4F1] active:scale-95 flex items-center justify-center gap-2"
                        >
                            <UploadCloud className="w-4 h-4" />
                            استيراد (CSV)
                        </button>
                        <button
                            onClick={() => {
                                setExportSelectedCategories(['all']);
                                setIsExportModalOpen(true);
                            }}
                            className="px-4 py-2.5 rounded-xl font-bold text-sm border border-[#2E5A44] text-[#2E5A44] transition-all hover:bg-[#EEF4F1] active:scale-95 flex items-center justify-center gap-2"
                        >
                            <Printer className="w-4 h-4" />
                            تصدير / طباعة
                        </button>
                        <Button icon={Plus} onClick={openAddModal}>إضافة منتج</Button>
                    </div>
                </div>
            </div>

            {/* Product Grid / List */}
            {viewMode === 'grid' ? (
                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 2xl:grid-cols-6 gap-4">
                    {loadedProducts.map((product, i) => (
                        <div key={product.id}>
                            <ProductCard 
                                product={product} 
                                index={i}
                                onEdit={openEditModal}
                                onDelete={handleDelete}
                                onAddOffer={openOfferModal}
                            />
                        </div>
                    ))}
                    {loadedProducts.length === 0 && (
                        <div className="col-span-full bg-white rounded-2xl p-12 text-center border border-[#EAE8E2]">
                            <p className="text-sm font-semibold text-[#9A978F]">لم يتم العثور على أي منتج مطابق للبحث</p>
                        </div>
                    )}
                </div>
            ) : (
                <div className="bg-white rounded-2xl border border-surface-100 overflow-hidden text-right" dir="rtl">
                    <table className="w-full text-right">
                        <thead>
                            <tr className="border-b border-[#EAE8E2]" style={{ backgroundColor: '#FAF9F6' }}>
                                <th className="text-center text-xs font-semibold text-[#9A978F] uppercase tracking-wider px-3 py-2 w-14">#</th>
                                <th className="text-right text-xs font-semibold text-[#9A978F] uppercase tracking-wider px-5 py-2">المنتج</th>
                                <th className="text-right text-xs font-semibold text-[#9A978F] uppercase tracking-wider px-5 py-2 hidden sm:table-cell">القسم</th>
                                <th className="text-right text-xs font-semibold text-[#9A978F] uppercase tracking-wider px-5 py-2">سعر البيع</th>
                                <th className="text-right text-xs font-semibold text-[#9A978F] uppercase tracking-wider px-5 py-2 hidden lg:table-cell">سعر التكلفة</th>
                                <th className="text-right text-xs font-semibold text-[#9A978F] uppercase tracking-wider px-5 py-2 hidden md:table-cell">المخزون</th>
                                <th className="text-left text-xs font-semibold text-[#9A978F] uppercase tracking-wider px-5 py-2">الخيارات</th>
                            </tr>
                        </thead>
                        <tbody>
                            {loadedProducts.map((product, i) => (
                                <tr key={product.id} className="border-b border-[#FAF9F6] hover:bg-[#FAF9F6]/50 transition-colors">
                                    <td className="px-3 py-1.5 text-center">
                                        <span className="text-xs font-bold text-[#2E5A44] bg-[#EBF5EF] px-2 py-0.5 rounded-md font-mono" dir="ltr">
                                            #{i + 1}
                                        </span>
                                    </td>
                                    <td className="px-5 py-1.5">
                                        <div className="flex items-center gap-2.5">
                                            {product.image_url ? (
                                                <img 
                                                    src={product.image_url} 
                                                    alt={product.name} 
                                                    className="w-8 h-8 rounded-lg object-cover border border-[#EAE8E2]"
                                                />
                                            ) : (
                                                <img 
                                                    src={getLogoUrl()} 
                                                    alt="logo" 
                                                    className="w-8 h-8 rounded-lg object-contain p-0.5 border border-[#EAE8E2] opacity-40 bg-[#EEF4F1]"
                                                />
                                            )}
                                            <span className="text-sm font-semibold text-[#1A2D23]">{product.name}</span>
                                        </div>
                                    </td>
                                    <td className="px-5 py-1.5 text-sm text-[#7C7870] hidden sm:table-cell">{product.category_name}</td>
                                    <td className="px-5 py-1.5">
                                        <div className="flex flex-col gap-0.5">
                                            <span className="text-sm font-bold text-[#1A2D23]">
                                                {(product.wholesale_price ?? product.price).toFixed(2)} ج
                                            </span>
                                            {(product.retail_price != null || product.super_wholesale_price != null || product.app_price != null || product.min_price != null) && (
                                                <div className="flex items-center gap-1 flex-wrap text-[10px] font-semibold">
                                                    {product.retail_price != null && (
                                                        <span className="px-1.5 py-0.5 rounded bg-[#FAF9F6] border border-[#EAE8E2] text-[#5C5950]">تجزئة: {Number(product.retail_price).toFixed(2)}</span>
                                                    )}
                                                    {product.super_wholesale_price != null && (
                                                        <span className="px-1.5 py-0.5 rounded bg-[#FAF9F6] border border-[#EAE8E2] text-[#5C5950]">ج.ج: {Number(product.super_wholesale_price).toFixed(2)}</span>
                                                    )}
                                                    {product.app_price != null && (
                                                        <span className="px-1.5 py-0.5 rounded bg-[#EEF4F1] border border-[#ADCBBB] text-[#2E5A44]">تطبيق: {Number(product.app_price).toFixed(2)}</span>
                                                    )}
                                                    {product.min_price != null && (
                                                        <span className="px-1.5 py-0.5 rounded bg-[#FDEEEC] border border-[#F5C2C0] text-[#C0392B]">أدنى: {Number(product.min_price).toFixed(2)}</span>
                                                    )}
                                                </div>
                                            )}
                                        </div>
                                    </td>
                                    <td className="px-5 py-1.5 hidden lg:table-cell">
                                        {product.cost_price > 0
                                            ? <span className="text-xs font-bold px-2 py-0.5 rounded-full" style={{ backgroundColor: '#FEF3C7', color: '#92400E' }}>{product.cost_price.toFixed(2)} ج.م</span>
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
                                    <td className="px-5 py-1.5 text-left">
                                        <div className="flex items-center justify-end gap-1.5">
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
                                    <td colSpan="7" className="px-6 py-12 text-center text-sm font-semibold text-[#9A978F]">
                                        لم يتم العثور على أي منتج مطابق للبحث
                                    </td>
                                </tr>
                            )}
                        </tbody>
                    </table>
                </div>
            )}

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
                <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#FAF9F6]/70 backdrop-blur-md overflow-y-auto animate-fade-in">
                    <div className="bg-white rounded-3xl border border-[#EAE8E2] w-full max-w-2xl p-6 sm:p-8 shadow-2xl relative">
                        <button
                            onClick={() => setIsAddOpen(false)}
                            className="absolute left-6 top-6 p-2 rounded-xl hover:bg-[#FAF9F6] text-[#9A978F] hover:text-[#1A2D23] transition-colors"
                        >
                            <X className="w-5 h-5" />
                        </button>

                        <h3 className="text-lg font-bold text-[#1A2D23] mb-6 text-right">إضافة منتج جديد</h3>

                        <form onSubmit={handleAddSubmit} className="space-y-5 text-right" dir="rtl">
                            {/* Image Upload Zone */}
                            <div>
                                <label className="block text-sm font-semibold mb-2" style={{ color: '#5C5950' }}>صورة المنتج</label>
                                <div className="flex items-center justify-center w-full">
                                    <label className="flex flex-col items-center justify-center w-full h-36 border-2 border-dashed rounded-2xl cursor-pointer hover:bg-[#FAF9F6] transition-colors" style={{ borderColor: '#E2E0DA' }}>
                                        {imagePreview ? (
                                            <img src={imagePreview} alt="Preview" className="w-full h-full object-cover rounded-2xl" />
                                        ) : (
                                            <div className="flex flex-col items-center justify-center pt-5 pb-6">
                                                <UploadCloud className="w-8 h-8 text-[#9A978F] mb-2" />
                                                <p className="text-xs font-semibold text-[#5C5950]">اضغط لرفع صورة المنتج</p>
                                                <p className="text-[10px] text-[#B8B5AE] mt-1">PNG, JPG أو GIF بحد أقصى 2 ميجابايت</p>
                                            </div>
                                        )}
                                        <input type="file" accept="image/*" onChange={handleImageChange} className="hidden" />
                                    </label>
                                </div>
                                {formErrors.image && <p className="text-xs text-[#C0392B] mt-1">{formErrors.image}</p>}
                            </div>

                            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                                <div className="md:col-span-2">
                                    <label className="block text-sm font-semibold mb-1.5" style={{ color: '#5C5950' }}>اسم المنتج</label>
                                    <input
                                        type="text"
                                        placeholder="مثال: سماد عضوي 10كجم"
                                        value={formData.name}
                                        onChange={(e) => setFormData(prev => ({ ...prev, name: e.target.value }))}
                                        className="w-full px-4 py-2.5 rounded-xl text-sm transition-all focus:outline-none text-right font-medium"
                                        style={{ backgroundColor: '#F4F3EF', border: '1px solid #E2E0DA', color: '#1A2D23' }}
                                        required
                                    />
                                    {formErrors.name && <p className="text-xs text-[#C0392B] mt-1">{formErrors.name}</p>}
                                </div>

                                <div>
                                    <label className="block text-sm font-semibold mb-1.5" style={{ color: '#5C5950' }}>القسم</label>
                                    <select
                                        value={formData.category_id}
                                        onChange={(e) => setFormData(prev => ({ ...prev, category_id: e.target.value }))}
                                        className="w-full px-4 py-2.5 rounded-xl text-sm transition-all focus:outline-none text-right font-medium appearance-none"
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

                            {/* Price row */}
                            <ProductPricingFields formData={formData} setFormData={setFormData} formErrors={formErrors} />
                            {/* Stock / Unit / Items row */}
                            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                                <div>
                                    <label className="block text-sm font-semibold mb-1.5" style={{ color: '#5C5950' }}>الكمية المتوفرة</label>
                                    <input type="number" step="any" placeholder="0" value={formData.stock}
                                        onWheel={(e) => e.target.blur()}
                                        onChange={(e) => setFormData(prev => ({ ...prev, stock: e.target.value }))}
                                        className="w-full px-4 py-2.5 rounded-xl text-sm transition-all focus:outline-none text-right font-medium"
                                        style={{ backgroundColor: '#F4F3EF', border: '1px solid #E2E0DA', color: '#1A2D23' }} required />
                                    {formErrors.stock && <p className="text-xs text-[#C0392B] mt-1">{formErrors.stock}</p>}
                                </div>
                                <div>
                                    <label className="block text-sm font-semibold mb-1.5" style={{ color: '#5C5950' }}>الوحدة</label>
                                    <select value={formData.unit} onChange={(e) => setFormData(prev => ({ ...prev, unit: e.target.value }))}
                                        className="w-full px-4 py-2.5 rounded-xl text-sm transition-all focus:outline-none text-right font-medium appearance-none"
                                        style={{ backgroundColor: '#F4F3EF', border: '1px solid #E2E0DA', color: '#1A2D23' }} required>
                                        {['شكارة', 'علبة', 'كرتونة', 'شريط', 'دستة', 'لفة', 'قطعة'].map((u) => (
                                            <option key={u} value={u}>{u}</option>
                                        ))}
                                    </select>
                                    {formErrors.unit && <p className="text-xs text-[#C0392B] mt-1">{formErrors.unit}</p>}
                                </div>
                                <div>
                                    <label className="block text-sm font-semibold mb-1.5" style={{ color: '#5C5950' }}>القطع داخل الوحدة</label>
                                    <input type="number" placeholder="1" value={formData.number_of_items_in_unit}
                                        onWheel={(e) => e.target.blur()}
                                        onChange={(e) => setFormData(prev => ({ ...prev, number_of_items_in_unit: e.target.value }))}
                                        className="w-full px-4 py-2.5 rounded-xl text-sm transition-all focus:outline-none text-right font-medium"
                                        style={{ backgroundColor: '#F4F3EF', border: '1px solid #E2E0DA', color: '#1A2D23' }} required />
                                    {formErrors.number_of_items_in_unit && <p className="text-xs text-[#C0392B] mt-1">{formErrors.number_of_items_in_unit}</p>}
                                </div>
                            </div>

                            <div>
                                <label className="block text-sm font-semibold mb-1.5" style={{ color: '#5C5950' }}>الوصف</label>
                                <textarea
                                    placeholder="اكتب وصفاً مبسطاً للمنتج..."
                                    value={formData.description}
                                    onChange={(e) => setFormData(prev => ({ ...prev, description: e.target.value }))}
                                    rows="3"
                                    className="w-full px-4 py-2.5 rounded-xl text-sm transition-all focus:outline-none text-right font-medium resize-none"
                                    style={{ backgroundColor: '#F4F3EF', border: '1px solid #E2E0DA', color: '#1A2D23' }}
                                />
                                {formErrors.description && <p className="text-xs text-[#C0392B] mt-1">{formErrors.description}</p>}
                            </div>

                            {/* App Specific Options */}
                            <div className="p-4 rounded-2xl border border-[#ADCBBB] bg-[#EBF5EF] space-y-3">
                                <h4 className="text-xs font-bold text-[#2E5A44] flex items-center gap-1.5">
                                    <span>إعدادات العرض والشراء على تطبيق الموبايل</span>
                                </h4>
                                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-center">
                                    <label className="flex items-center gap-2 cursor-pointer">
                                        <input
                                            type="checkbox"
                                            checked={formData.is_available_on_app}
                                            onChange={(e) => setFormData(prev => ({ ...prev, is_available_on_app: e.target.checked }))}
                                            className="w-4 h-4 text-[#2E5A44] rounded focus:ring-0"
                                        />
                                        <span className="text-xs font-bold text-[#1A2D23]">متاح للعرض للعملاء على التطبيق</span>
                                    </label>

                                    <div>
                                        <label className="block text-xs font-bold text-[#5C5950] mb-1">أقصى كمية مسموحة للشراء من التطبيق</label>
                                        <input
                                            type="number"
                                            min="1"
                                            placeholder="غير محدد (مفتوح)"
                                            value={formData.max_app_order_quantity}
                                            onChange={(e) => setFormData(prev => ({ ...prev, max_app_order_quantity: e.target.value }))}
                                            className="w-full px-3 py-2 rounded-xl text-xs bg-white border border-[#EAE8E2]"
                                        />
                                        {formErrors.max_app_order_quantity && <p className="text-xs text-[#C0392B] mt-1">{formErrors.max_app_order_quantity}</p>}
                                    </div>
                                </div>
                            </div>

                            <div className="flex gap-3 pt-2">
                                <button
                                    type="submit"
                                    disabled={addMutation.isPending}
                                    className="flex-1 py-3 rounded-xl font-bold text-white transition-all hover:opacity-95 active:scale-95 shadow-md flex items-center justify-center gap-2"
                                    style={{ backgroundColor: '#2E5A44' }}
                                >
                                    {addMutation.isPending ? 'جاري الحفظ...' : 'إضافة المنتج'}
                                </button>
                                <button
                                    type="button"
                                    onClick={() => setIsAddOpen(false)}
                                    className="flex-1 py-3 rounded-xl font-bold transition-all hover:bg-[#EAE8E2] border border-[#E2E0DA]"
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
                <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/40 backdrop-blur-sm overflow-y-auto animate-fade-in">
                    <div className="bg-white rounded-3xl border border-[#EAE8E2] w-full max-w-2xl p-5 sm:p-8 shadow-2xl relative my-auto max-h-[92vh] overflow-y-auto">
                        <button
                            onClick={() => setEditingProduct(null)}
                            className="absolute left-5 top-5 p-2 rounded-xl hover:bg-[#FAF9F6] text-[#9A978F] hover:text-[#1A2D23] transition-colors"
                        >
                            <X className="w-5 h-5" />
                        </button>

                        <div className="flex items-center justify-between mb-4 text-right" dir="rtl">
                            <h3 className="text-lg font-bold text-[#1A2D23]">تعديل المنتج</h3>
                            <span className="text-xs font-semibold text-[#7C7870] bg-[#FAF9F6] px-2.5 py-1 rounded-lg border border-[#EAE8E2] max-w-[200px] truncate">
                                {editingProduct.name}
                            </span>
                        </div>

                        <form onSubmit={handleEditSubmit} className="space-y-5 text-right" dir="rtl">
                            {/* Product Image Header (Full Display + Mobile Friendly) */}
                            <div>
                                <label className="block text-xs sm:text-sm font-bold mb-2 text-[#5C5950]">صورة المنتج</label>
                                <div className="relative group w-full h-44 sm:h-56 bg-[#FAF9F6] border-2 border-dashed border-[#D6D4CE] hover:border-[#2E5A44] rounded-2xl overflow-hidden transition-all flex flex-col items-center justify-center p-2">
                                    {imagePreview ? (
                                        <>
                                            <img
                                                src={imagePreview}
                                                alt="Preview"
                                                className="w-full h-full object-contain rounded-xl"
                                            />
                                            <label className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 flex items-center justify-center cursor-pointer transition-opacity backdrop-blur-[2px]">
                                                <div className="bg-white text-[#1A2D23] px-4 py-2 rounded-xl text-xs font-bold shadow-lg flex items-center gap-2 hover:bg-[#FAF9F6] active:scale-95 transition-transform">
                                                    <UploadCloud className="w-4 h-4 text-[#2E5A44]" />
                                                    تغيير صورة المنتج
                                                </div>
                                                <input type="file" accept="image/*" onChange={handleImageChange} className="hidden" />
                                            </label>
                                            {/* Mobile always-visible change button */}
                                            <label className="sm:hidden absolute bottom-2 right-2 bg-white/95 text-[#1A2D23] px-3 py-1.5 rounded-lg text-[11px] font-bold shadow border border-[#EAE8E2] flex items-center gap-1.5 cursor-pointer active:scale-95">
                                                <UploadCloud className="w-3.5 h-3.5 text-[#2E5A44]" />
                                                تغيير الصورة
                                                <input type="file" accept="image/*" onChange={handleImageChange} className="hidden" />
                                            </label>
                                        </>
                                    ) : (
                                        <label className="w-full h-full flex flex-col items-center justify-center cursor-pointer p-4 text-center">
                                            <UploadCloud className="w-9 h-9 text-[#9A978F] mb-2" />
                                            <p className="text-xs font-bold text-[#2E5A44]">اضغط لإضافة أو تصوير صورة للمنتج</p>
                                            <p className="text-[10px] text-[#9A978F] mt-1">تظهر بالكامل دون اقتصاص (PNG, JPG, WEBP)</p>
                                            <input type="file" accept="image/*" onChange={handleImageChange} className="hidden" />
                                        </label>
                                    )}
                                </div>
                                {formErrors.image && <p className="text-xs text-[#C0392B] mt-1">{formErrors.image}</p>}
                            </div>

                            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                                <div className="md:col-span-2">
                                    <label className="block text-sm font-semibold mb-1.5" style={{ color: '#5C5950' }}>اسم المنتج</label>
                                    <input
                                        type="text"
                                        placeholder="مثال: سماد عضوي 10كجم"
                                        value={formData.name}
                                        onChange={(e) => setFormData(prev => ({ ...prev, name: e.target.value }))}
                                        className="w-full px-4 py-2.5 rounded-xl text-sm transition-all focus:outline-none text-right font-medium"
                                        style={{ backgroundColor: '#F4F3EF', border: '1px solid #E2E0DA', color: '#1A2D23' }}
                                        required
                                    />
                                    {formErrors.name && <p className="text-xs text-[#C0392B] mt-1">{formErrors.name}</p>}
                                </div>

                                <div>
                                    <label className="block text-sm font-semibold mb-1.5" style={{ color: '#5C5950' }}>القسم</label>
                                    <select
                                        value={formData.category_id}
                                        onChange={(e) => setFormData(prev => ({ ...prev, category_id: e.target.value }))}
                                        className="w-full px-4 py-2.5 rounded-xl text-sm transition-all focus:outline-none text-right font-medium appearance-none"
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

                            {/* Price row */}
                            <ProductPricingFields formData={formData} setFormData={setFormData} formErrors={formErrors} />
                            {/* Stock / Unit / Items row */}
                            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                                <div>
                                    <label className="block text-sm font-semibold mb-1.5" style={{ color: '#5C5950' }}>الكمية المتوفرة</label>
                                    <input type="number" step="any" placeholder="0" value={formData.stock}
                                        onWheel={(e) => e.target.blur()}
                                        onChange={(e) => setFormData(prev => ({ ...prev, stock: e.target.value }))}
                                        className="w-full px-4 py-2.5 rounded-xl text-sm transition-all focus:outline-none text-right font-medium"
                                        style={{ backgroundColor: '#F4F3EF', border: '1px solid #E2E0DA', color: '#1A2D23' }} required />
                                    {formErrors.stock && <p className="text-xs text-[#C0392B] mt-1">{formErrors.stock}</p>}
                                </div>
                                <div>
                                    <label className="block text-sm font-semibold mb-1.5" style={{ color: '#5C5950' }}>الوحدة</label>
                                    <select value={formData.unit} onChange={(e) => setFormData(prev => ({ ...prev, unit: e.target.value }))}
                                        className="w-full px-4 py-2.5 rounded-xl text-sm transition-all focus:outline-none text-right font-medium appearance-none"
                                        style={{ backgroundColor: '#F4F3EF', border: '1px solid #E2E0DA', color: '#1A2D23' }} required>
                                        {['شكارة', 'علبة', 'كرتونة', 'شريط', 'دستة', 'لفة', 'قطعة'].map((u) => (
                                            <option key={u} value={u}>{u}</option>
                                        ))}
                                    </select>
                                    {formErrors.unit && <p className="text-xs text-[#C0392B] mt-1">{formErrors.unit}</p>}
                                </div>
                                <div>
                                    <label className="block text-sm font-semibold mb-1.5" style={{ color: '#5C5950' }}>القطع داخل الوحدة</label>
                                    <input type="number" placeholder="1" value={formData.number_of_items_in_unit}
                                        onWheel={(e) => e.target.blur()}
                                        onChange={(e) => setFormData(prev => ({ ...prev, number_of_items_in_unit: e.target.value }))}
                                        className="w-full px-4 py-2.5 rounded-xl text-sm transition-all focus:outline-none text-right font-medium"
                                        style={{ backgroundColor: '#F4F3EF', border: '1px solid #E2E0DA', color: '#1A2D23' }} required />
                                    {formErrors.number_of_items_in_unit && <p className="text-xs text-[#C0392B] mt-1">{formErrors.number_of_items_in_unit}</p>}
                                </div>
                            </div>

                            <div>
                                <label className="block text-sm font-semibold mb-1.5" style={{ color: '#5C5950' }}>الوصف</label>
                                <textarea
                                    placeholder="اكتب وصفاً مبسطاً للمنتج..."
                                    value={formData.description}
                                    onChange={(e) => setFormData(prev => ({ ...prev, description: e.target.value }))}
                                    rows="3"
                                    className="w-full px-4 py-2.5 rounded-xl text-sm transition-all focus:outline-none text-right font-medium resize-none"
                                    style={{ backgroundColor: '#F4F3EF', border: '1px solid #E2E0DA', color: '#1A2D23' }}
                                />
                                {formErrors.description && <p className="text-xs text-[#C0392B] mt-1">{formErrors.description}</p>}
                            </div>

                            {/* App Specific Options */}
                            <div className="p-4 rounded-2xl border border-[#ADCBBB] bg-[#EBF5EF] space-y-3">
                                <h4 className="text-xs font-bold text-[#2E5A44] flex items-center gap-1.5">
                                    <span>إعدادات العرض والشراء على تطبيق الموبايل</span>
                                </h4>
                                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-center">
                                    <label className="flex items-center gap-2 cursor-pointer">
                                        <input
                                            type="checkbox"
                                            checked={formData.is_available_on_app}
                                            onChange={(e) => setFormData(prev => ({ ...prev, is_available_on_app: e.target.checked }))}
                                            className="w-4 h-4 text-[#2E5A44] rounded focus:ring-0"
                                        />
                                        <span className="text-xs font-bold text-[#1A2D23]">متاح للعرض للعملاء على التطبيق</span>
                                    </label>

                                    <div>
                                        <label className="block text-xs font-bold text-[#5C5950] mb-1">أقصى كمية مسموحة للشراء من التطبيق</label>
                                        <input
                                            type="number"
                                            min="1"
                                            placeholder="غير محدد (مفتوح)"
                                            value={formData.max_app_order_quantity}
                                            onChange={(e) => setFormData(prev => ({ ...prev, max_app_order_quantity: e.target.value }))}
                                            className="w-full px-3 py-2 rounded-xl text-xs bg-white border border-[#EAE8E2]"
                                        />
                                        {formErrors.max_app_order_quantity && <p className="text-xs text-[#C0392B] mt-1">{formErrors.max_app_order_quantity}</p>}
                                    </div>
                                </div>
                            </div>

                            <div className="flex gap-3 pt-2">
                                <button
                                    type="submit"
                                    disabled={editMutation.isPending}
                                    className="flex-1 py-3 rounded-xl font-bold text-white transition-all hover:opacity-95 active:scale-95 shadow-md flex items-center justify-center gap-2"
                                    style={{ backgroundColor: '#2E5A44' }}
                                >
                                    {editMutation.isPending ? 'جاري الحفظ...' : 'تعديل المنتج'}
                                </button>
                                <button
                                    type="button"
                                    onClick={() => setEditingProduct(null)}
                                    className="flex-1 py-3 rounded-xl font-bold transition-all hover:bg-[#EAE8E2] border border-[#E2E0DA]"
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
                                    name, price, cost_price, category, stock, unit, number_of_items_in_unit, description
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
                                <div className="w-12 h-12 rounded-xl bg-white flex items-center justify-center text-xl">📦</div>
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

            {/* Floating Side Scroll Controller */}
            <div 
                className="fixed left-5 sm:left-7 bottom-8 z-30 hidden md:flex flex-col items-center gap-1.5 p-2 bg-white/95 backdrop-blur-md rounded-2xl shadow-xl border border-[#EAE8E2] transition-all duration-300 hover:shadow-2xl select-none"
                style={{ direction: 'rtl' }}
            >
                {/* Scroll to Top Button */}
                <button
                    type="button"
                    onClick={scrollToTop}
                    className="p-2.5 rounded-xl hover:bg-[#EBF5EF] text-[#5C5950] hover:text-[#2E5A44] transition-all active:scale-90 group relative flex items-center justify-center cursor-pointer"
                    title="الصعود لأول الصفحة"
                >
                    <ChevronUp className="w-5 h-5 transition-transform group-hover:-translate-y-0.5" />
                    <span className="absolute left-full ml-2.5 px-2.5 py-1 bg-[#1A2D23] text-white text-[11px] font-bold rounded-lg opacity-0 pointer-events-none group-hover:opacity-100 transition-opacity whitespace-nowrap shadow-lg">
                        أول الصفحة
                    </span>
                </button>

                {/* Interactive Scroll Progress Track */}
                <div 
                    onClick={handleTrackClick}
                    className="w-2 h-20 bg-[#F4F3EF] hover:bg-[#EAE8E2] rounded-full overflow-hidden relative my-0.5 cursor-pointer transition-colors group relative"
                    title={`انقر للتنقل السريع (${scrollProgress}%)`}
                >
                    <div
                        className="w-full bg-[#2E5A44] rounded-full transition-all duration-150 pointer-events-none"
                        style={{ height: `${scrollProgress}%` }}
                    />
                </div>

                {/* Percentage Display */}
                <span className="text-[10px] font-bold text-[#7C7870] font-mono leading-none py-0.5" dir="ltr">
                    {scrollProgress}%
                </span>

                {/* Scroll to Bottom Button */}
                <button
                    type="button"
                    onClick={scrollToBottom}
                    className="p-2.5 rounded-xl hover:bg-[#EBF5EF] text-[#5C5950] hover:text-[#2E5A44] transition-all active:scale-90 group relative flex items-center justify-center cursor-pointer"
                    title="النزول لآخر الصفحة"
                >
                    <ChevronDown className="w-5 h-5 transition-transform group-hover:translate-y-0.5" />
                    <span className="absolute left-full ml-2.5 px-2.5 py-1 bg-[#1A2D23] text-white text-[11px] font-bold rounded-lg opacity-0 pointer-events-none group-hover:opacity-100 transition-opacity whitespace-nowrap shadow-lg">
                        آخر الصفحة
                    </span>
                </button>
            </div>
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

        </AppLayout>
    )
}
