import { useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { X, Plus, Minus, Check, AlertCircle, CalendarClock } from 'lucide-react'
import ProductSearchSelect from '../../../shared/components/ProductSearchSelect'
import api from '../../../shared/services/api'

function getNowLocalDateTime() {
    const d = new Date()
    const pad = (n) => String(n).padStart(2, '0')
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`
}

const INPUT_CLS = 'w-full px-3.5 py-2 rounded-xl text-sm transition-all focus:outline-none text-right font-medium'
const INPUT_STYLE = { backgroundColor: '#F4F3EF', border: '1px solid #E2E0DA', color: '#1A2D23' }
const LABEL_CLS = 'block text-xs font-bold mb-1'
const LABEL_STYLE = { color: '#5C5950' }

export default function EditSupplierOrderModal({ order, suppliers = [], onClose, onSaved }) {
    const queryClient = useQueryClient()
    const [supplierId, setSupplierId] = useState(String(order.supplier_id || ''))
    const [paymentType, setPaymentType] = useState(order.payment_type_raw === 'credit' ? 'credit' : 'cash')
    const [notes, setNotes] = useState(order.notes || '')
    const [createdAt, setCreatedAt] = useState(order.created_at_input || getNowLocalDateTime())
    const [isDateModified, setIsDateModified] = useState(false)
    const [items, setItems] = useState(() =>
        (order.products || []).map(p => ({
            product_id: String(p.id),
            product: { id: p.id, name: p.name, unit: p.unit, cost_price: p.price },
            quantity: p.quantity,
            price: p.price,
        }))
    )
    const [error, setError] = useState('')

    const addItem = () => setItems([...items, { product_id: '', product: null, quantity: 1, price: '' }])
    const removeItem = (idx) => {
        if (items.length <= 1) return
        setItems(items.filter((_, i) => i !== idx))
    }

    const updateItem = (idx, field, value, prodObj = null) => {
        const next = [...items]
        next[idx] = { ...next[idx], [field]: value }
        if (field === 'product_id' && prodObj) {
            next[idx].product = prodObj
            next[idx].price = prodObj.cost_price ?? prodObj.price ?? ''
        }
        setItems(next)
    }

    const total = items.reduce((sum, it) => sum + (parseFloat(it.quantity) || 0) * (parseFloat(it.price) || 0), 0)

    const updateMutation = useMutation({
        mutationFn: async (payload) => {
            const res = await api.put(`/suppliers-orders/${order.raw_id}`, payload)
            return res.data
        },
        onSuccess: (data) => {
            queryClient.invalidateQueries({ queryKey: ['suppliers-orders'] })
            queryClient.invalidateQueries({ queryKey: ['suppliers'] })
            queryClient.invalidateQueries({ queryKey: ['products'] })
            onSaved?.(data.message || 'تم تعديل طلب المورد بنجاح!')
            onClose()
        },
        onError: (err) => {
            setError(err.response?.data?.message || 'حدث خطأ أثناء تعديل طلب المورد')
        }
    })

    const handleSubmit = (e) => {
        e.preventDefault()
        setError('')
        if (!supplierId) {
            setError('يرجى اختيار المورد')
            return
        }
        const validItems = items
            .filter(it => it.product_id && parseFloat(it.quantity) > 0 && it.price !== '' && parseFloat(it.price) >= 0)
            .map(it => ({
                product_id: parseInt(it.product_id),
                quantity: parseFloat(it.quantity),
                price: parseFloat(it.price),
            }))

        if (validItems.length === 0) {
            setError('يرجى إضافة منتج واحد على الأقل بكمية وسعر صحيحين')
            return
        }

        updateMutation.mutate({
            supplier_id: parseInt(supplierId),
            payment_type: paymentType,
            notes,
            created_at: isDateModified && createdAt ? createdAt : undefined,
            items: validItems,
        })
    }

    return (
        <div className="fixed inset-0 z-50 bg-black/45 flex items-center justify-center p-4" onClick={e => e.target === e.currentTarget && onClose()}>
            <div className="bg-white rounded-2xl shadow-2xl w-full max-w-2xl max-h-[90vh] flex flex-col" dir="rtl">
                {/* Header */}
                <div className="flex items-center justify-between p-5 border-b border-[#EAE8E2]">
                    <div>
                        <h3 className="text-base font-bold text-[#1A2D23]">تعديل طلب المورد</h3>
                        <p className="text-xs text-[#2E5A44] font-semibold mt-0.5">{order.id} — {order.supplier}</p>
                    </div>
                    <button onClick={onClose} className="p-2 rounded-xl hover:bg-[#FAF9F6] transition-colors">
                        <X className="w-5 h-5 text-[#9A978F]" />
                    </button>
                </div>

                {/* Body */}
                <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-5 space-y-4">
                    {error && (
                        <div className="flex items-center gap-2 p-3 rounded-xl text-xs font-bold bg-[#FDEEEC] text-[#C0392B] border border-[#F5C2C0]">
                            <AlertCircle className="w-4 h-4 flex-shrink-0" />
                            <span>{error}</span>
                        </div>
                    )}

                    {/* Supplier selector */}
                    {suppliers.length > 0 && (
                        <div>
                            <label className={LABEL_CLS} style={LABEL_STYLE}>المورد *</label>
                            <select
                                value={supplierId}
                                onChange={(e) => setSupplierId(e.target.value)}
                                className={INPUT_CLS}
                                style={INPUT_STYLE}
                            >
                                <option value="">اختر المورد...</option>
                                {suppliers.map(s => (
                                    <option key={s.id} value={String(s.id)}>{s.name}</option>
                                ))}
                            </select>
                        </div>
                    )}

                    {/* Items */}
                    <div className="space-y-3">
                        <label className={LABEL_CLS} style={LABEL_STYLE}>المنتجات والكميات</label>
                        {items.map((item, idx) => (
                            <div key={idx} className="grid grid-cols-12 gap-2 items-end bg-[#FAF9F6] p-3 rounded-xl border border-[#EAE8E2]">
                                <div className="col-span-12 sm:col-span-5">
                                    <ProductSearchSelect
                                        value={item.product_id}
                                        selectedProduct={item.product}
                                        onChange={(val, prod) => updateItem(idx, 'product_id', val, prod)}
                                    />
                                </div>
                                <div className="col-span-5 sm:col-span-3">
                                    <label className={LABEL_CLS} style={LABEL_STYLE}>الكمية</label>
                                    <input
                                        type="number"
                                        min="0.01"
                                        step="any"
                                        onWheel={(e) => e.target.blur()}
                                        value={item.quantity}
                                        onChange={e => updateItem(idx, 'quantity', e.target.value)}
                                        className={INPUT_CLS}
                                        style={INPUT_STYLE}
                                        required
                                    />
                                </div>
                                <div className="col-span-5 sm:col-span-3">
                                    <label className={LABEL_CLS} style={LABEL_STYLE}>سعر الشراء</label>
                                    <input
                                        type="number"
                                        min="0"
                                        step="0.01"
                                        onWheel={(e) => e.target.blur()}
                                        value={item.price}
                                        onChange={e => updateItem(idx, 'price', e.target.value)}
                                        placeholder="0.00"
                                        className={INPUT_CLS}
                                        style={INPUT_STYLE}
                                        required
                                    />
                                </div>
                                <div className="col-span-2 sm:col-span-1 flex justify-center">
                                    {items.length > 1 && (
                                        <button type="button" onClick={() => removeItem(idx)} className="p-2 rounded-lg hover:bg-[#FDEEEC] text-[#B8B5AE] hover:text-[#C0392B] transition-colors">
                                            <Minus className="w-4 h-4" />
                                        </button>
                                    )}
                                </div>
                            </div>
                        ))}
                        <button
                            type="button"
                            onClick={addItem}
                            className="w-full py-2 rounded-xl border border-dashed border-[#ADCBBB] text-xs font-bold text-[#2E5A44] hover:bg-[#EEF4F1] transition-colors flex items-center justify-center gap-1.5"
                        >
                            <Plus className="w-3.5 h-3.5" />
                            إضافة صنف آخر
                        </button>
                    </div>

                    {/* Payment Type */}
                    <div>
                        <label className={LABEL_CLS} style={LABEL_STYLE}>طريقة الدفع للمورد</label>
                        <div className="grid grid-cols-2 gap-3">
                            <button
                                type="button"
                                onClick={() => setPaymentType('cash')}
                                className={`py-2.5 rounded-xl font-bold text-xs border transition-all ${
                                    paymentType === 'cash'
                                        ? 'bg-[#EEF4F1] border-[#2E5A44] text-[#2E5A44]'
                                        : 'bg-[#FAF9F6] border-[#E2E0DA] text-[#5C5950]'
                                }`}
                            >
                                💵 كاش (مدفوع نقداً)
                            </button>
                            <button
                                type="button"
                                onClick={() => setPaymentType('credit')}
                                className={`py-2.5 rounded-xl font-bold text-xs border transition-all ${
                                    paymentType === 'credit'
                                        ? 'bg-[#FDEEEC] border-[#C0392B] text-[#C0392B]'
                                        : 'bg-[#FAF9F6] border-[#E2E0DA] text-[#5C5950]'
                                }`}
                            >
                                📋 آجل (على حساب المورد)
                            </button>
                        </div>
                    </div>

                    {/* Invoice Date/Time */}
                    <div>
                        <label className={LABEL_CLS} style={LABEL_STYLE}>
                            <span className="inline-flex items-center gap-1.5">
                                <CalendarClock className="w-3.5 h-3.5 text-[#2E5A44]" />
                                تاريخ ووقت الفاتورة
                            </span>
                        </label>
                        <div className="flex items-center gap-2">
                            <input
                                type="datetime-local"
                                value={createdAt}
                                onChange={(e) => {
                                    setCreatedAt(e.target.value)
                                    setIsDateModified(true)
                                }}
                                className={INPUT_CLS}
                                style={INPUT_STYLE}
                                dir="ltr"
                            />
                            <button
                                type="button"
                                onClick={() => {
                                    setCreatedAt(getNowLocalDateTime())
                                    setIsDateModified(true)
                                }}
                                className="px-3 py-2 rounded-xl border border-[#E2E0DA] bg-[#FAF9F6] hover:bg-[#EAE8E2] text-xs font-bold text-[#5C5950] transition-colors whitespace-nowrap"
                                title="تعيين للوقت الحالي"
                            >
                                الآن
                            </button>
                        </div>
                    </div>

                    {/* Notes */}
                    <div>
                        <label className={LABEL_CLS} style={LABEL_STYLE}>ملاحظات</label>
                        <textarea
                            rows={2}
                            value={notes}
                            onChange={(e) => setNotes(e.target.value)}
                            placeholder="أي ملاحظات إضافية على الفاتورة..."
                            className={INPUT_CLS}
                            style={INPUT_STYLE}
                        />
                    </div>

                    {/* Live Total */}
                    <div className="p-3.5 rounded-xl bg-[#FAF9F6] border border-[#EAE8E2] flex items-center justify-between">
                        <span className="text-sm font-semibold text-[#5C5950]">الإجمالي الجديد:</span>
                        <span className="text-lg font-bold text-[#2E5A44]">{total.toFixed(2)} ج.م</span>
                    </div>
                </form>

                {/* Footer */}
                <div className="p-5 border-t border-[#EAE8E2] flex gap-3">
                    <button type="button" onClick={onClose} className="flex-1 py-2.5 rounded-xl border border-[#EAE8E2] text-sm font-semibold text-[#5C5950] hover:bg-[#FAF9F6] transition-colors">
                        إلغاء
                    </button>
                    <button
                        onClick={handleSubmit}
                        disabled={updateMutation.isPending}
                        className="flex-1 py-2.5 rounded-xl text-sm font-bold text-white transition-all hover:opacity-90 active:scale-95 flex items-center justify-center gap-2 disabled:opacity-60"
                        style={{ backgroundColor: '#2E5A44' }}
                    >
                        <Check className="w-4 h-4" />
                        {updateMutation.isPending ? 'جارٍ الحفظ...' : 'حفظ التعديلات'}
                    </button>
                </div>
            </div>
        </div>
    )
}
