import { useState, useRef, useEffect, useCallback } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import AppLayout from '../../shared/layouts/AppLayout'
import { SearchInput, showConfirm } from '../../shared/components'
import ProductSearchSelect from '../../shared/components/ProductSearchSelect'
import {
    SlidersHorizontal, TrendingDown, TrendingUp, Trash2, Check,
    AlertCircle, X, PlusCircle, MinusCircle, Plus
} from 'lucide-react'
import api from '../../shared/services/api'

function fmtMoney(n) {
    return `${Number(n || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ج.م`
}

function todayStr() {
    const d = new Date()
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

export default function ProductAdjustments() {
    const queryClient = useQueryClient()
    const [alert, setAlert] = useState(null)
    const [isModalOpen, setIsModalOpen] = useState(false)

    // Modal form state
    const [adjType, setAdjType] = useState('negative') // 'negative' | 'positive'
    const [productId, setProductId] = useState('')
    const [selectedProduct, setSelectedProduct] = useState(null)
    const [quantity, setQuantity] = useState('')
    const [unitCost, setUnitCost] = useState('')
    const [adjDate, setAdjDate] = useState(todayStr)
    const [notes, setNotes] = useState('')

    // Filter state
    const [typeFilter, setTypeFilter] = useState('all')
    const [search, setSearch] = useState('')
    const [fromDate, setFromDate] = useState('')
    const [toDate, setToDate] = useState('')

    // Infinite scroll state
    const [page, setPage] = useState(1)
    const [rows, setRows] = useState([])
    const [hasMore, setHasMore] = useState(true)
    const [isLoadingMore, setIsLoadingMore] = useState(false)
    const loadMoreRef = useRef(null)

    useEffect(() => {
        setRows([])
        setPage(1)
        setHasMore(true)
    }, [typeFilter, search, fromDate, toDate])

    const fetchAdjustments = useCallback(async (pageNum) => {
        const res = await api.get('/product-adjustments', {
            params: {
                type: typeFilter !== 'all' ? typeFilter : undefined,
                search: search.trim() || undefined,
                from: fromDate || undefined,
                to: toDate || undefined,
                page: pageNum,
            },
        })
        return res.data
    }, [typeFilter, search, fromDate, toDate])

    const { data, isLoading } = useQuery({
        queryKey: ['product-adjustments', typeFilter, search, fromDate, toDate],
        queryFn: () => fetchAdjustments(1),
        staleTime: 0,
    })

    useEffect(() => {
        if (!data) return
        setRows(data.adjustments?.data || [])
        setHasMore(!!data.adjustments?.next_page)
    }, [data])

    useEffect(() => {
        if (!loadMoreRef.current) return
        const observer = new IntersectionObserver(
            (entries) => {
                if (entries[0].isIntersecting && hasMore && !isLoadingMore && !isLoading) {
                    const nextPage = page + 1
                    setIsLoadingMore(true)
                    fetchAdjustments(nextPage)
                        .then((res) => {
                            const more = res.adjustments?.data || []
                            setRows((prev) => [...prev, ...more])
                            setHasMore(!!res.adjustments?.next_page)
                            setPage(nextPage)
                            setIsLoadingMore(false)
                        })
                        .catch(() => setIsLoadingMore(false))
                }
            },
            { threshold: 0.1 }
        )
        observer.observe(loadMoreRef.current)
        return () => observer.disconnect()
    }, [hasMore, isLoadingMore, isLoading, page, fetchAdjustments])

    const invalidateRelated = () => {
        queryClient.invalidateQueries({ queryKey: ['product-adjustments'] })
        queryClient.invalidateQueries({ queryKey: ['products'] })
        queryClient.invalidateQueries({ queryKey: ['pos'] })
        queryClient.invalidateQueries({ queryKey: ['dashboard'] })
    }

    const resetModalForm = () => {
        setAdjType('negative')
        setProductId('')
        setSelectedProduct(null)
        setQuantity('')
        setUnitCost('')
        setAdjDate(todayStr())
        setNotes('')
    }

    const openAddModal = () => {
        resetModalForm()
        setIsModalOpen(true)
    }

    const storeMutation = useMutation({
        mutationFn: async (payload) => {
            const res = await api.post('/product-adjustments', payload)
            return res.data
        },
        onSuccess: (res) => {
            setAlert({ type: 'success', message: res.message || 'تم تسجيل التسوية بنجاح' })
            setIsModalOpen(false)
            resetModalForm()
            invalidateRelated()
        },
        onError: (err) => {
            setAlert({
                type: 'error',
                message: err.response?.data?.message || 'حدث خطأ أثناء تسجيل التسوية',
            })
        },
    })

    const deleteMutation = useMutation({
        mutationFn: async (id) => {
            const res = await api.delete(`/product-adjustments/${id}`)
            return res.data
        },
        onSuccess: (res) => {
            setAlert({ type: 'success', message: res.message || 'تم إلغاء التسوية بنجاح' })
            invalidateRelated()
        },
        onError: (err) => {
            setAlert({
                type: 'error',
                message: err.response?.data?.message || 'تعذر إلغاء التسوية',
            })
        },
    })

    const handleProductSelect = (id, productObj) => {
        setProductId(id)
        setSelectedProduct(productObj || null)
        if (productObj) {
            const defaultVal = Number(productObj.cost_price) > 0 ? productObj.cost_price : (productObj.price ?? 0)
            setUnitCost(String(defaultVal))
        } else {
            setUnitCost('')
        }
    }

    const handleSubmit = (e) => {
        e.preventDefault()
        if (!productId) {
            setAlert({ type: 'error', message: 'يرجى اختيار المنتج أولاً' })
            return
        }
        const qty = parseFloat(quantity)
        if (!qty || qty <= 0) {
            setAlert({ type: 'error', message: 'يرجى إدخال كمية صحيحة أكبر من صفر' })
            return
        }
        storeMutation.mutate({
            product_id: productId,
            type: adjType,
            quantity: qty,
            unit_cost: unitCost !== '' ? parseFloat(unitCost) : undefined,
            adjustment_date: adjDate,
            notes: notes.trim() || null,
        })
    }

    const previewTotal = (parseFloat(quantity || 0) || 0) * (parseFloat(unitCost || 0) || 0)

    return (
        <AppLayout
            title="تسوية المنتجات"
            subtitle="تسجيل تسوية بالسالب (فقد / عجز) أو بالموجب (زيادة مخزون) وتأثيرها المباشر على الكمية والمكسب"
        >
            {alert && (
                <div
                    className="p-4 rounded-xl text-sm font-semibold mb-5 border flex items-center justify-between gap-4 animate-fade-in"
                    style={{
                        backgroundColor: alert.type === 'success' ? '#EBF5EF' : '#FDEEEC',
                        borderColor: alert.type === 'success' ? '#ADCBBB' : '#E8A09A',
                        color: alert.type === 'success' ? '#2E5A44' : '#922B21',
                    }}
                    dir="rtl"
                >
                    <div className="flex items-center gap-2">
                        {alert.type === 'success' ? <Check className="w-4 h-4" /> : <AlertCircle className="w-4 h-4" />}
                        <span>{alert.message}</span>
                    </div>
                    <button onClick={() => setAlert(null)} className="opacity-70 hover:opacity-100">
                        <X className="w-4 h-4" />
                    </button>
                </div>
            )}

            <div className="space-y-4" dir="rtl">
                {/* Search + Filters + Add Button */}
                <div className="bg-white rounded-2xl border border-[#EAE8E2] p-4 space-y-3">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <SearchInput
                            placeholder="ابحث باسم المنتج أو السبب..."
                            value={search}
                            onChange={(e) => setSearch(e.target.value)}
                            className="w-full sm:max-w-md"
                        />
                        <button
                            type="button"
                            onClick={openAddModal}
                            className="h-10 px-5 rounded-xl bg-[#2E5A44] text-white font-bold text-xs sm:text-sm hover:bg-[#234535] transition-colors flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap flex-shrink-0"
                        >
                            <Plus className="w-4 h-4" />
                            <span>إضافة تسوية</span>
                        </button>
                    </div>

                    <div className="flex flex-wrap items-center gap-2.5">
                        <select
                            value={typeFilter}
                            onChange={(e) => setTypeFilter(e.target.value)}
                            className="h-10 px-3.5 rounded-xl border border-[#D6D4CE] bg-[#FAF9F6] text-xs sm:text-sm font-bold text-[#1A2D23] focus:outline-none focus:border-[#2E5A44] cursor-pointer"
                        >
                            <option value="all">كل التسويات</option>
                            <option value="negative">تسوية بالسالب</option>
                            <option value="positive">تسوية بالموجب</option>
                        </select>

                        <div className="flex items-center gap-2 text-xs">
                            <span className="font-bold text-[#7C7870]">من</span>
                            <input
                                type="date"
                                value={fromDate}
                                onChange={(e) => setFromDate(e.target.value)}
                                className="h-10 px-2.5 rounded-xl border border-[#D6D4CE] bg-[#FAF9F6] font-semibold text-[#1A2D23]"
                                dir="ltr"
                            />
                            <span className="font-bold text-[#7C7870]">إلى</span>
                            <input
                                type="date"
                                value={toDate}
                                onChange={(e) => setToDate(e.target.value)}
                                className="h-10 px-2.5 rounded-xl border border-[#D6D4CE] bg-[#FAF9F6] font-semibold text-[#1A2D23]"
                                dir="ltr"
                            />
                        </div>
                    </div>
                </div>

                {/* Adjustments Table */}
                <div className="bg-white rounded-2xl border border-[#EAE8E2] overflow-hidden">
                    {isLoading && rows.length === 0 ? (
                        <div className="p-12 flex flex-col items-center gap-3">
                            <div className="animate-spin w-7 h-7 border-2 border-[#2E5A44] border-t-transparent rounded-full" />
                            <span className="text-sm font-semibold text-[#7C7870]">جاري تحميل التسويات...</span>
                        </div>
                    ) : rows.length === 0 ? (
                        <div className="p-12 text-center text-sm font-semibold text-[#9A978F]">
                            لا توجد تسويات مسجلة حتى الآن
                        </div>
                    ) : (
                        <div className="overflow-x-auto">
                            <table className="w-full text-right">
                                <thead>
                                    <tr className="border-b border-[#EAE8E2] text-xs font-bold text-[#7C7870] bg-[#FAF9F6]">
                                        <th className="px-4 py-3">النوع</th>
                                        <th className="px-4 py-3">المنتج</th>
                                        <th className="px-4 py-3">الكمية</th>
                                        <th className="px-4 py-3">سعر التكلفة</th>
                                        <th className="px-4 py-3">الأثر على المكسب</th>
                                        <th className="px-4 py-3">التاريخ</th>
                                        <th className="px-4 py-3">السبب / الملاحظات</th>
                                        <th className="px-4 py-3 text-left">إلغاء</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {rows.map((row) => {
                                        const isNeg = row.type === 'negative'
                                        return (
                                            <tr key={row.id} className="border-b border-[#FAF9F6] hover:bg-[#FAF9F6]/60 text-sm">
                                                <td className="px-4 py-3">
                                                    <span
                                                        className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-bold ${
                                                            isNeg
                                                                ? 'bg-[#FDEEEC] text-[#C0392B]'
                                                                : 'bg-[#EBF5EF] text-[#2E5A44]'
                                                        }`}
                                                    >
                                                        {isNeg ? <TrendingDown className="w-3.5 h-3.5" /> : <TrendingUp className="w-3.5 h-3.5" />}
                                                        {isNeg ? 'تسوية بالسالب' : 'تسوية بالموجب'}
                                                    </span>
                                                </td>
                                                <td className="px-4 py-3 font-bold text-[#1A2D23]">{row.product_name}</td>
                                                <td className="px-4 py-3 font-bold">
                                                    <span className={isNeg ? 'text-[#C0392B]' : 'text-[#2E5A44]'}>
                                                        {isNeg ? '-' : '+'}{row.quantity} {row.product_unit}
                                                    </span>
                                                </td>
                                                <td className="px-4 py-3 text-xs font-semibold text-[#5C5950]">
                                                    {fmtMoney(row.unit_cost)}
                                                </td>
                                                <td className={`px-4 py-3 font-extrabold ${isNeg ? 'text-[#C0392B]' : 'text-[#2E5A44]'}`}>
                                                    {isNeg ? '-' : '+'}{fmtMoney(row.total_value)}
                                                </td>
                                                <td className="px-4 py-3 text-xs font-mono text-[#7C7870]" dir="ltr">
                                                    {row.adjustment_date}
                                                </td>
                                                <td className="px-4 py-3 text-xs text-[#5C5950]">
                                                    {row.notes || '—'}
                                                </td>
                                                <td className="px-4 py-3 text-left">
                                                    <button
                                                        type="button"
                                                        disabled={deleteMutation.isPending}
                                                        onClick={async () => {
                                                            const ok = await showConfirm({
                                                                title: 'إلغاء التسوية',
                                                                message: 'هل تريد إلغاء هذه التسوية وإرجاع الكمية والمكسب كما كان؟',
                                                                confirmLabel: 'إلغاء التسوية',
                                                            })
                                                            if (ok) {
                                                                deleteMutation.mutate(row.id)
                                                            }
                                                        }}
                                                        className="p-1.5 rounded-lg text-[#9A978F] hover:text-[#C0392B] hover:bg-[#FDEEEC] transition-colors cursor-pointer"
                                                        title="إلغاء التسوية"
                                                    >
                                                        <Trash2 className="w-4 h-4" />
                                                    </button>
                                                </td>
                                            </tr>
                                        )
                                    })}
                                </tbody>
                            </table>
                        </div>
                    )}

                    {hasMore && (
                        <div ref={loadMoreRef} className="h-16 flex items-center justify-center">
                            {isLoadingMore && (
                                <div className="animate-spin w-5 h-5 border-2 border-[#2E5A44] border-t-transparent rounded-full" />
                            )}
                        </div>
                    )}
                </div>
            </div>

            {/* Add Adjustment Modal */}
            {isModalOpen && (
                <div
                    className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4 animate-fade-in"
                    onClick={(e) => e.target === e.currentTarget && setIsModalOpen(false)}
                >
                    <div
                        className="bg-white rounded-2xl shadow-2xl w-full max-w-lg border border-[#EAE8E2]"
                        dir="rtl"
                    >
                        <div className="flex items-center justify-between px-6 py-4 border-b border-[#EAE8E2] bg-[#FAF9F6] rounded-t-2xl">
                            <div className="flex items-center gap-2.5">
                                <div className="w-9 h-9 rounded-xl bg-[#EEF4F1] text-[#2E5A44] flex items-center justify-center">
                                    <SlidersHorizontal className="w-5 h-5" />
                                </div>
                                <div>
                                    <h3 className="text-base font-bold text-[#1A2D23]">إضافة تسوية جديدة</h3>
                                    <p className="text-[11px] text-[#7C7870]">تعدل المخزون والمكسب في الإحصائيات تلقائياً</p>
                                </div>
                            </div>
                            <button
                                type="button"
                                onClick={() => setIsModalOpen(false)}
                                className="p-1.5 rounded-lg text-[#9A978F] hover:bg-[#EAE8E2] hover:text-[#1A2D23] transition-colors"
                            >
                                <X className="w-4 h-4" />
                            </button>
                        </div>

                        <form onSubmit={handleSubmit} className="p-6 space-y-4">
                            <div>
                                <label className="block text-xs font-bold text-[#5C5950] mb-1.5">نوع التسوية *</label>
                                <div className="grid grid-cols-2 gap-2.5">
                                    <button
                                        type="button"
                                        onClick={() => setAdjType('negative')}
                                        className="px-3 py-2.5 rounded-xl text-xs sm:text-sm font-bold border-2 transition-all flex items-center justify-center gap-2 cursor-pointer"
                                        style={
                                            adjType === 'negative'
                                                ? { backgroundColor: '#FDEEEC', borderColor: '#C0392B', color: '#C0392B' }
                                                : { backgroundColor: '#FAF9F6', borderColor: '#E2E0DA', color: '#5C5950' }
                                        }
                                    >
                                        <MinusCircle className="w-4 h-4" />
                                        تسوية بالسالب (فقد)
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => setAdjType('positive')}
                                        className="px-3 py-2.5 rounded-xl text-xs sm:text-sm font-bold border-2 transition-all flex items-center justify-center gap-2 cursor-pointer"
                                        style={
                                            adjType === 'positive'
                                                ? { backgroundColor: '#EBF5EF', borderColor: '#2E5A44', color: '#2E5A44' }
                                                : { backgroundColor: '#FAF9F6', borderColor: '#E2E0DA', color: '#5C5950' }
                                        }
                                    >
                                        <PlusCircle className="w-4 h-4" />
                                        تسوية بالموجب (زيادة)
                                    </button>
                                </div>
                            </div>

                            <div>
                                <label className="block text-xs font-bold text-[#5C5950] mb-1.5">المنتج *</label>
                                <ProductSearchSelect
                                    value={productId}
                                    onChange={handleProductSelect}
                                    selectedProduct={selectedProduct}
                                    placeholder="ابحث واختر المنتج..."
                                />
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                                <div>
                                    <label className="block text-xs font-bold text-[#5C5950] mb-1.5">
                                        الكمية {selectedProduct?.unit ? `(${selectedProduct.unit})` : ''} *
                                    </label>
                                    <input
                                        type="number"
                                        step="0.01"
                                        min="0.01"
                                        value={quantity}
                                        onWheel={(e) => e.target.blur()}
                                        onChange={(e) => setQuantity(e.target.value)}
                                        placeholder="0"
                                        className="w-full h-11 px-3 rounded-xl border border-[#D6D4CE] bg-[#FAF9F6] text-sm font-bold text-[#1A2D23] focus:outline-none focus:border-[#2E5A44]"
                                        required
                                    />
                                </div>

                                <div>
                                    <label className="block text-xs font-bold text-[#5C5950] mb-1.5">سعر التكلفة</label>
                                    <input
                                        type="number"
                                        step="0.01"
                                        min="0"
                                        value={unitCost}
                                        onWheel={(e) => e.target.blur()}
                                        onChange={(e) => setUnitCost(e.target.value)}
                                        placeholder="0.00"
                                        className="w-full h-11 px-3 rounded-xl border border-[#D6D4CE] bg-[#FAF9F6] text-sm font-bold text-[#1A2D23] focus:outline-none focus:border-[#2E5A44]"
                                    />
                                </div>

                                <div>
                                    <label className="block text-xs font-bold text-[#5C5950] mb-1.5">التاريخ *</label>
                                    <input
                                        type="date"
                                        value={adjDate}
                                        onChange={(e) => setAdjDate(e.target.value)}
                                        className="w-full h-11 px-2.5 rounded-xl border border-[#D6D4CE] bg-[#FAF9F6] text-xs font-semibold text-[#1A2D23] focus:outline-none focus:border-[#2E5A44]"
                                        dir="ltr"
                                        required
                                    />
                                </div>
                            </div>

                            <div>
                                <label className="block text-xs font-bold text-[#5C5950] mb-1.5">السبب / ملاحظات</label>
                                <input
                                    type="text"
                                    value={notes}
                                    onChange={(e) => setNotes(e.target.value)}
                                    placeholder={adjType === 'negative' ? 'مثال: تالف، كسر، عجز جرد...' : 'مثال: بضاعة زائدة عند الجرد...'}
                                    className="w-full h-11 px-3.5 rounded-xl border border-[#D6D4CE] bg-[#FAF9F6] text-sm text-[#1A2D23] focus:outline-none focus:border-[#2E5A44]"
                                />
                            </div>

                            {selectedProduct && (
                                <div className="p-3 rounded-xl bg-[#FAF9F6] border border-[#EAE8E2] flex items-center justify-between text-xs font-bold">
                                    <span className="text-[#5C5950]">
                                        المخزون الحالي: {selectedProduct.stock} {selectedProduct.unit}
                                    </span>
                                    <span className={adjType === 'negative' ? 'text-[#C0392B]' : 'text-[#2E5A44]'}>
                                        الأثر على المكسب: {adjType === 'negative' ? '-' : '+'} {fmtMoney(previewTotal)}
                                    </span>
                                </div>
                            )}

                            <div className="flex items-center justify-end gap-2.5 pt-2">
                                <button
                                    type="button"
                                    onClick={() => setIsModalOpen(false)}
                                    className="px-4 py-2.5 rounded-xl text-xs font-bold border border-[#EAE8E2] text-[#5C5950] hover:bg-[#FAF9F6]"
                                >
                                    إلغاء
                                </button>
                                <button
                                    type="submit"
                                    disabled={storeMutation.isPending}
                                    className="px-5 py-2.5 rounded-xl text-xs font-bold text-white transition-all hover:opacity-90 disabled:opacity-50 cursor-pointer"
                                    style={{ backgroundColor: adjType === 'negative' ? '#C0392B' : '#2E5A44' }}
                                >
                                    {storeMutation.isPending
                                        ? 'جاري الحفظ...'
                                        : adjType === 'negative'
                                            ? 'حفظ تسوية بالسالب'
                                            : 'حفظ تسوية بالموجب'}
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}
        </AppLayout>
    )
}
