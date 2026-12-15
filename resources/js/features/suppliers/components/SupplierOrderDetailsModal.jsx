import { X, Printer, Pencil, Trash2, Truck } from 'lucide-react'
import { usePage, router } from '@inertiajs/react'
import { silentPrint } from '../../orders/components/OrderDetailsModal'

function safeParseNumber(val) {
    if (typeof val === 'number') return val
    if (!val) return 0
    const cleaned = String(val).replace(/[^0-9.\-]/g, '')
    return parseFloat(cleaned) || 0
}

export default function SupplierOrderDetailsModal({ order, onClose, onEdit, onDelete }) {
    const { appSettings } = usePage().props || {}

    const handlePrint = () => {
        const printContent = buildSupplierPrintHTML(order, appSettings)
        silentPrint(printContent, appSettings)
    }

    const totalUnits = (order.products || []).reduce((sum, item) => sum + parseFloat(item.quantity || 0), 0)
    const totalAmount = safeParseNumber(order.total_amount ?? order.total ?? 0)
    const isCredit = order.payment_type_raw === 'credit' || order.payment_type === 'آجل'

    return (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4" style={{ backgroundColor: 'rgba(0,0,0,0.45)' }} onClick={e => e.target === e.currentTarget && onClose()}>
            <div className="bg-white rounded-2xl shadow-2xl w-full max-w-lg max-h-[90vh] flex flex-col" dir="rtl">
                {/* Header */}
                <div className="flex items-center justify-between p-5 border-b border-[#EAE8E2] flex-shrink-0">
                    <div>
                        <h3 className="text-base font-bold" style={{ color: '#1A2D23' }}>تفاصيل طلب المورد</h3>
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

                <div className="flex-1 overflow-y-auto p-8 text-[#111] space-y-4" style={{ fontFamily: 'Arial, sans-serif' }}>
                    {/* Header Section */}
                    <div className="flex justify-between items-start pb-4 mb-4 border-b-2 border-[#1A2D23] text-right gap-4">
                        <div className="flex-1">
                            <h2 className="text-2xl font-bold text-[#1A2D23] mb-4">
                                {appSettings?.receipt_name || 'فاتورة استلام مورد'}
                            </h2>
                            <table className="w-full border-collapse border-[1.5px] border-black text-[12px] sm:text-[13px] text-right">
                                <tbody>
                                    <tr>
                                        <th className="bg-[#f5f5f5] p-2 border border-black font-bold w-[25%]">المورد</th>
                                        <td className="p-2 border border-black font-bold">
                                            {order.supplier || 'مورد غير معروف'}
                                        </td>
                                    </tr>
                                    <tr>
                                        <th className="bg-[#f5f5f5] p-2 border border-black font-bold">التليفون</th>
                                        <td className="p-2 border border-black font-bold" dir="ltr">
                                            {order.supplier_phone && order.supplier_phone !== '—' ? order.supplier_phone : ''}
                                        </td>
                                    </tr>
                                    <tr>
                                        <th className="bg-[#f5f5f5] p-2 border border-black font-bold">العنوان</th>
                                        <td className="p-2 border border-black">
                                            {order.supplier_address && order.supplier_address !== '—' ? order.supplier_address : ''}
                                        </td>
                                    </tr>
                                    <tr>
                                        <th className="bg-[#f5f5f5] p-2 border border-black font-bold">التاريخ</th>
                                        <td className="p-2 border border-black font-bold">{order.date}</td>
                                    </tr>
                                </tbody>
                            </table>
                        </div>
                        <div className="flex flex-col items-end text-left w-[120px] shrink-0">
                            {appSettings?.receipt_logo_url ? (
                                <img
                                    src={appSettings.receipt_logo_url}
                                    alt="logo"
                                    className="max-h-[90px] max-w-full object-contain mb-1"
                                />
                            ) : (
                                <div className="w-14 h-14 rounded-full flex items-center justify-center text-white font-black text-xl mb-1 shadow"
                                    style={{ background: 'linear-gradient(135deg, #559476, #2E5A44)' }}>
                                    {(appSettings?.receipt_name || 'م').charAt(0).toUpperCase()}
                                </div>
                            )}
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
                                <th className="py-2 px-1 text-center font-bold text-[#333] border border-black">سعر الشراء</th>
                                <th className="py-2 px-1 text-center font-bold text-[#333] border border-black">الإجمالي</th>
                            </tr>
                        </thead>
                        <tbody>
                            {(order.products || []).map((p, idx) => (
                                <tr key={idx}>
                                    <td className="py-2 px-1 text-right text-[#111] border border-black">
                                        {idx + 1} - {p.name}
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
                        إجمالي الوحدات: <strong>{totalUnits}</strong>
                    </div>

                    {/* Notes */}
                    {order.notes && (
                        <div className="py-2 border-t border-dashed border-[#ccc] text-sm text-right mb-2">
                            <span className="text-[#555] text-xs block mb-1">ملاحظات</span>
                            <p className="text-xs px-2 py-1.5 rounded-lg" style={{ backgroundColor: '#F7F5F0', color: '#5C5A53' }}>📝 {order.notes}</p>
                        </div>
                    )}

                    {/* Summary / Totals */}
                    <div className="border-t-2 border-[#111] pt-3 text-sm space-y-2">
                        <div className="flex justify-between font-black text-xl sm:text-2xl">
                            <span className="text-[#1A2D23] font-black">إجمالي الفاتورة</span>
                            <span className="text-[#2E5A44] font-black text-xl sm:text-2xl">{totalAmount.toFixed(2)} ج.م</span>
                        </div>
                        <div className="flex justify-between text-sm pt-2 border-t border-[#eee]">
                            <span className="text-[#555]">نوع الدفع</span>
                            <span className={`font-bold ${isCredit ? 'text-[#C0392B]' : 'text-[#2E5A44]'}`}>
                                {isCredit ? 'آجل (مضاف لحساب المورد)' : 'كاش (مدفوع نقداً)'}
                            </span>
                        </div>
                    </div>
                </div>

                {/* Footer actions */}
                <div className="flex gap-2 p-4 border-t border-[#EAE8E2] flex-shrink-0 flex-wrap">
                    <button
                        onClick={() => { onClose(); onEdit?.(order) }}
                        className="flex-1 min-w-[90px] py-2 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 border transition-all hover:opacity-90"
                        style={{ backgroundColor: '#EEF4F1', borderColor: '#ADCBBB', color: '#2E5A44' }}>
                        <Pencil className="w-3.5 h-3.5" /> تعديل الطلب
                    </button>
                    {order.supplier_id && (
                        <button
                            onClick={() => { onClose(); router.visit(`/suppliers/${order.supplier_id}/orders`) }}
                            className="flex-1 min-w-[90px] py-2 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 border border-[#EAE8E2] hover:bg-[#F4F3EF] transition-colors"
                            style={{ color: '#5C5950' }}>
                            <Truck className="w-3.5 h-3.5" /> صفحة المورد
                        </button>
                    )}
                    {onDelete && (
                        <button
                            onClick={() => { onClose(); onDelete(order.raw_id) }}
                            className="flex-1 min-w-[90px] py-2 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 border border-[#F5C2C0] transition-all hover:bg-[#FDEEEC]"
                            style={{ backgroundColor: '#FFF8F7', color: '#C0392B' }}>
                            <Trash2 className="w-3.5 h-3.5" /> حذف الطلب
                        </button>
                    )}
                    <button
                        onClick={handlePrint}
                        className="flex-1 min-w-[70px] py-2 rounded-xl text-xs font-bold text-white flex items-center justify-center gap-1.5 transition-all hover:opacity-90"
                        style={{ backgroundColor: '#2E5A44' }}>
                        <Printer className="w-3.5 h-3.5" /> طباعة
                    </button>
                </div>
            </div>
        </div>
    )
}

export function buildSupplierPrintHTML(order, appSettings = {}) {
    const {
        receipt_name     = '',
        receipt_logo_url = null,
        receipt_size     = 'A4',
        phone1           = '',
        phone2           = '',
    } = appSettings || {}

    const id = order.id || ''
    const date = order.date || ''
    const supplier = order.supplier || 'مورد غير معروف'
    const supplierPhone = order.supplier_phone && order.supplier_phone !== '—' ? order.supplier_phone : ''
    const supplierAddress = order.supplier_address && order.supplier_address !== '—' ? order.supplier_address : ''
    const products = order.products || []
    const total = safeParseNumber(order.total_amount ?? order.total ?? 0)
    const isCredit = order.payment_type_raw === 'credit' || order.payment_type === 'آجل'
    const paymentText = isCredit ? 'آجل (على حساب المورد)' : 'كاش (مدفوع نقداً)'

    const logoHtml = receipt_logo_url
        ? `<img src="${receipt_logo_url}" alt="logo" />`
        : ''

    const rows = products.map((p, idx) => {
        const qty = parseFloat(p.quantity || 0)
        const price = parseFloat(p.price || 0)
        const totalPrice = parseFloat(p.total_price || (qty * price))
        const unitLabel = p.unit ? ` ${p.unit}` : ''
        return `
        <tr>
            <td style="text-align:right">${idx + 1} - ${p.name}</td>
            <td>${qty}${unitLabel}</td>
            <td>${price.toFixed(2)}</td>
            <td>${totalPrice.toFixed(2)}</td>
        </tr>`
    }).join('')

    const totalUnits = products.reduce((sum, p) => sum + parseFloat(p.quantity || 0), 0)
    const normalizedSize = ['A4', 'A5', '80mm'].includes(receipt_size) ? receipt_size : 'A4'
    const pageCss = normalizedSize === '80mm'
        ? '@page { size: 80mm auto; margin: 2mm; }'
        : normalizedSize === 'A5'
            ? '@page { size: A5; margin: 10mm; }'
            : '@page { size: A4; margin: 12mm; }'
    const bodyWidthCss = normalizedSize === '80mm' ? 'width: 76mm; max-width: 76mm; margin: 0 auto;' : ''

    return `<!DOCTYPE html><html dir="rtl"><head><meta charset="UTF-8"><title>فاتورة مورد ${id}</title><base href="${window.location.origin}/" />
    <style>
        ${pageCss}
        * { margin:0; padding:0; box-sizing:border-box }
        body { ${bodyWidthCss} font-family: Arial, 'Noto Sans Arabic', sans-serif; font-size:${normalizedSize === '80mm' ? '11px' : '13px'}; color:#111; padding: ${normalizedSize === '80mm' ? '2mm' : '10px'}; }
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
        table { width:100%; border-collapse:collapse; margin-top: 6px; margin-bottom:10px; border: 1.5px solid #000; }
        th { background:#f5f5f5; padding:6px 4px; text-align:center; font-size:12px; font-weight:bold; border: 1px solid #000; }
        th:first-child { text-align:right }
        td { padding:6px 4px; text-align:center; font-size:12px; border: 1px solid #000; }
        td:first-child { text-align:right }
        .unit-count { font-size:11px; color:#333; padding:5px 0; text-align:right; margin-bottom:6px; }
        .totals { border-top:1.5px solid #111; padding-top:6px }
        .totals div { display:flex; justify-content:space-between; margin-bottom:4px; font-size:12px }
        .footer { display:none; }
    </style>
    </head><body>
    <div class="print-header">
        <div style="flex:1; text-align:right;">
            <h1 style="font-size:22px; margin-bottom:8px;">${receipt_name || 'فاتورة استلام مورد'} (${id})</h1>
            <table style="width:100%; border-collapse:collapse; border: 1.5px solid #000; font-size:12px;">
                <tr>
                    <th style="background:#f5f5f5; padding:4px; border:1px solid #000; text-align:right; font-weight:bold; width:25%;">المورد</th>
                    <td style="padding:4px; border:1px solid #000; font-weight:bold; text-align:right;">${supplier}</td>
                </tr>
                <tr>
                    <th style="background:#f5f5f5; padding:4px; border:1px solid #000; text-align:right; font-weight:bold;">التليفون</th>
                    <td style="padding:4px; border:1px solid #000; font-weight:bold; text-align:right;" dir="ltr">${supplierPhone}</td>
                </tr>
                <tr>
                    <th style="background:#f5f5f5; padding:4px; border:1px solid #000; text-align:right; font-weight:bold;">العنوان</th>
                    <td style="padding:4px; border:1px solid #000; text-align:right;">${supplierAddress}</td>
                </tr>
                <tr>
                    <th style="background:#f5f5f5; padding:4px; border:1px solid #000; text-align:right; font-weight:bold;">التاريخ</th>
                    <td style="padding:4px; border:1px solid #000; font-weight:bold; text-align:right;">${date}</td>
                </tr>
            </table>
        </div>
        <div style="margin-right:15px; text-align:left; display:flex; flex-direction:column; align-items:flex-end;">
            ${logoHtml}
            ${phone1 || phone2 ? `<div style="font-size:11px; margin-top:4px;">📞 ${[phone1, phone2].filter(Boolean).join('<br>')}</div>` : ''}
        </div>
    </div>
    <table>
        <thead>
            <tr>
                <th style="text-align:right">المنتج</th>
                <th>الكمية</th>
                <th>سعر الشراء</th>
                <th>الإجمالي</th>
            </tr>
        </thead>
        <tbody>${rows}</tbody>
    </table>
    <div class="unit-count">إجمالي الوحدات: <strong>${totalUnits}</strong></div>
    ${order.notes ? `<div style="font-size:12px; margin-bottom:8px;">ملاحظات: ${order.notes}</div>` : ''}
    <div class="totals">
        <div style="font-size:18px; font-weight:bold; display:flex; justify-content:space-between; margin-bottom:6px;">
            <span>إجمالي الفاتورة</span>
            <span>${total.toFixed(2)} ج.م</span>
        </div>
        <div style="font-size:13px; display:flex; justify-content:space-between;">
            <span>نوع الدفع</span>
            <span style="font-weight:bold;">${paymentText}</span>
        </div>
    </div>
    </body></html>`
}
