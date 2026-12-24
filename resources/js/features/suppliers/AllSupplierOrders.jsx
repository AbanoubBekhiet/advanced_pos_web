import { useState, useEffect, useRef, useCallback } from 'react'
import { usePage, router } from '@inertiajs/react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import AppLayout from '../../shared/layouts/AppLayout'
import { SearchInput, showConfirm } from '../../shared/components'
import SupplierOrderRow from './components/SupplierOrderRow'
import SupplierOrderDetailsModal, { buildSupplierPrintHTML } from './components/SupplierOrderDetailsModal'
import EditSupplierOrderModal from './components/EditSupplierOrderModal'
import { silentPrint } from '../orders/components/OrderDetailsModal'
import { X, RefreshCw, Banknote, CreditCard, ShoppingCart } from 'lucide-react'
import api from '../../shared/services/api'

export default function AllSupplierOrders({
    orders: initialOrders,
    filters: initialFilters,
}) {
    const { appSettings } = usePage().props || {}
    const queryClient = useQueryClient()
    const [alert, setAlert] = useState(null)
    const [search, setSearch] = useState(initialFilters?.search || '')
    const [paymentType, setPaymentType] = useState(initialFilters?.payment_type || 'all')

    // Modals
    const [detailsOrder, setDetailsOrder] = useState(null)
    const [editOrder, setEditOrder] = useState(null)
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

    // Reset pagination when filters change
    useEffect(() => {
        setAllOrders([])
        setHasMore(true)
        setPage(1)
    }, [search, paymentType])

    const fetchOrders = useCallback(async (pageNum) => {
        const res = await api.get('/suppliers-orders', {
            params: {
                search: search || undefined,
                payment_type: paymentType !== 'all' ? paymentType : undefined,
                page: pageNum,
            }
        })
        return res.data
    }, [search, paymentType])

    // React Query: Fetch first page
    const { data: ordersData, isLoading: isOrdersLoading, refetch: refetchOrders, isRefetching } = useQuery({
        queryKey: ['suppliers-orders', search, paymentType],
        queryFn: async () => fetchOrders(1),
        staleTime: 0,
        refetchOnMount: 'always',
        refetchOnWindowFocus: 'always',
    })

    const suppliersList = ordersData?.suppliers || []

    // Seed and sync allOrders on first page
    useEffect(() => {
        if (!ordersData) return
        const firstPageData = ordersData.orders?.data || ordersData?.data || []
        setAllOrders(firstPageData)
        setHasMore(!!(ordersData.orders?.next_page || ordersData.orders?.next_page_url))
    }, [ordersData])

    // Auto-reload fresh when navigating back to this page
    useEffect(() => {
        const handlePageShow = (event) => {
            if (event.persisted) {
                window.location.reload()
                return
            }
            setPage(1)
            queryClient.invalidateQueries({ queryKey: ['suppliers-orders'] })
            refetchOrders()
        }

        const handleFocus = () => {
            queryClient.invalidateQueries({ queryKey: ['suppliers-orders'] })
            refetchOrders()
        }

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

    const loadedOrders = allOrders

    // Delete Supplier Order Mutation
    const deleteMutation = useMutation({
        mutationFn: async (orderId) => {
            const res = await api.delete(`/suppliers-orders/${orderId}`)
            return res.data
        },
        onSuccess: (data, orderId) => {
            setAlert({ type: 'success', message: data.message || 'تم حذف طلب المورد بنجاح' })
            setAllOrders(prev => prev.filter(order => order.raw_id !== orderId))
            queryClient.invalidateQueries({ queryKey: ['suppliers-orders'] })
            queryClient.invalidateQueries({ queryKey: ['suppliers'] })
            queryClient.invalidateQueries({ queryKey: ['products'] })
        },
        onError: (err) => {
            setAlert({ type: 'error', message: err.response?.data?.message || 'حدث خطأ أثناء حذف طلب المورد' })
        }
    })

    const fetchOrderById = async (order) => {
        setLoadingDetails(true)
        try {
            const res = await api.get(`/suppliers-orders/${order.raw_id}`)
            return res.data.order
        } catch (err) {
            if (err.response?.status === 404) {
                setAlert({ type: 'error', message: 'هذا الطلب لم يعد موجوداً. تم تحديث القائمة تلقائياً.' })
                setAllOrders(prev => prev.filter(o => o.raw_id !== order.raw_id))
                queryClient.invalidateQueries({ queryKey: ['suppliers-orders'] })
                refetchOrders()
            } else {
                setAlert({ type: 'error', message: 'تعذر تحميل تفاصيل الطلب' })
            }
            return null
        } finally {
            setLoadingDetails(false)
        }
    }

    const openDetails = async (order) => {
        const fullOrder = await fetchOrderById(order)
        if (fullOrder) setDetailsOrder(fullOrder)
    }

    const openEdit = async (order) => {
        if (order.products) {
            setEditOrder(order)
            return
        }
        const fullOrder = await fetchOrderById(order)
        if (fullOrder) setEditOrder(fullOrder)
    }

    const printOrder = async (order) => {
        const fullOrder = order.products ? order : await fetchOrderById(order)
        if (fullOrder) {
            silentPrint((s) => buildSupplierPrintHTML(fullOrder, s), appSettings)
        }
    }

    const handleDelete = async (orderId) => {
        const ok = await showConfirm({
            title: 'حذف طلب المورد',
            message: 'هل أنت متأكد من حذف طلب المورد هذا؟\n\nسيتم خصم كميات هذا الطلب من المخزن وحذف أي مديونية مسجلة له على حساب المورد.',
            confirmLabel: 'حذف',
        })
        if (ok) {
            deleteMutation.mutate(orderId)
        }
    }

    const thStyle = { color: '#B8B5AE', borderBottom: '1px solid #EAE8E2', backgroundColor: '#FAF9F6' }

    return (
        <AppLayout title="طلبات الموردين" subtitle="متابعة وإدارة جميع طلبات وفواتير الشراء من الموردين">
            {/* Modals */}
            {detailsOrder && (
                <SupplierOrderDetailsModal
                    order={detailsOrder}
                    onClose={() => setDetailsOrder(null)}
                    onEdit={(o) => openEdit(o)}
                    onDelete={(id) => handleDelete(id)}
                />
            )}
            {editOrder && (
                <EditSupplierOrderModal
                    order={editOrder}
                    suppliers={suppliersList}
                    onClose={() => setEditOrder(null)}
                    onSaved={(msg) => {
                        setAlert({ type: 'success', message: msg })
                        setPage(1)
                        refetchOrders()
                    }}
                />
            )}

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

            {/* Toolbar: Search + Refresh + Filters + New Order CTA */}
            <div className="flex flex-col lg:flex-row gap-3 items-stretch lg:items-center justify-between mb-6" dir="rtl">
                <div className="flex items-center gap-2 w-full lg:w-auto">
                    <SearchInput
                        placeholder="البحث في طلبات الموردين (رقم، مورد، صنف)..."
                        value={search}
                        onChange={(e) => setSearch(e.target.value)}
                        className="w-full sm:w-80"
                    />
                    <button
                        type="button"
                        onClick={() => {
                            setPage(1)
                            queryClient.invalidateQueries({ queryKey: ['suppliers-orders'] })
                            refetchOrders()
                        }}
                        className="p-2.5 rounded-xl border border-[#EAE8E2] bg-white hover:bg-[#FAF9F6] text-[#5C5950] transition-colors flex items-center justify-center flex-shrink-0 cursor-pointer shadow-sm"
                        title="تحديث قائمة طلبات الموردين"
                    >
                        <RefreshCw className={`w-4 h-4 ${isRefetching || isOrdersLoading ? 'animate-spin text-[#2E5A44]' : ''}`} />
                    </button>
                </div>

                {/* Filters & Action */}
                <div className="flex flex-wrap items-center gap-2 text-xs">
                    {/* Payment Type Filter Buttons */}
                    <span className="text-[#9A978F] font-bold text-xs flex-shrink-0">نوع الدفع:</span>
                    <button
                        onClick={() => setPaymentType('all')}
                        className={`px-3.5 py-2 rounded-xl font-bold transition-all flex-shrink-0 ${
                            paymentType === 'all'
                                ? 'bg-[#2E5A44] text-white shadow-sm'
                                : 'bg-white text-[#7C7870] border border-[#EAE8E2] hover:bg-[#FAF9F6]'
                        }`}
                    >
                        كل الطلبات
                    </button>
                    <button
                        onClick={() => setPaymentType('cash')}
                        className={`px-3.5 py-2 rounded-xl font-bold transition-all flex items-center gap-1.5 flex-shrink-0 ${
                            paymentType === 'cash'
                                ? 'bg-[#2E5A44] text-white shadow-sm'
                                : 'bg-white text-[#7C7870] border border-[#EAE8E2] hover:bg-[#FAF9F6]'
                        }`}
                    >
                        <Banknote className="w-3.5 h-3.5" />
                        <span>كاش</span>
                    </button>
                    <button
                        onClick={() => setPaymentType('credit')}
                        className={`px-3.5 py-2 rounded-xl font-bold transition-all flex items-center gap-1.5 flex-shrink-0 ${
                            paymentType === 'credit'
                                ? 'bg-[#C0392B] text-white shadow-sm'
                                : 'bg-white text-[#7C7870] border border-[#EAE8E2] hover:bg-[#FAF9F6]'
                        }`}
                    >
                        <CreditCard className="w-3.5 h-3.5" />
                        <span>آجل</span>
                    </button>

                    <button
                        type="button"
                        onClick={() => router.visit('/suppliers/receive')}
                        className="px-3.5 py-2 rounded-xl font-bold text-xs text-white bg-[#2E5A44] hover:bg-[#234533] transition-all shadow-sm flex items-center gap-1.5 flex-shrink-0 cursor-pointer"
                    >
                        <ShoppingCart className="w-3.5 h-3.5" />
                        <span>تسجيل طلب وارد</span>
                    </button>
                </div>
            </div>

            {/* Table */}
            <div className="rounded-2xl overflow-hidden text-right mb-6" style={{ backgroundColor: '#FFFFFF', border: '1px solid #EAE8E2' }} dir="rtl">
                <div className="hidden sm:block overflow-x-auto">
                    <table className="w-full text-right">
                        <thead>
                            <tr style={thStyle}>
                                {['معرف الطلب', 'المورد', 'العناصر', 'الإجمالي', 'التاريخ', 'نوع الدفع', ''].map(h => (
                                    <th key={h} className="text-right text-xs font-semibold uppercase tracking-wider px-6 py-2" style={{ color: '#B8B5AE' }}>{h}</th>
                                ))}
                            </tr>
                        </thead>
                        <tbody>
                            {isOrdersLoading && loadedOrders.length === 0 ? (
                                <tr>
                                    <td colSpan="7" className="px-6 py-12 text-center text-sm font-semibold text-[#9A978F]">
                                        <div className="flex justify-center items-center gap-2">
                                            <div className="w-5 h-5 border-2 border-[#2E5A44] border-t-transparent rounded-full animate-spin"></div>
                                            <span>جاري تحميل طلبات الموردين...</span>
                                        </div>
                                    </td>
                                </tr>
                            ) : loadedOrders.length === 0 ? (
                                <tr>
                                    <td colSpan="7" className="px-6 py-12 text-center text-sm font-semibold text-[#9A978F]">لا توجد طلبات موردين مطابقة للبحث</td>
                                </tr>
                            ) : (
                                loadedOrders.map(order => (
                                    <SupplierOrderRow
                                        key={order.raw_id}
                                        order={order}
                                        onDetails={() => openDetails(order)}
                                        onEdit={() => openEdit(order)}
                                        onPrint={() => printOrder(order)}
                                        onDelete={() => handleDelete(order.raw_id)}
                                    />
                                ))
                            )}
                        </tbody>
                    </table>
                </div>

                {/* Mobile Cards */}
                <div className="sm:hidden">
                    {isOrdersLoading && loadedOrders.length === 0 ? (
                        <div className="p-8 text-center text-sm font-semibold text-[#9A978F]">
                            <div className="flex justify-center items-center gap-2">
                                <div className="w-5 h-5 border-2 border-[#2E5A44] border-t-transparent rounded-full animate-spin"></div>
                                <span>جاري تحميل طلبات الموردين...</span>
                            </div>
                        </div>
                    ) : loadedOrders.length === 0 ? (
                        <div className="p-8 text-center text-sm font-semibold text-[#9A978F]">لا توجد طلبات موردين</div>
                    ) : (
                        loadedOrders.map(order => (
                            <SupplierOrderRow
                                key={order.raw_id}
                                order={order}
                                onDetails={() => openDetails(order)}
                                onEdit={() => openEdit(order)}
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
                            <span className="text-xs font-bold text-[#5C5950]">جاري تحميل المزيد من طلبات الموردين...</span>
                        </div>
                    )}
                    {!hasMore && loadedOrders.length > 0 && (
                        <span className="text-xs font-bold text-[#9A978F]">تم تحميل جميع طلبات الموردين</span>
                    )}
                </div>

                <div className="flex items-center justify-between px-6 py-4" style={{ borderTop: '1px solid #EAE8E2' }}>
                    <p className="text-sm" style={{ color: '#9A978F' }}>
                        عرض <span className="font-semibold" style={{ color: '#1A2D23' }}>{loadedOrders.length}</span> طلب مورد
                    </p>
                </div>
            </div>
        </AppLayout>
    )
}
