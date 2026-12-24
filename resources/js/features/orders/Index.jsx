import { useState, useEffect, useRef, useCallback } from 'react'
import { usePage } from '@inertiajs/react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import AppLayout from '../../shared/layouts/AppLayout'
import { SearchInput, showConfirm } from '../../shared/components'
import OrderRow from './components/OrderRow'
import OrderDetailsModal from './components/OrderDetailsModal'
import { buildPrintHTML, silentPrint } from './components/OrderDetailsModal'
import DiscountModal from './components/DiscountModal'
import { X, Smartphone, Monitor, RefreshCw } from 'lucide-react'
import api from '../../shared/services/api'

export default function OrdersIndex({
    orders: initialOrders,
    filters: initialFilters,
}) {
    const { appSettings } = usePage().props || {}
    const queryClient = useQueryClient()
    const [alert, setAlert] = useState(null)
    const [search, setSearch] = useState(initialFilters?.search || '')
    const [source, setSource] = useState(initialFilters?.source || 'all')

    // Modals
    const [detailsOrder, setDetailsOrder] = useState(null)      // full order with products
    const [discountOrder, setDiscountOrder] = useState(null)    // row-level data

    const [loadingDetails, setLoadingDetails] = useState(false)

    // Infinite scroll page state
    const [page, setPage] = useState(1)
    const [allOrders, setAllOrders] = useState(() => {
        if (initialOrders?.data) return initialOrders.data
        if (Array.isArray(initialOrders)) return initialOrders
        return []
    })
    const [hasMore, setHasMore] = useState(() => !!(initialOrders?.next_page || initialOrders?.next_page_url))
    const [isLoadingMore, setIsLoadingMore] = useState(false)
    const loadMoreRef = useRef(null)

    // Reset pagination when search or source changes
    useEffect(() => {
        setAllOrders([])
        setHasMore(true)
        setPage(1)
    }, [search, source])

    const fetchOrders = useCallback(async (pageNum) => {
        const res = await api.get('/orders', {
            params: {
                search: search || undefined,
                source: source !== 'all' ? source : undefined,
                page: pageNum,
            }
        })
        return res.data
    }, [search, source])

    // React Query: Fetch first page
    const { data: ordersData, isLoading: isOrdersLoading, refetch: refetchOrders, isRefetching } = useQuery({
        queryKey: ['orders', search, source],
        queryFn: async () => fetchOrders(1),
        staleTime: 0,
        refetchOnMount: 'always',
        refetchOnWindowFocus: 'always',
    })

    // Seed and sync allOrders on first page
    useEffect(() => {
        if (!ordersData) return
        const firstPageData = ordersData.orders?.data || ordersData?.data || []
        setAllOrders(firstPageData)
        setHasMore(!!(ordersData.orders?.next_page || ordersData.orders?.next_page_url))
    }, [ordersData])

    // Always reload orders fresh when navigating to this page or returning from bfcache/other tabs
    useEffect(() => {
        const handlePageShow = (event) => {
            if (event.persisted) {
                window.location.reload()
                return
            }
            setPage(1)
            queryClient.invalidateQueries({ queryKey: ['orders'] })
            refetchOrders()
        }

        const handleFocus = () => {
            queryClient.invalidateQueries({ queryKey: ['orders'] })
            refetchOrders()
        }

        // Trigger on mount as well to ensure latest database state
        refetchOrders()

        window.addEventListener('pageshow', handlePageShow)
        window.addEventListener('focus', handleFocus)
        return () => {
            window.removeEventListener('pageshow', handlePageShow)
            window.removeEventListener('focus', handleFocus)
        }
    }, [queryClient, refetchOrders])

    // Infinite scroll observer
    useEffect(() => {
        if (!loadMoreRef.current) return
        const observer = new IntersectionObserver(
            (entries) => {
                if (entries[0].isIntersecting && hasMore && !isLoadingMore && !isOrdersLoading) {
                    const nextPage = page + 1
                    setIsLoadingMore(true)
                    fetchOrders(nextPage).then(res => {
                        const more = res.orders?.data || res.data || []
                        setAllOrders(prev => {
                            const existingIds = new Set(prev.map(o => o.raw_id))
                            const newItems = more.filter(o => !existingIds.has(o.raw_id))
                            return [...prev, ...newItems]
                        })
                        setHasMore(!!(res.orders?.next_page || res.orders?.next_page_url))
                        setPage(nextPage)
                        setIsLoadingMore(false)
                    }).catch(() => setIsLoadingMore(false))
                }
            },
            { threshold: 0.1 }
        )
        observer.observe(loadMoreRef.current)
        return () => observer.disconnect()
    }, [hasMore, isLoadingMore, isOrdersLoading, page, fetchOrders])

    const loadedOrders = allOrders.length > 0 ? allOrders : (ordersData?.orders?.data || ordersData?.data || [])

    // Delete Order Mutation
    const deleteMutation = useMutation({
        mutationFn: async (orderId) => {
            const res = await api.delete(`/orders/${orderId}`)
            return res.data
        },
        onSuccess: (data, orderId) => {
            setAlert({ type: 'success', message: data.message || 'تم حذف الطلب بنجاح' })
            setAllOrders(prev => prev.filter(order => order.raw_id !== orderId))
            queryClient.invalidateQueries({ queryKey: ['orders'] })
        },
        onError: (err) => {
            setAlert({ type: 'error', message: err.response?.data?.message || 'حدث خطأ أثناء حذف الطلب' })
        }
    })

    const printOrder = async (order) => {
        setLoadingDetails(true)
        try {
            const res = await api.get(`/orders/${order.raw_id}`)
            silentPrint((s) => buildPrintHTML(res.data.order, s), appSettings)
        } catch {
            setAlert({ type: 'error', message: 'تعذر تحميل تفاصيل الطلب للطباعة' })
        } finally {
            setLoadingDetails(false)
        }
    }

    const openDetails = async (order) => {
        setLoadingDetails(true)
        try {
            const res = await api.get(`/orders/${order.raw_id}`)
            setDetailsOrder(res.data.order)
        } catch (err) {
            if (err.response?.status === 404) {
                setAlert({ type: 'error', message: 'هذا الطلب لم يعد موجوداً (تم حذفه أو إرجاعه بالكامل). تم تحديث القائمة تلقائياً.' })
                setAllOrders(prev => prev.filter(o => o.raw_id !== order.raw_id))
                queryClient.invalidateQueries({ queryKey: ['orders'] })
                refetchOrders()
            } else {
                setAlert({ type: 'error', message: 'تعذر تحميل تفاصيل الطلب' })
            }
        } finally {
            setLoadingDetails(false)
        }
    }

    const handleEditOrder = async (order) => {
        const orderId = order.raw_id || order.id
        const orderLabel = order.id || `#ORD-${orderId}`

        const ok = await showConfirm({
            title: 'فتح الطلب للتعديل',
            message: `هل أنت متأكد من فتح الطلب (${orderLabel}) في شاشة المبيعات (POS) للتعديل؟\n\nسيتم إرجاع المنتجات إلى الكاشير وإعادة ضبط الرصيد والمخزون لتتمكن من تعديل الطلب أو إعادة إنشائه من جديد.`,
            confirmLabel: 'فتح للتعديل',
            danger: false,
        })
        if (!ok) {
            return
        }

        setLoadingDetails(true)
        try {
            const res = await api.post(`/orders/${orderId}/edit-in-pos`)
            if (res.data?.success) {
                try {
                    localStorage.setItem('pos_editing_order', orderLabel)
                    if (res.data.original_order_id) {
                        localStorage.setItem('pos_editing_order_id', String(res.data.original_order_id))
                    }
                    if (res.data.original_created_at) {
                        localStorage.setItem('pos_editing_order_created_at', res.data.original_created_at)
                    }
                } catch (e) {}
                window.location.href = res.data.redirect_url || '/pos'
            } else {
                setAlert({ type: 'error', message: res.data?.message || 'تعذر فتح الطلب للتعديل' })
            }
        } catch (err) {
            setAlert({ type: 'error', message: err.response?.data?.message || 'حدث خطأ أثناء فتح الطلب للتعديل' })
        } finally {
            setLoadingDetails(false)
        }
    }

    const handleFullReturn = async (order) => {
        const orderId = order.raw_id || order.id
        const orderLabel = order.id || `#ORD-${orderId}`

        const ok = await showConfirm({
            title: 'إرجاع الطلب بالكامل',
            message: `هل أنت متأكد من إرجاع الطلب (${orderLabel}) بالكامل؟\n\nسيتم إلغاء الطلب نهائياً كأن لم يكن، واسترجاع كافة الكميات للمخزن وضبط رصيد العميل.`,
            confirmLabel: 'إرجاع بالكامل',
        })
        if (!ok) {
            return
        }

        setLoadingDetails(true)
        try {
            const res = await api.post(`/orders/${orderId}/full-return`)
            if (res.data?.success) {
                setAlert({ type: 'success', message: res.data?.message || 'تم إرجاع الطلب بالكامل بنجاح' })
                setAllOrders(prev => prev.filter(o => o.raw_id !== orderId))
                queryClient.invalidateQueries({ queryKey: ['orders'] })
            } else {
                setAlert({ type: 'error', message: res.data?.message || 'تعذر إرجاع الطلب' })
            }
        } catch (err) {
            setAlert({ type: 'error', message: err.response?.data?.message || 'حدث خطأ أثناء إرجاع الطلب' })
        } finally {
            setLoadingDetails(false)
        }
    }

    const handleDelete = async (orderId) => {
        const ok = await showConfirm({
            title: 'حذف الطلب',
            message: 'هل أنت متأكد من حذف هذا الطلب؟ لا يمكن التراجع عن هذا الإجراء.',
            confirmLabel: 'حذف',
        })
        if (ok) {
            deleteMutation.mutate(orderId)
        }
    }

    const thStyle = { color: '#B8B5AE', borderBottom: '1px solid #EAE8E2', backgroundColor: '#FAF9F6' }

    return (
        <AppLayout title="إدارة الطلبات" subtitle="متابعة وإدارة جميع معاملات المبيعات">
            {/* Modals */}
            {detailsOrder && (
                <OrderDetailsModal
                    order={detailsOrder}
                    onClose={() => setDetailsOrder(null)}
                    onDiscount={(o) => setDiscountOrder(o)}
                    onEditOrder={(o) => handleEditOrder(o)}
                    onFullReturn={(o) => handleFullReturn(o)}
                />
            )}
            {discountOrder && <DiscountModal order={discountOrder} onClose={() => setDiscountOrder(null)} />}

            {/* Loading overlay */}
            {loadingDetails && (
                <div className="fixed inset-0 z-40 flex items-center justify-center" style={{ backgroundColor: 'rgba(0,0,0,0.2)' }}>
                    <div className="w-8 h-8 border-2 border-[#2E5A44] border-t-transparent rounded-full animate-spin" />
                </div>
            )}

            {/* Flash Alert */}
            {alert && (
                <div className="p-4 rounded-xl text-sm font-semibold border transition-all relative flex items-center justify-between gap-4 mb-6"
                    style={{ backgroundColor: alert.type === 'success' ? '#EBF5EF' : '#FDEEEC', borderColor: alert.type === 'success' ? '#ADCBBB' : '#E8A09A', color: alert.type === 'success' ? '#2E5A44' : '#922B21' }}
                    dir="rtl">
                    <span className="flex-1 text-right">{alert.message}</span>
                    <button onClick={() => setAlert(null)} className="opacity-70 hover:opacity-100 transition-opacity"><X className="w-4 h-4" /></button>
                </div>
            )}

            {/* Toolbar: Search + Refresh + Source Filters */}
            <div className="flex flex-col sm:flex-row gap-3 items-stretch sm:items-center justify-between mb-6" dir="rtl">
                <div className="flex items-center gap-2 w-full sm:w-auto">
                    <SearchInput 
                        placeholder="البحث عن الطلبات (رقم، عميل، صنف)..." 
                        value={search} 
                        onChange={(e) => setSearch(e.target.value)} 
                        className="w-full sm:w-80" 
                    />
                    <button
                        type="button"
                        onClick={() => {
                            setPage(1)
                            queryClient.invalidateQueries({ queryKey: ['orders'] })
                            refetchOrders()
                        }}
                        className="p-2.5 rounded-xl border border-[#EAE8E2] bg-white hover:bg-[#FAF9F6] text-[#5C5950] transition-colors flex items-center justify-center flex-shrink-0 cursor-pointer shadow-sm"
                        title="تحديث قائمة الطلبات"
                    >
                        <RefreshCw className={`w-4 h-4 ${isRefetching || isOrdersLoading ? 'animate-spin text-[#2E5A44]' : ''}`} />
                    </button>
                </div>

                {/* Source Filter Buttons */}
                <div className="flex items-center gap-2 overflow-x-auto pb-1 text-xs">
                    <span className="text-[#9A978F] font-bold text-xs flex-shrink-0">مصدر الطلب:</span>
                    <button
                        onClick={() => setSource('all')}
                        className={`px-3.5 py-2 rounded-xl font-bold transition-all flex-shrink-0 ${
                            source === 'all'
                                ? 'bg-[#2E5A44] text-white shadow-sm'
                                : 'bg-white text-[#7C7870] border border-[#EAE8E2] hover:bg-[#FAF9F6]'
                        }`}
                    >
                        كل الطلبات
                    </button>
                    <button
                        onClick={() => setSource('app')}
                        className={`px-3.5 py-2 rounded-xl font-bold transition-all flex items-center gap-1.5 flex-shrink-0 ${
                            source === 'app'
                                ? 'bg-[#4338CA] text-white shadow-sm'
                                : 'bg-white text-[#7C7870] border border-[#EAE8E2] hover:bg-[#FAF9F6]'
                        }`}
                    >
                        <Smartphone className="w-3.5 h-3.5" />
                        <span>طلبات التطبيق</span>
                    </button>
                    <button
                        onClick={() => setSource('pos')}
                        className={`px-3.5 py-2 rounded-xl font-bold transition-all flex items-center gap-1.5 flex-shrink-0 ${
                            source === 'pos'
                                ? 'bg-[#2E5A44] text-white shadow-sm'
                                : 'bg-white text-[#7C7870] border border-[#EAE8E2] hover:bg-[#FAF9F6]'
                        }`}
                    >
                        <Monitor className="w-3.5 h-3.5" />
                        <span>طلبات السيستم (POS)</span>
                    </button>
                </div>
            </div>

            {/* Table */}
            <div className="rounded-2xl overflow-hidden text-right mb-6" style={{ backgroundColor: '#FFFFFF', border: '1px solid #EAE8E2' }} dir="rtl">
                <div className="hidden sm:block overflow-x-auto">
                    <table className="w-full text-right">
                        <thead>
                            <tr style={thStyle}>
                                {['معرف الطلب', 'العميل', 'العناصر', 'الإجمالي', 'التاريخ', 'نوع الدفع', 'الملاحظات', ''].map(h => (
                                    <th key={h} className="text-right text-xs font-semibold uppercase tracking-wider px-6 py-2" style={{ color: '#B8B5AE' }}>{h}</th>
                                ))}
                            </tr>
                        </thead>
                        <tbody>
                            {isOrdersLoading && loadedOrders.length === 0 ? (
                                <tr>
                                    <td colSpan="8" className="px-6 py-12 text-center text-sm font-semibold text-[#9A978F]">
                                        <div className="flex justify-center items-center gap-2">
                                            <div className="w-5 h-5 border-2 border-[#2E5A44] border-t-transparent rounded-full animate-spin"></div>
                                            <span>جاري تحميل الطلبات...</span>
                                        </div>
                                    </td>
                                </tr>
                            ) : loadedOrders.length === 0 ? (
                                <tr>
                                    <td colSpan="8" className="px-6 py-12 text-center text-sm font-semibold text-[#9A978F]">لا توجد طلبات مطابقة للبحث</td>
                                </tr>
                            ) : (
                                loadedOrders.map(order => (
                                    <OrderRow
                                        key={order.raw_id}
                                        order={order}
                                        onDetails={() => openDetails(order)}
                                        onDiscount={() => setDiscountOrder(order)}
                                        onEditOrder={() => handleEditOrder(order)}
                                        onPrint={() => printOrder(order)}
                                        onDelete={() => handleDelete(order.raw_id)}
                                    />
                                ))
                            )}
                        </tbody>
                    </table>
                </div>

                <div className="sm:hidden">
                    {isOrdersLoading && loadedOrders.length === 0 ? (
                        <div className="p-8 text-center text-sm font-semibold text-[#9A978F]">
                            <div className="flex justify-center items-center gap-2">
                                <div className="w-5 h-5 border-2 border-[#2E5A44] border-t-transparent rounded-full animate-spin"></div>
                                <span>جاري تحميل الطلبات...</span>
                            </div>
                        </div>
                    ) : loadedOrders.length === 0 ? (
                        <div className="p-8 text-center text-sm font-semibold text-[#9A978F]">لا توجد طلبات</div>
                    ) : (
                        loadedOrders.map(order => (
                            <OrderRow
                                key={order.raw_id}
                                order={order}
                                onDetails={() => openDetails(order)}
                                onDiscount={() => setDiscountOrder(order)}
                                onEditOrder={() => handleEditOrder(order)}
                                onPrint={() => printOrder(order)}
                                onDelete={() => handleDelete(order.raw_id)}
                            />
                        ))
                    )}
                </div>

                {/* Infinite Scroll Sentinel */}
                <div ref={loadMoreRef} className="py-6 flex justify-center">
                    {(isLoadingMore || (isOrdersLoading && loadedOrders.length > 0)) && (
                        <div className="flex items-center gap-2 px-4 py-2 rounded-full bg-white border border-[#EAE8E2] shadow-sm">
                            <div className="w-4 h-4 border-2 border-[#2E5A44] border-t-transparent rounded-full animate-spin"></div>
                            <span className="text-xs font-bold text-[#5C5950]">جاري تحميل المزيد من الطلبات...</span>
                        </div>
                    )}
                    {!hasMore && loadedOrders.length > 0 && (
                        <span className="text-xs font-bold text-[#9A978F]">تم تحميل جميع الطلبات</span>
                    )}
                </div>

                <div className="flex items-center justify-between px-6 py-4" style={{ borderTop: '1px solid #EAE8E2' }}>
                    <p className="text-sm" style={{ color: '#9A978F' }}>
                        عرض <span className="font-semibold" style={{ color: '#1A2D23' }}>{loadedOrders.length}</span> طلب
                    </p>
                </div>
            </div>
        </AppLayout>
    )
}
