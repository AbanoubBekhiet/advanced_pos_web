import { useState, useEffect } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { X, Printer, Package, RotateCcw, Tag, Pencil, Check, CalendarClock } from 'lucide-react'
import { usePage } from '@inertiajs/react'
import { printHtmlWithQz, resolvePrintTarget } from '../../../shared/services/qzTray'
import api, { isAdmin } from '../../../shared/services/api'

function getNowLocalDateTime() {
    const d = new Date()
    const pad = (n) => String(n).padStart(2, '0')
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`
}

// Helper: safely parse a number from a possibly formatted string like "3,025.00 ج.م"
function safeParseNumber(val) {
    if (typeof val === 'number') return val;
    if (!val) return 0;
    // Remove any non-numeric chars except dot and minus
    const cleaned = String(val).replace(/[^0-9.\-]/g, '');
    return parseFloat(cleaned) || 0;
}

// Fallback: hidden iframe print (used only when QZ Tray is not running on this PC)
function browserIframePrint(html) {
    const existing = document.getElementById('__silent_print_frame')
    if (existing) existing.remove()

    const iframe = document.createElement('iframe')
    iframe.id = '__silent_print_frame'
    iframe.style.cssText = 'position:fixed;top:-9999px;left:-9999px;width:0;height:0;border:none;'
    document.body.appendChild(iframe)

    const doc = iframe.contentWindow.document
    doc.open()
    doc.write(html)
    doc.close()

    iframe.contentWindow.focus()
    setTimeout(() => {
        try {
            iframe.contentWindow.print()
        } catch (e) {
            console.error('Silent print failed:', e)
        }
        setTimeout(() => iframe.remove(), 2000)
    }, 500)
}

// Silent print via QZ Tray (per-size mapped printer + automatic fallback), with browser fallback
export async function silentPrint(htmlOrBuilder, settings = {}) {
    if (typeof window === 'undefined') return false
    const getHtml = (effectiveSettings) =>
        typeof htmlOrBuilder === 'function' ? htmlOrBuilder(effectiveSettings) : htmlOrBuilder
    try {
        const target = await resolvePrintTarget(settings)
        const effectiveSettings = {
            ...settings,
            receipt_size: target.paperSize,
            default_printer: target.printerName,
        }
        await printHtmlWithQz(getHtml(effectiveSettings), {
            paperSize: target.paperSize,
            printerName: target.printerName,
        })
        return true
    } catch (e) {
        console.warn('QZ Tray print failed, falling back to browser print:', e)
        browserIframePrint(getHtml(settings))
        return false
    }
}

export default function OrderDetailsModal({ order: initialOrder, onClose, onDiscount, onEditOrder, onFullReturn }) {
    const { appSettings, auth } = usePage().props || {}
    const userIsAdmin = auth?.user?.role ? auth.user.role === 'admin' : isAdmin()
    const queryClient = useQueryClient()
    const [order, setOrder] = useState(initialOrder)
    const [isEditingDate, setIsEditingDate] = useState(false)
    const [dateInput, setDateInput] = useState(initialOrder?.created_at_input || getNowLocalDateTime())
    const [dateError, setDateError] = useState('')

    useEffect(() => {
        setOrder(initialOrder)
        setDateInput(initialOrder?.created_at_input || getNowLocalDateTime())
        setIsEditingDate(false)
        setDateError('')
    }, [initialOrder])

    const updateDateMutation = useMutation({
        mutationFn: async (newCreatedAt) => {
            const res = await api.put(`/orders/${order.raw_id}`, { created_at: newCreatedAt })
            return res.data
        },
        onSuccess: (data) => {
            if (data?.order) {
                setOrder(data.order)
                setDateInput(data.order.created_at_input || dateInput)
            }
            setIsEditingDate(false)
            setDateError('')
            queryClient.invalidateQueries({ queryKey: ['orders'] })
            queryClient.invalidateQueries({ queryKey: ['dashboard'] })
        },
        onError: (err) => {
            setDateError(err.response?.data?.message || 'حدث خطأ أثناء تحديث تاريخ الفاتورة')
        }
    })

    const handlePrint = () => {
        silentPrint((s) => buildPrintHTML(order, s), appSettings)
    }

    return (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4" style={{ backgroundColor: 'rgba(0,0,0,0.45)' }} onClick={e => e.target === e.currentTarget && onClose()}>
            <div className="bg-white rounded-2xl shadow-2xl w-full max-w-lg max-h-[90vh] flex flex-col" dir="rtl">
                {/* Header */}
                <div className="flex items-center justify-between p-5 border-b border-[#EAE8E2] flex-shrink-0">
                    <div>
                        <h3 className="text-base font-bold" style={{ color: '#1A2D23' }}>تفاصيل الطلب</h3>
                        <p className="text-xs font-semibold" style={{ color: '#2E5A44' }}>{order.id}</p>
                    </div>
                    <div className="flex items-center gap-2">
                        <button onClick={handlePrint} title="طباعة" className="p-1.5 rounded-lg hover:bg-[#EEF4F1] transition-colors">
                            <Printer className="w-4 h-4" style={{ color: '#2E5A44' }} />
                        </button>
                        <button onClick={onClose} className="p-1.5 rounded-lg hover:bg-[#F4F3EF] transition-colors">
                            <X className="w-4 h-4 text-[#9A978F]" />
                        </button>
                    </div>
                </div>

                <div className="flex-1 overflow-y-auto p-8 text-[#111] space-y-4" style={{ fontFamily: "Arial, sans-serif" }}>
                    {/* Header Section */}
                    <div className="flex justify-between items-start pb-4 mb-4 border-b-2 border-[#1A2D23] text-right gap-4">
                        <div className="flex-1">
                            <h2 className="text-2xl font-bold text-[#1A2D23] mb-4">
                                {appSettings?.receipt_name || 'فاتورة طلب'}
                            </h2>
                            <table className="w-full border-collapse border-[1.5px] border-black text-[12px] sm:text-[13px] text-right">
                                <tbody>
                                    <tr>
                                        <th className="bg-[#f5f5f5] p-2 border border-black font-bold w-[25%]">العميل</th>
                                        <td className="p-2 border border-black font-bold">
                                            {order.customer || order.customer_name || 'عميل نقدي'}
                                        </td>
                                    </tr>
                                    <tr>
                                        <th className="bg-[#f5f5f5] p-2 border border-black font-bold">التليفون</th>
                                        <td className="p-2 border border-black font-bold" dir="ltr">
                                            {order.customer_phone || order.customer_phone_number || order.phone || ''}
                                        </td>
                                    </tr>
                                    <tr>
                                        <th className="bg-[#f5f5f5] p-2 border border-black font-bold">العنوان</th>
                                        <td className="p-2 border border-black">
                                            {order.customer_address && order.customer_address !== '—' ? order.customer_address : ''}
                                        </td>
                                    </tr>
                                    <tr>
                                        <th className="bg-[#f5f5f5] p-2 border border-black font-bold">التاريخ</th>
                                        <td className="p-2 border border-black font-bold">
                                            {isEditingDate ? (
                                                <div className="no-print space-y-1.5">
                                                    <div className="flex items-center gap-1.5 flex-wrap">
                                                        <input
                                                            type="datetime-local"
                                                            value={dateInput}
                                                            onChange={(e) => setDateInput(e.target.value)}
                                                            className="px-2 py-1 rounded border border-[#2E5A44] text-xs font-semibold bg-white"
                                                            dir="ltr"
                                                        />
                                                        <button
                                                            type="button"
                                                            onClick={() => dateInput && updateDateMutation.mutate(dateInput)}
                                                            disabled={updateDateMutation.isPending || !dateInput}
                                                            className="inline-flex items-center gap-1 px-2 py-1 rounded bg-[#2E5A44] text-white text-[11px] font-bold hover:opacity-90 disabled:opacity-50 cursor-pointer"
                                                        >
                                                            <Check className="w-3 h-3" />
                                                            حفظ
                                                        </button>
                                                        <button
                                                            type="button"
                                                            onClick={() => {
                                                                setIsEditingDate(false)
                                                                setDateInput(order.created_at_input || getNowLocalDateTime())
                                                                setDateError('')
                                                            }}
                                                            className="px-2 py-1 rounded bg-[#EAE8E2] text-[#5C5950] text-[11px] font-bold hover:bg-[#D6D4CE] cursor-pointer"
                                                        >
                                                            إلغاء
                                                        </button>
                                                    </div>
                                                    {dateError && <p className="text-[11px] text-[#C0392B] font-semibold">{dateError}</p>}
                                                </div>
                                            ) : (
                                                <div className="flex items-center justify-between gap-2">
                                                    <span>{order.date}</span>
                                                    {order.raw_id && (
                                                        <button
                                                            type="button"
                                                            onClick={() => {
                                                                setDateInput(order.created_at_input || getNowLocalDateTime())
                                                                setIsEditingDate(true)
                                                            }}
                                                            className="no-print inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[#EEF4F1] text-[#2E5A44] hover:bg-[#D5E6DC] text-[10px] font-bold transition-colors cursor-pointer"
                                                            title="تعديل تاريخ ووقت الفاتورة"
                                                        >
                                                            <CalendarClock className="w-3 h-3" />
                                                            تعديل
                                                        </button>
                                                    )}
                                                </div>
                                            )}
                                        </td>
                                    </tr>
                                </tbody>
                            </table>
                        </div>
                        <div className="flex flex-col items-end text-left w-[120px] shrink-0">
                            <img
                                src={appSettings?.receipt_logo_url || '/logo.jpeg'}
                                alt="logo"
                                className="max-h-[90px] max-w-full object-contain mb-1"
                            />
                            {(appSettings?.phone1 || appSettings?.phone2) && (
                                <div className="text-[11px] text-[#333] font-bold text-left leading-relaxed whitespace-pre-line mt-1">
                                    📞 {[appSettings.phone1, appSettings.phone2].filter(Boolean).join('\n📞 ')}
                                </div>
                            )}
                        </div>
                    </div>

                    {/* Items Table */}
                    <table className="w-full text-sm border-collapse mb-4 border-[1.5px] border-black">
                        <thead>
                            <tr className="bg-[#f5f5f5]">
                                <th className="py-2 px-1 text-right font-bold text-[#333] border border-black">المنتج</th>
                                <th className="py-2 px-1 text-center font-bold text-[#333] border border-black">الكمية</th>
                                <th className="py-2 px-1 text-center font-bold text-[#333] border border-black">السعر</th>
                                <th className="py-2 px-1 text-center font-bold text-[#333] border border-black">الإجمالي</th>
                            </tr>
                        </thead>
                        <tbody>
                            {(order.products || []).map((p, idx) => (
                                <tr key={idx}>
                                    <td className="py-2 px-1 text-right text-[#111] border border-black">
                                        {idx + 1} - {p.name}
                                        {p.returned_qty > 0 && (
                                            <span className="text-amber-600 mr-2 text-xs">
                                                (مرتجع: {p.returned_qty})
                                            </span>
                                        )}
                                    </td>
                                    <td className="py-2 px-1 text-center text-[#111] border border-black">
                                        {p.quantity}{p.unit ? ' ' + p.unit : ''}
                                    </td>
                                    <td className="py-2 px-1 text-center text-[#111] border border-black">
                                        {parseFloat(p.price || 0).toFixed(2)}
                                    </td>
                                    <td className="py-2 px-1 text-center text-[#111] font-semibold border border-black">
                                        {parseFloat(p.total_price || 0).toFixed(2)}
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>

                    {/* Total Units Count */}
                    <div className="py-2 text-xs text-[#333] text-right mb-2 font-bold">
                        إجمالي الوحدات: <strong>{(order.products || []).reduce((sum, item) => sum + parseFloat(item.quantity || 0), 0)}</strong>
                    </div>

                    {/* Notes */}
                    {order.notes && (
                        <div className="py-2 border-t border-dashed border-[#ccc] text-sm text-right mb-2">
                            <span className="text-[#555] text-xs block mb-1">ملاحظات</span>
                            <p className="text-xs px-2 py-1.5 rounded-lg" style={{ backgroundColor: '#F7F5F0', color: '#5C5A53' }}>📝 {order.notes}</p>
                        </div>
                    )}

                    {/* Returns history */}
                    {(order.returns || []).length > 0 && (
                        <div className="border-t border-dashed border-[#ccc] pt-2 mb-2">
                            <p className="text-xs font-bold mb-2 flex items-center gap-1 text-[#777]">
                                <RotateCcw className="w-3 h-3" /> سجل المرتجعات
                            </p>
                            <div className="space-y-1">
                                {order.returns.map((r, i) => (
                                    <div key={i} className="p-2 rounded-lg text-xs space-y-0.5" style={{ backgroundColor: '#FEF3C7', border: '1px solid #FCD34D' }}>
                                        <div className="flex justify-between font-bold text-amber-800">
                                            <span>{r.product_name}</span>
                                            <span>{parseFloat(r.refund_amount || 0).toFixed(2)} ج.م</span>
                                        </div>
                                        <div className="flex justify-between text-amber-700 text-[10px]">
                                            <span>الكمية: {r.quantity} · {r.date}</span>
                                            {r.reason && <span>السبب: {r.reason}</span>}
                                        </div>
                                    </div>
                                ))}
                            </div>
                        </div>
                    )}

                    {/* Summary / Totals */}
                    <div className="border-t-2 border-[#111] pt-3 text-sm space-y-2">
                        <div className="flex justify-between font-bold text-base sm:text-lg">
                            <span className="text-[#333] font-bold">الإجمالي</span>
                            <span className="font-extrabold text-[#111] text-lg sm:text-xl">{safeParseNumber(order.total_price || order.total || 0).toFixed(2)} ج.م</span>
                        </div>
                        {safeParseNumber(order.discount || 0) > 0 && (
                            <div className="flex justify-between text-orange-600 font-semibold">
                                <span>الخصم</span>
                                <span>- {safeParseNumber(order.discount).toFixed(2)} ج.م</span>
                            </div>
                        )}
                        <div className="flex justify-between border-t border-[#ccc] pt-2 font-black text-xl sm:text-2xl">
                            <span className="text-[#1A2D23] font-black">صافي الطلب</span>
                            <span className="text-[#2E5A44] font-black text-xl sm:text-2xl">{safeParseNumber(order.net_total || order.total_price || order.total || 0).toFixed(2)} ج.م</span>
                        </div>

                        {/* Customer balance details */}
                        {(safeParseNumber(order.previous_balance || 0) !== 0 || safeParseNumber(order.credit_used || 0) > 0) && (
                            <>
                                <div className="flex justify-between text-sm pt-1 border-t border-dashed border-[#ccc]">
                                    <span className="text-[#555]">رصيد الحساب السابق</span>
                                    {safeParseNumber(order.previous_balance || 0) > 0 ? (
                                        <span className="font-semibold text-[#C0392B]">
                                            {safeParseNumber(order.previous_balance).toFixed(2)} ج.م (دين)
                                        </span>
                                    ) : safeParseNumber(order.previous_balance || 0) < 0 ? (
                                        <span className="font-semibold text-[#2E5A44]">
                                            {Math.abs(safeParseNumber(order.previous_balance)).toFixed(2)} - ج.م (دائن)
                                        </span>
                                    ) : (
                                        <span className="font-semibold text-[#555]">0.00 ج.م</span>
                                    )}
                                </div>
                                {safeParseNumber(order.credit_used || 0) > 0 && (
                                    <div className="flex justify-between text-sm">
                                        <span className="text-[#555]">رصيد دائن مستخدم للخصم</span>
                                        <span className="font-bold text-[#2E5A44]">
                                            {safeParseNumber(order.credit_used).toFixed(2)} - ج.م
                                        </span>
                                    </div>
                                )}
                            </>
                        )}

                        <div className="flex justify-between text-sm pt-1 border-t border-[#eee]">
                            <span className="text-[#555]">المبلغ المدفوع</span>
                            <span className="font-bold text-[#2E5A44]">{safeParseNumber(order.paid_amount || 0).toFixed(2)} ج.م</span>
                        </div>

                        {/* Final Balance */}
                        <div className="flex justify-between border-t border-dashed border-[#ccc] pt-2 font-bold text-sm">
                            <span className="text-[#555]">رصيد الحساب بعد الطلب</span>
                            {(() => {
                                const netVal = safeParseNumber(order.net_total || order.total_price || order.total || 0);
                                const finalBalance = safeParseNumber(order.previous_balance || 0) + netVal - safeParseNumber(order.paid_amount || 0);
                                if (finalBalance > 0) {
                                    return (
                                        <span className="font-bold text-[#C0392B]">
                                            {finalBalance.toFixed(2)} ج.م (دين متبقي)
                                        </span>
                                    );
                                } else if (finalBalance < 0) {
                                    return (
                                        <span className="font-bold text-[#2E5A44]">
                                            {Math.abs(finalBalance).toFixed(2)} - ج.م (رصيد دائن للعميل)
                                        </span>
                                    );
                                }
                                return <span className="font-bold text-[#555]">0.00 ج.م</span>;
                            })()}
                        </div>

                        {userIsAdmin && order.profit !== undefined && order.profit !== null && (
                            <div className="border-t border-dashed border-[#ccc] pt-2 flex justify-between text-xs text-[#2E5A44] font-bold">
                                <span>أرباح الطلب (الفوائد)</span>
                                <span>{parseFloat(order.profit || 0).toFixed(2)} ج.م</span>
                            </div>
                        )}
                    </div>
                </div>

                {/* Footer actions */}
                <div className="flex gap-2 p-4 border-t border-[#EAE8E2] flex-shrink-0 flex-wrap">
                    <button onClick={() => { onClose(); onDiscount(order) }}
                        className="flex-1 min-w-[70px] py-2 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 border border-[#EAE8E2] hover:bg-[#F4F3EF] transition-colors"
                        style={{ color: '#5C5950' }}>
                        <Tag className="w-3.5 h-3.5" /> خصم
                    </button>
                    <button onClick={() => { onClose(); onEditOrder?.(order) }}
                        className="flex-1 min-w-[90px] py-2 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 border transition-all hover:opacity-90"
                        style={{ backgroundColor: '#EEF4F1', borderColor: '#ADCBBB', color: '#2E5A44' }}>
                        <Pencil className="w-3.5 h-3.5" /> تعديل الطلب
                    </button>
                    <button onClick={() => { onClose(); onFullReturn?.(order) }}
                        className="flex-1 min-w-[100px] py-2 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 border border-[#F5C2C0] transition-all hover:bg-[#FDEEEC]"
                        style={{ backgroundColor: '#FFF8F7', color: '#C0392B' }}
                        title="إرجاع الطلب بالكامل كأن لم يكن">
                        <RotateCcw className="w-3.5 h-3.5" /> إرجاع بالكامل
                    </button>
                    <button onClick={handlePrint}
                        className="flex-1 min-w-[70px] py-2 rounded-xl text-xs font-bold text-white flex items-center justify-center gap-1.5 transition-all hover:opacity-90"
                        style={{ backgroundColor: '#2E5A44' }}>
                        <Printer className="w-3.5 h-3.5" /> طباعة
                    </button>
                </div>
            </div>
        </div>
    )
}


export function buildPrintHTML(order, appSettings = {}) {
    const {
        receipt_name     = '',
        receipt_logo_url = null,
        receipt_size     = 'A4',
        phone1           = '',
        phone2           = '',
    } = appSettings || {};

    const id = order.id || order.order_number || '';
    const date = order.date || '';
    const customer = order.customer || order.customer_name || 'عميل نقدي';
    const address = order.customer_address || '';
    const customerPhone = order.customer_phone || order.customer_phone_number || order.phone || '';
    const products = order.products || order.items || [];
    const total = safeParseNumber(order.total || order.total_price || 0);
    const discount = safeParseNumber(order.discount || 0);
    const net_total = safeParseNumber(order.net_total ?? Math.max(0, total - discount));
    const notes = String(order.notes ?? '').trim();
    const safeNotes = notes
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');
    const paymentType = order.payment_type || '';
    const isDraft = Boolean(order.is_draft) || paymentType === 'مسودة' || id === 'مسودة';
    const paidAmount = isDraft ? 0 : safeParseNumber(order.paid_amount || 0);
    const previousBalance = isDraft ? 0 : parseFloat(order.previous_balance || 0);
    const creditUsed = isDraft ? 0 : parseFloat(order.credit_used || 0);
    const finalBalance = previousBalance + net_total - paidAmount;

    const logoHtml = `<img src="${receipt_logo_url || '/logo.jpeg'}" alt="logo" />`;

    const rows = products.map((p, idx) => {
        const qty = parseFloat(p.quantity || 0);
        const price = parseFloat(p.price || 0);
        const totalPrice = parseFloat(p.total_price || (qty * price));
        const unitLabel = p.unit ? ` ${p.unit}` : '';
        return `
        <tr>
            <td style="text-align:right">${idx + 1} - ${p.name}</td>
            <td>${qty}${unitLabel}</td>
            <td>${price.toFixed(2)}</td>
            <td>${totalPrice.toFixed(2)}</td>
        </tr>`;
    }).join('');

    const totalUnits = products.reduce((sum, p) => sum + parseFloat(p.quantity || 0), 0);
    const normalizedSize = ['A4', 'A5', '80mm'].includes(receipt_size) ? receipt_size : 'A4';
    const isThermal = normalizedSize === '80mm';
    const isA5 = normalizedSize === 'A5';
    const pageCss = isThermal
        ? '@page { size: 80mm auto; margin: 2mm; }'
        : isA5
            ? '@page { size: A5; margin: 10mm; }'
            : '@page { size: A4; margin: 12mm; }';

    let balanceHtml = '';
    if (!isDraft && (previousBalance !== 0 || creditUsed > 0)) {
        let prevBalanceText = '';
        if (previousBalance > 0) {
            prevBalanceText = `<span style="font-weight:bold;color:#C0392B">${previousBalance.toFixed(2)} ج.م (دين على العميل)</span>`;
        } else if (previousBalance < 0) {
            prevBalanceText = `<span style="font-weight:bold;color:#2E5A44">${Math.abs(previousBalance).toFixed(2)} - ج.م (رصيد دائن)</span>`;
        } else {
            prevBalanceText = `<span>0.00 ج.م</span>`;
        }

        balanceHtml += `
        <div style="margin-top:6px;font-size:13px;display:flex;justify-content:space-between">
            <span>رصيد الحساب السابق</span>
            ${prevBalanceText}
        </div>`;

        if (creditUsed > 0) {
            balanceHtml += `
            <div style="margin-top:4px;font-size:13px;display:flex;justify-content:space-between">
                <span>رصيد دائن مستخدم للخصم</span>
                <span style="font-weight:bold;color:#2E5A44">${creditUsed.toFixed(2)} - ج.م</span>
            </div>`;
        }
    }

    let finalBalanceText = '';
    if (finalBalance > 0) {
        finalBalanceText = `<span style="color:#C0392B">${finalBalance.toFixed(2)} ج.م (دين متبقي)</span>`;
    } else if (finalBalance < 0) {
        finalBalanceText = `<span style="color:#2E5A44">${Math.abs(finalBalance).toFixed(2)} - ج.م (رصيد دائن للعميل)</span>`;
    } else {
        finalBalanceText = `<span>0.00 ج.م</span>`;
    }

    const finalBalanceHtml = isDraft ? '' : `
    <div style="margin-top:8px;padding-top:6px;border-top:1px dashed #ccc;font-size:14px;font-weight:bold;display:flex;justify-content:space-between">
        <span>رصيد الحساب بعد الطلب</span>
        ${finalBalanceText}
    </div>`;

    const draftBadgeThermal = isDraft
        ? `<div style="margin:4px 0 6px;padding:3px 6px;border:1.5px solid #000;background:#f2f2f2;text-align:center;font-size:11px;font-weight:900;">فاتورة مسودة — غير مسجلة</div>`
        : '';

    const draftBadgePage = isDraft
        ? `<div style="margin-bottom:8px;padding:5px 10px;border:1.5px solid #222;background:#f5f5f5;border-radius:4px;text-align:center;font-size:14px;font-weight:900;color:#111;">فاتورة مسودة — غير مسجلة</div>`
        : '';

    if (isThermal) {
        return `<!DOCTYPE html><html dir="rtl"><head><meta charset="UTF-8"><title>فاتورة طباعة</title><base href="${window.location.origin}/" />
        <style>
            ${pageCss}
            * { margin:0; padding:0; box-sizing:border-box; }
            html, body { width: 76mm; max-width: 76mm; margin: 0 auto; font-family: Arial, 'Noto Sans Arabic', sans-serif; font-size: 11px; color: #000; padding: 1.5mm; }
            .thermal-header { text-align: center; border-bottom: 1.5px dashed #000; padding-bottom: 6px; margin-bottom: 6px; }
            .thermal-header img { max-height: 52px; max-width: 140px; object-fit: contain; margin: 0 auto 4px; display: block; }
            .thermal-header h1 { font-size: 16px; font-weight: bold; margin-bottom: 3px; }
            .thermal-phones { font-size: 10.5px; font-weight: bold; line-height: 1.35; }
            .customer-box { width: 100%; border-collapse: collapse; margin-bottom: 6px; font-size: 10.5px; border: 1px solid #000; }
            .customer-box th { background: #f2f2f2; padding: 2.5px 4px; border: 1px solid #000; text-align: right; width: 26%; }
            .customer-box td { padding: 2.5px 4px; border: 1px solid #000; font-weight: bold; text-align: right; }
            .items-table { width: 100%; border-collapse: collapse; margin-bottom: 6px; border: 1px solid #000; font-size: 10.5px; }
            .items-table th { background: #f2f2f2; padding: 3px 2px; border: 1px solid #000; text-align: center; font-weight: bold; }
            .items-table th:first-child, .items-table td:first-child { text-align: right; }
            .items-table td { padding: 3px 2px; border: 1px solid #000; text-align: center; }
            .unit-count { font-size: 10.5px; font-weight: bold; margin-bottom: 5px; }
            .totals { border-top: 1.5px solid #000; padding-top: 5px; font-size: 11px; }
            .totals div { display: flex; justify-content: space-between; margin-bottom: 3px; }
            .totals .net { font-size: 14px; font-weight: 900; border-top: 1px solid #000; padding-top: 4px; margin-top: 3px; }
            .footer-note { text-align: center; font-size: 10px; border-top: 1px dashed #000; margin-top: 8px; padding-top: 5px; }
        </style>
        </head><body>
        <div class="thermal-header">
            ${logoHtml}
            <h1>${receipt_name || 'فاتورة طلب'}</h1>
            ${phone1 || phone2 ? `<div class="thermal-phones">📞 ${[phone1, phone2].filter(Boolean).join(' | ')}</div>` : ''}
        </div>
        ${draftBadgeThermal}
        <table class="customer-box">
            ${isDraft ? `<tr><th>رقم الفاتورة</th><td>مسودة (غير مسجلة)</td></tr>` : ''}
            <tr><th>العميل</th><td>${customer}</td></tr>
            ${customerPhone ? `<tr><th>التليفون</th><td dir="ltr">${customerPhone}</td></tr>` : ''}
            ${address && address !== '—' ? `<tr><th>العنوان</th><td>${address}</td></tr>` : ''}
            <tr><th>التاريخ</th><td>${date}</td></tr>
        </table>
        <table class="items-table">
            <thead>
                <tr>
                    <th>المنتج</th>
                    <th>الكمية</th>
                    <th>السعر</th>
                    <th>الإجمالي</th>
                </tr>
            </thead>
            <tbody>${rows}</tbody>
        </table>
        <div class="unit-count">إجمالي الوحدات: <strong>${totalUnits}</strong></div>
        <div class="totals">
            ${isDraft && discount <= 0 ? '' : `<div style="font-weight:bold;"><span>الإجمالي</span><span>${total.toFixed(2)} ج.م</span></div>`}
            ${discount > 0 ? `<div><span>الخصم</span><span>- ${discount.toFixed(2)} ج.م</span></div>` : ''}
            <div class="net"><span>${isDraft ? 'الإجمالي' : 'صافي الطلب'}</span><span>${net_total.toFixed(2)} ج.م</span></div>
            ${balanceHtml}
            ${isDraft ? '' : `<div style="margin-top:4px;"><span>المبلغ المدفوع</span><span style="font-weight:bold;">${paidAmount.toFixed(2)} ج.م</span></div>`}
            ${finalBalanceHtml}
        </div>
        <div class="footer-note">شكراً لتعاملكم معنا</div>
        ${safeNotes ? `<div style="margin-top:6px;padding:4px 6px;border:1px solid #000;border-radius:3px;font-size:10.5px;text-align:right;white-space:pre-wrap;word-break:break-word;"><strong>ملاحظة:</strong> ${safeNotes}</div>` : ''}
        </body></html>`;
    }

    return `<!DOCTYPE html><html dir="rtl"><head><meta charset="UTF-8"><title>فاتورة طباعة</title><base href="${window.location.origin}/" />
    <style>
        ${pageCss}
        * { margin:0; padding:0; box-sizing:border-box }
        body { font-family: Arial, 'Noto Sans Arabic', sans-serif; font-size:${isA5 ? '12px' : '13px'}; color:#111; padding: ${isA5 ? '6px' : '10px'}; }
        .print-header {
            display: flex;
            justify-content: space-between;
            align-items: flex-start;
            margin-bottom: 10px;
            padding-bottom: 8px;
            border-bottom: 2px solid #222;
        }
        .print-header img {
            height: 90px;
            width: auto;
            max-width: 200px;
            object-fit: contain;
            margin-bottom: 4px;
        }
        .header-right {
            text-align: right;
        }
        .header-right h1 {
            font-size: 17px;
            font-weight: bold;
            color: #1A2D23;
            margin-bottom: 3px;
        }
        .header-right .sub-type {
            display: none;
        }
        .meta-info {
            font-size: 11px;
            line-height: 1.4;
        }
        .header-left {
            text-align: left;
            display: flex;
            flex-direction: column;
            align-items: flex-end;
        }
        .header-left .phones {
            font-size: 11px;
            color: #333;
            font-weight: bold;
            line-height: 1.4;
            text-align: left;
        }
        table { width:100%; border-collapse:collapse; margin-top: 6px; margin-bottom:10px; border: 1.5px solid #000; }
        th { background:#f5f5f5; padding:6px 4px; text-align:center; font-size:12px; font-weight:bold; border: 1px solid #000; }
        th:first-child { text-align:right }
        td { padding:6px 4px; text-align:center; font-size:12px; border: 1px solid #000; }
        td:first-child { text-align:right }
        .unit-count { font-size:11px; color:#333; padding:5px 0; text-align:right; margin-bottom:6px; }
        .totals { border-top:1.5px solid #111; padding-top:6px }
        .totals div { display:flex; justify-content:space-between; margin-bottom:4px; font-size:12px }
        .totals .net { font-weight:bold; font-size:14px; margin-top:4px; border-top:1px solid #ccc; padding-top:5px }
        .footer { display:none; }
    </style>
    </head><body>
    ${draftBadgePage}
    <div class="print-header" style="display:flex; justify-content:space-between; align-items:flex-start; margin-bottom:10px; padding-bottom:8px; border-bottom:2px solid #222;">
        <div class="header-right" style="flex:1; text-align:right;">
            <h1 style="font-size:24px; margin-top:0px; margin-bottom:10px;">${receipt_name || 'فاتورة طلب'}</h1>
            <table style="width:100%; border-collapse:collapse; border: 1.5px solid #000; font-size:12px;">
                ${isDraft ? `<tr>
                    <th style="background:#f5f5f5; padding:4px; border:1px solid #000; text-align:right; font-weight:bold; width:25%;">رقم الفاتورة</th>
                    <td style="padding:4px; border:1px solid #000; font-weight:bold; text-align:right;">مسودة (غير مسجلة)</td>
                </tr>` : ''}
                <tr>
                    <th style="background:#f5f5f5; padding:4px; border:1px solid #000; text-align:right; font-weight:bold; width:25%;">العميل</th>
                    <td style="padding:4px; border:1px solid #000; font-weight:bold; text-align:right;">${customer}</td>
                </tr>
                <tr>
                    <th style="background:#f5f5f5; padding:4px; border:1px solid #000; text-align:right; font-weight:bold;">التليفون</th>
                    <td style="padding:4px; border:1px solid #000; font-weight:bold; text-align:right;" dir="ltr">${customerPhone || ''}</td>
                </tr>
                <tr>
                    <th style="background:#f5f5f5; padding:4px; border:1px solid #000; text-align:right; font-weight:bold;">العنوان</th>
                    <td style="padding:4px; border:1px solid #000; text-align:right;">${address && address !== '—' ? address : ''}</td>
                </tr>
                <tr>
                    <th style="background:#f5f5f5; padding:4px; border:1px solid #000; text-align:right; font-weight:bold;">التاريخ</th>
                    <td style="padding:4px; border:1px solid #000; font-weight:bold; text-align:right;">${date}</td>
                </tr>
            </table>
        </div>
        <div class="header-left" style="margin-right:15px; text-align:left; display:flex; flex-direction:column; align-items:flex-end;">
            ${logoHtml}
            ${phone1 || phone2 ? `<div class="phones" style="font-size:11px; margin-top:4px;">📞 ${[phone1, phone2].filter(Boolean).join('<br>')}</div>` : ''}
        </div>
    </div>
    <table>
        <thead>
            <tr>
                <th style="text-align:right">المنتج</th>
                <th>الكمية</th>
                <th>السعر</th>
                <th>الإجمالي</th>
            </tr>
        </thead>
        <tbody>${rows}</tbody>
    </table>
    <div class="unit-count">إجمالي الوحدات: <strong>${totalUnits}</strong></div>
    <div class="totals">
        ${isDraft && discount <= 0 ? '' : `<div style="font-size:16px; font-weight:bold; display:flex; justify-content:space-between; margin-bottom:4px;"><span>الإجمالي</span><span style="font-size:17px; font-weight:bold;">${total.toFixed(2)} ج.م</span></div>`}
        ${discount > 0 ? `<div><span>الخصم</span><span>- ${discount.toFixed(2)} ج.م</span></div>` : ''}
        <div class="net" style="font-size:19px; font-weight:800;"><span>${isDraft ? 'الإجمالي' : 'صافي قيمة الطلب'}</span><span style="font-size:20px; font-weight:black;">${net_total.toFixed(2)} ج.م</span></div>
        ${balanceHtml}
        ${isDraft ? '' : `<div style="margin-top:6px;font-size:13px;display:flex;justify-content:space-between"><span>المبلغ المدفوع</span><span style="font-weight:bold;color:#2E5A44">${paidAmount.toFixed(2)} ج.م</span></div>`}
        ${finalBalanceHtml}
    </div>
    <div class="footer">شكراً لتعاملكم معنا</div>
    ${safeNotes ? `<div style="margin-top:14px;padding:8px 12px;border:1px solid #333;border-radius:6px;background:#faf9f6;font-size:12px;line-height:1.6;text-align:right;white-space:pre-wrap;word-break:break-word;"><strong>ملاحظة:</strong> ${safeNotes}</div>` : ''}
    </body></html>`;
}
