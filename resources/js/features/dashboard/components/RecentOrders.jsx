import { useState } from 'react'
import { Link, router, usePage } from '@inertiajs/react'
import OrderDetailsModal, { buildPrintHTML, silentPrint } from '../../orders/components/OrderDetailsModal'
import DiscountModal from '../../orders/components/DiscountModal'
import OrderRow from '../../orders/components/OrderRow'
import { showConfirm } from '../../../shared/components'
import api from '../../../shared/services/api'

export default function RecentOrders({ recentOrders = [] }) {
    const { appSettings } = usePage().props
    const [detailsOrder, setDetailsOrder] = useState(null)
    const [discountOrder, setDiscountOrder] = useState(null)
    const [loadingDetails, setLoadingDetails] = useState(false)

    const fetchFull = async (order, callback) => {
        setLoadingDetails(true)
        try {
            const res = await fetch(`/orders/${order.raw_id}`, { headers: { Accept: 'application/json' } })
            const json = await res.json()
            callback(json.order)
        } catch { /* silent */ } finally {
            setLoadingDetails(false)
        }
    }

    const handlePrint = (order) => {
        fetchFull(order, (fullOrder) => {
            silentPrint((s) => buildPrintHTML(fullOrder, s), appSettings || {})
        })
    }

    const handleEditOrder = async (order) => {
        const orderId = order.raw_id || order.id
        const orderLabel = order.id || `#ORD-${orderId}`

        const ok = await showConfirm({
            title: 'فتح الطلب للتعديل',
            message: `هل أنت متأكد من فتح الطلب (${orderLabel}) في شاشة المبيعات (POS) للتعديل؟\n\nسيتم إرجاع منتجات الطلب إلى الكاشير وإعادة ضبط الرصيد والمخزون لتتمكن من تعديل الطلب أو إعادة إنشائه من جديد.`,
            confirmLabel: 'فتح للتعديل',
            danger: false,
        })
        if (!ok) {
            return
        }

        try {
            const res = await api.post(`/orders/${orderId}/edit-in-pos`)
            if (res.data?.success) {
                window.location.href = res.data.redirect_url || '/pos'
            } else {
                alert(res.data?.message || 'تعذر فتح الطلب للتعديل')
            }
        } catch (err) {
            alert(err.response?.data?.message || 'حدث خطأ أثناء فتح الطلب للتعديل')
        }
    }

    const handleDelete = async (orderId) => {
        const ok = await showConfirm({
            title: 'حذف الطلب',
            message: 'هل أنت متأكد من حذف هذا الطلب؟ لا يمكن التراجع عن هذا الإجراء.',
            confirmLabel: 'حذف',
        })
        if (ok) {
            router.delete(`/orders/${orderId}`, { preserveScroll: true })
        }
    }

    return (
        <>
            {detailsOrder && (
                <OrderDetailsModal
                    order={detailsOrder}
                    onClose={() => setDetailsOrder(null)}
                    onDiscount={(o) => { setDetailsOrder(null); setDiscountOrder(o) }}
                    onEditOrder={(o) => { setDetailsOrder(null); handleEditOrder(o) }}
                />
            )}
            {discountOrder && <DiscountModal order={discountOrder} onClose={() => setDiscountOrder(null)} />}

            <div className="rounded-2xl overflow-hidden" style={{ backgroundColor: '#FFFFFF', border: '1px solid #EAE8E2' }}>
                {/* Header */}
                <div className="flex items-center justify-between p-5 sm:p-6" style={{ borderBottom: '1px solid #EAE8E2' }}>
                    <div className="text-right">
                        <h3 className="text-base font-bold" style={{ color: '#1A2D23' }}>أحدث الطلبات</h3>
                        <p className="text-sm mt-0.5" style={{ color: '#9A978F' }}>آخر {recentOrders.length} معاملة</p>
                    </div>
                    <Link href="/orders" className="text-sm font-semibold transition-colors" style={{ color: '#2E5A44' }}
                        onMouseEnter={e => e.target.style.color = '#1A2D23'}
                        onMouseLeave={e => e.target.style.color = '#2E5A44'}>
                        عرض الكل
                    </Link>
                </div>

                {/* Loading overlay */}
                {loadingDetails && (
                    <div className="fixed inset-0 z-50 flex items-center justify-center" style={{ backgroundColor: 'rgba(0,0,0,0.2)' }}>
                        <div className="w-8 h-8 border-2 border-[#2E5A44] border-t-transparent rounded-full animate-spin" />
                    </div>
                )}

                {/* Desktop Table */}
                <div className="hidden sm:block overflow-x-auto">
                    <table className="w-full text-right" dir="rtl">
                        <thead>
                            <tr style={{ borderBottom: '1px solid #F4F3EF' }}>
                                {['معرف الطلب', 'العميل', 'العناصر', 'الإجمالي', 'التاريخ', 'نوع الدفع', ''].map(h => (
                                    <th key={h} className="text-right text-xs font-semibold uppercase tracking-wider px-6 py-3" style={{ color: '#B8B5AE' }}>{h}</th>
                                ))}
                            </tr>
                        </thead>
                        <tbody>
                            {recentOrders.length === 0 ? (
                                <tr><td colSpan="7" className="px-6 py-10 text-center text-sm font-semibold" style={{ color: '#9A978F' }}>لا توجد طلبات حتى الآن</td></tr>
                            ) : recentOrders.map((order) => (
                                <OrderRow
                                    key={order.raw_id}
                                    order={order}
                                    onDetails={() => fetchFull(order, setDetailsOrder)}
                                    onDiscount={() => setDiscountOrder(order)}
                                    onEditOrder={() => handleEditOrder(order)}
                                    onPrint={() => handlePrint(order)}
                                    onDelete={() => handleDelete(order.raw_id)}
                                />
                            ))}
                        </tbody>
                    </table>
                </div>

                {/* Mobile */}
                <div className="sm:hidden">
                    {recentOrders.map((order) => (
                        <OrderRow
                            key={order.raw_id}
                            order={order}
                            onDetails={() => fetchFull(order, setDetailsOrder)}
                            onDiscount={() => setDiscountOrder(order)}
                            onEditOrder={() => handleEditOrder(order)}
                            onPrint={() => handlePrint(order)}
                            onDelete={() => handleDelete(order.raw_id)}
                        />
                    ))}
                    {recentOrders.length === 0 && (
                        <div className="p-8 text-center text-sm font-semibold" style={{ color: '#9A978F' }}>لا توجد طلبات</div>
                    )}
                </div>
            </div>
        </>
    )
}
