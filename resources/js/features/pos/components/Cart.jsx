import { useState, useRef, useEffect } from 'react'
import CartItem from './CartItem'
import { showConfirm } from '../../../shared/components'
import { ShoppingBag, Trash2, User, Pause, Search, X, ChevronDown, AlertCircle, AlertTriangle, CheckCircle, Eye, EyeOff, CreditCard, Banknote, RefreshCw, RotateCcw, CalendarClock, Printer, Tag, StickyNote } from 'lucide-react'

function getNowLocalDateTime() {
    const d = new Date()
    const pad = (n) => String(n).padStart(2, '0')
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`
}

export default function Cart({
    items,
    onIncrement,
    onDecrement,
    onQuantityChange,
    onRemove,
    onPriceChange,
    onClear,
    onSaveCart,
    onCompleteOrder,
    customers,
    selectedCustomer,
    setSelectedCustomer,
    customerLastPrices = {},
    isSaving = false,
    isLoadingCart = false,
    editingOrder = null,
    orderDateValue = '',
    isOrderDateCustom = false,
    onOrderDateChange,
    onResetOrderDate,
    onFullReturnPrompt,
    defaultPaymentType = 'آجل',
    allowShowProfit = false,
    onQtyEnter,
    onReturnToProducts,
    qtyInputRefs,
    priceOpeners,
    onMoveCartItem,
    actionsRef,
    priceTier = 'wholesale',
    onPriceTierChange = null,
    priceTiers = [],
    onPrintDraft = null,
    isPrinting = false,
}) {
    const subtotal = items.reduce((sum, item) => sum + item.price * item.quantity, 0)
    const [discountType, setDiscountType] = useState('amount') // 'amount' | 'percent'
    const [discountValue, setDiscountValue] = useState('')
    const [orderNotes, setOrderNotes] = useState('')

    const parsedDiscountValue = Math.max(0, parseFloat(discountValue || '0') || 0)
    const discountAmount = discountType === 'percent'
        ? Math.round(subtotal * Math.min(100, parsedDiscountValue)) / 100
        : Math.round(Math.min(subtotal, parsedDiscountValue) * 100) / 100
    const total = Math.max(0, Math.round((subtotal - discountAmount) * 100) / 100)
    const belowMinItem = items.find(
        item => item.min_price !== null && item.min_price !== undefined && parseFloat(item.price) < parseFloat(item.min_price)
    )
    
    const benefits = items.reduce((sum, item) => {
        const cost = parseFloat(item.cost_price || 0)
        const price = parseFloat(item.price || 0)
        return sum + (price - cost) * item.quantity
    }, 0) - discountAmount

    const [showBenefits, setShowBenefits] = useState(allowShowProfit)

    useEffect(() => {
        setShowBenefits(allowShowProfit)
    }, [allowShowProfit])

    const toggleBenefits = () => {
        if (!allowShowProfit) return
        setShowBenefits(prev => !prev)
    }

    const [customerSearch, setCustomerSearch]     = useState('')
    const [showDropdown, setShowDropdown]         = useState(false)
    const [saveError, setSaveError]               = useState(false)
    const [errorMessage, setErrorMessage]         = useState('')
    const [paymentType, setPaymentType]           = useState(defaultPaymentType)
    const [paidAmount, setPaidAmount]             = useState('')
    const [cashReceived, setCashReceived]         = useState('')
    const [cashWarning, setCashWarning]           = useState(null)

    useEffect(() => {
        setPaymentType(defaultPaymentType)
    }, [defaultPaymentType])

    useEffect(() => {
        if (items.length === 0) {
            setPaymentType(defaultPaymentType)
            setPaidAmount('')
            setCashReceived('')
            setCashWarning(null)
            setDiscountType('amount')
            setDiscountValue('')
            setOrderNotes('')
        }
    }, [items.length, defaultPaymentType])

    const dropdownRef = useRef(null)
    const cashInputRef = useRef(null)

    const tierSwitcher = onPriceTierChange ? (
        <div className="flex items-center gap-0.5 p-0.5 rounded-lg bg-[#FAF9F6] border border-[#EAE8E2] flex-shrink-0">
            {priceTiers.map((tier) => {
                const active = priceTier === tier.key
                return (
                    <button
                        key={tier.key}
                        type="button"
                        onClick={() => onPriceTierChange(tier.key)}
                        className={`py-0.5 px-2 rounded-md text-[10px] font-bold transition-all cursor-pointer whitespace-nowrap ${
                            active ? 'bg-[#2E5A44] text-white shadow-xs' : 'text-[#5C5950] hover:bg-white'
                        }`}
                    >
                        {tier.label}
                    </button>
                )
            })}
        </div>
    ) : null

    const filteredCustomers = customers.filter(c =>
        c.name.toLowerCase().includes(customerSearch.toLowerCase())
    )

    // Close dropdown on outside click
    useEffect(() => {
        const handleOutside = (e) => {
            if (dropdownRef.current && !dropdownRef.current.contains(e.target)) {
                setShowDropdown(false)
            }
        }
        document.addEventListener('mousedown', handleOutside)
        return () => document.removeEventListener('mousedown', handleOutside)
    }, [])

    const selectCustomer = (customer) => {
        setSelectedCustomer(customer)
        setCustomerSearch('')
        setShowDropdown(false)
        setSaveError(false)
        setErrorMessage('')
    }

    const clearCustomer = (e) => {
        e.stopPropagation()
        setSelectedCustomer(null)
        setCustomerSearch('')
    }

    const handleSaveCart = () => {
        if (!selectedCustomer) {
            setErrorMessage('يجب اختيار عميل أولاً لحفظ السلة')
            setSaveError(true)
            setShowDropdown(true)
            setTimeout(() => setSaveError(false), 3000)
            return
        }
        onSaveCart?.(selectedCustomer)
    }

    const handleCompleteOrder = () => {
        if (belowMinItem) {
            setErrorMessage(`لا يمكن بيع "${belowMinItem.name}" بأقل من الحد الأدنى (${parseFloat(belowMinItem.min_price).toFixed(2)} ج)`)
            setSaveError(true)
            setTimeout(() => setSaveError(false), 3000)
            return
        }
        if (!selectedCustomer) {
            setErrorMessage('يجب اختيار عميل أولاً لإتمام الطلب')
            setSaveError(true)
            setShowDropdown(true)
            setTimeout(() => setSaveError(false), 3000)
            return
        }
        if (paymentType === 'كاش' && cashReceived !== '') {
            const cashVal = parseFloat(cashReceived)
            if (!isNaN(cashVal) && cashVal + 0.0001 < total) {
                setCashWarning({
                    total,
                    paid: cashVal,
                    shortage: Math.round((total - cashVal) * 100) / 100,
                })
                return
            }
        }
        const paid = paymentType === 'كاش' ? total : parseFloat(paidAmount || '0')
        onCompleteOrder?.(selectedCustomer, paymentType, paid, {
            subtotal: parseFloat(subtotal.toFixed(2)),
            discount: discountAmount,
            discount_type: discountType,
            discount_value: parsedDiscountValue,
            notes: orderNotes.trim(),
        })
    }

    useEffect(() => {
        if (!actionsRef) return
        actionsRef.current = {
            completeOrder: handleCompleteOrder,
            saveCart: handleSaveCart,
        }
    })

    return (
        <div className="bg-white rounded-2xl border border-[#EAE8E2] flex flex-col h-full text-right" dir="rtl">

            {/* ── Header ── */}
            <div className="flex items-center gap-2 px-3 py-2.5 border-b border-[#EAE8E2] flex-wrap">

                {/* Title + counts */}
                <div className="flex items-center gap-1.5 flex-shrink-0">
                    <ShoppingBag className="w-4 h-4 text-[#2E5A44]" />
                    <h2 className="text-sm font-bold text-[#1A2D23] whitespace-nowrap">الطلب الحالي</h2>
                    {items.length > 0 && (
                        <div className="flex items-center gap-1">
                            <span className="px-1.5 py-0.5 rounded-full bg-[#D5E6DC] text-[#2E5A44] text-[10px] font-bold">
                                {items.length} صنف
                            </span>
                            <span className="px-1.5 py-0.5 rounded-full bg-[#EAE8E2] text-[#5C5950] text-[10px] font-bold">
                                {items.reduce((s, i) => s + i.quantity, 0)} قطعة
                            </span>
                        </div>
                    )}
                </div>

                {/* Payment toggle + input — shown when cart has items */}
                {items.length > 0 && (
                    <div className="flex-1 flex items-center flex-wrap gap-1.5 min-w-0">
                        {/* كاش / آجل toggle */}
                        <button
                            onClick={() => setPaymentType('كاش')}
                            className={`flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold transition-all border ${
                                paymentType === 'كاش'
                                    ? 'bg-[#2E5A44] text-white border-[#2E5A44] shadow-sm'
                                    : 'bg-white text-[#5C5950] border-[#E2E0DA] hover:bg-[#FAF9F6]'
                            }`}
                        >
                            <Banknote className="w-3 h-3" />
                            كاش
                        </button>
                        <button
                            onClick={() => setPaymentType('آجل')}
                            className={`flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold transition-all border ${
                                paymentType === 'آجل'
                                    ? 'bg-[#C0392B] text-white border-[#C0392B] shadow-sm'
                                    : 'bg-white text-[#5C5950] border-[#E2E0DA] hover:bg-[#FAF9F6]'
                            }`}
                        >
                            <CreditCard className="w-3 h-3" />
                            آجل
                        </button>

                        {/* Paid amount input (آجل only) */}
                        {paymentType === 'آجل' && (
                            <div className="flex items-center gap-1 flex-shrink-0">
                                <input
                                    type="number"
                                    step="0.01" min="0" max={total}
                                    value={paidAmount}
                                    onChange={e => setPaidAmount(e.target.value)}
                                    placeholder="مدفوع"
                                    className="w-16 sm:w-20 px-1.5 py-1 border border-[#F5C2C0] rounded text-[11px] focus:outline-none focus:border-[#C0392B] text-right bg-[#FFF8F7]"
                                />
                                <span className="text-[10px] text-[#9A978F] font-bold whitespace-nowrap">ج.م</span>
                            </div>
                        )}

                        {/* Invoice Date/Time Override */}
                        {isOrderDateCustom ? (
                            <div className="flex items-center gap-1 flex-shrink-0">
                                <input
                                    type="datetime-local"
                                    value={orderDateValue}
                                    onChange={(e) => onOrderDateChange?.(e.target.value)}
                                    className="w-[140px] sm:w-[152px] px-1.5 py-1 rounded-lg border border-[#ADCBBB] bg-white text-[10px] font-semibold text-[#1A2D23] focus:outline-none focus:border-[#2E5A44]"
                                    dir="ltr"
                                    title="تاريخ ووقت الفاتورة"
                                />
                                <button
                                    type="button"
                                    onClick={() => onResetOrderDate?.()}
                                    className="p-1 rounded-lg bg-[#EAE8E2] hover:bg-[#D6D4CE] text-[#5C5950] transition-colors cursor-pointer"
                                    title="العودة للوقت الحالي التلقائي"
                                >
                                    <X className="w-3 h-3" />
                                </button>
                            </div>
                        ) : (
                            <button
                                type="button"
                                onClick={() => onOrderDateChange?.(getNowLocalDateTime())}
                                className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-[#FAF9F6] border border-[#E2E0DA] hover:border-[#2E5A44] text-[10px] font-bold text-[#5C5950] hover:text-[#2E5A44] transition-colors cursor-pointer whitespace-nowrap flex-shrink-0"
                                title="تحديد تاريخ ووقت مخصص للفاتورة"
                            >
                                <CalendarClock className="w-3 h-3 text-[#2E5A44]" />
                                <span>الوقت</span>
                            </button>
                        )}

                        {tierSwitcher}
                    </div>
                )}

                {items.length === 0 && tierSwitcher && (
                    <div className="flex-1 flex items-center gap-1.5 min-w-0">{tierSwitcher}</div>
                )}
                <div className="flex items-center gap-1 flex-shrink-0 mr-auto">
                    {allowShowProfit && items.length > 0 && showBenefits && (
                        <div className="flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 rounded-lg bg-[#EEF4F1] text-[#2E5A44] border border-[#ADCBBB] whitespace-nowrap">
                            <span>الربح:</span>
                            <span className="font-bold font-mono">{benefits.toFixed(2)} ج</span>
                        </div>
                    )}
                    {allowShowProfit && items.length > 0 && (
                        <button
                            onClick={toggleBenefits}
                            className="p-1.5 rounded-lg hover:bg-[#EEF4F1] text-[#2E5A44] transition-colors"
                            title={showBenefits ? "إخفاء الأرباح" : "إظهار الأرباح"}
                        >
                            {showBenefits ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                        </button>
                    )}
                    {items.length > 0 && (
                        <button
                            onClick={async () => {
                                if (editingOrder) {
                                    onFullReturnPrompt?.()
                                    return
                                }
                                const ok = await showConfirm({
                                    title: 'تفريغ السلة',
                                    message: 'هل أنت متأكد من تفريغ السلة بالكامل؟',
                                    confirmLabel: 'تفريغ',
                                })
                                if (ok) {
                                    onClear();
                                }
                            }}
                            className="p-1.5 rounded-lg hover:bg-[#FDEEEC] text-[#9A978F] hover:text-[#C0392B] transition-colors"
                            title={editingOrder ? "إرجاع الطلب بالكامل" : "تفريغ السلة"}
                        >
                            <Trash2 className="w-3.5 h-3.5" />
                        </button>
                    )}
                </div>
            </div>

            {/* ── Customer Searchable Dropdown ── */}
            <div className="px-3 py-0 border-b border-[#FAF9F6] bg-[#FAF9F6]/50">
                <div className="relative" ref={dropdownRef}>

                    {/* Trigger */}
                    <div
                        className={`w-full flex items-center rounded-xl text-sm transition-all duration-200 ${
                            saveError
                                ? 'border-2 border-[#C0392B] bg-[#FDEEEC] animate-[pulse_0.5s_ease-in-out_3]'
                                : selectedCustomer
                                    ? 'border border-[#ADCBBB] bg-white'
                                    : 'border border-[#E2E0DA] bg-white'
                        }`}
                    >
                        <button
                            type="button"
                            onClick={() => setShowDropdown(v => !v)}
                            className="flex-1 flex items-center gap-2 px-3 py-1 text-right min-w-0 focus:outline-none cursor-pointer"
                        >
                            <User className="w-4 h-4 text-[#9A978F] flex-shrink-0" />
                            <span className={`flex-1 text-right font-semibold flex items-center justify-between gap-2 min-w-0 ${selectedCustomer ? 'text-[#1A2D23]' : 'text-[#9A978F]'}`}>
                                {selectedCustomer ? (
                                    <>
                                        <span className="truncate">{selectedCustomer.name}</span>
                                        <span className={`text-xs font-bold px-2 py-0.5 rounded-lg flex-shrink-0 ${
                                            selectedCustomer.balance > 0
                                                ? 'bg-[#FDEEEC] text-[#C0392B]'
                                                : selectedCustomer.balance < 0
                                                    ? 'bg-[#EAF6EE] text-[#2E5A44]'
                                                    : 'bg-[#FAF9F6] text-[#7C7870]'
                                        }`}>
                                            رصيد: {selectedCustomer.balance > 0 ? `${selectedCustomer.balance.toFixed(2)} ج.م (عليه)` : selectedCustomer.balance < 0 ? `${Math.abs(selectedCustomer.balance).toFixed(2)} - ج.م (له)` : '0.00 ج.م'}
                                        </span>
                                    </>
                                ) : (
                                    <span>اختر العميل...</span>
                                )}
                            </span>
                            {!selectedCustomer && (
                                <ChevronDown className={`w-4 h-4 text-[#9A978F] flex-shrink-0 transition-transform duration-200 ${showDropdown ? 'rotate-180' : ''}`} />
                            )}
                        </button>
                        {selectedCustomer && (
                            <button
                                type="button"
                                onClick={clearCustomer}
                                className="p-1.5 ml-2 rounded hover:bg-[#EAE8E2] flex-shrink-0 cursor-pointer"
                                title="إلغاء اختيار العميل"
                            >
                                <X className="w-3.5 h-3.5 text-[#9A978F]" />
                            </button>
                        )}
                    </div>

                    {/* Error hint */}
                    {saveError && (
                        <div className="flex items-center gap-1.5 mt-1.5 px-1">
                            <AlertCircle className="w-3.5 h-3.5 text-[#C0392B] flex-shrink-0" />
                            <span className="text-xs text-[#C0392B] font-semibold">{errorMessage}</span>
                        </div>
                    )}

                    {/* Dropdown */}
                    {showDropdown && (
                        <div className="absolute top-full right-0 left-0 mt-1 bg-white border border-[#EAE8E2] rounded-xl shadow-lg z-50 overflow-hidden font-sans">
                            {/* Search box */}
                            <div className="p-2 border-b border-[#F0EDE8]">
                                <div className="relative">
                                    <Search className="absolute right-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-[#9A978F]" />
                                    <input
                                        type="text"
                                        value={customerSearch}
                                        onChange={(e) => setCustomerSearch(e.target.value)}
                                        placeholder="ابحث عن عميل..."
                                        autoFocus
                                        className="w-full pr-8 pl-3 py-1.5 text-sm rounded-lg border border-[#E2E0DA] focus:outline-none focus:border-[#ADCBBB] text-right"
                                    />
                                </div>
                            </div>

                            {/* List */}
                            <div className="max-h-48 overflow-y-auto">
                                {filteredCustomers.length === 0 ? (
                                    <div className="py-6 text-center text-xs text-[#9A978F]">لا يوجد عملاء مطابقون</div>
                                ) : (
                                    filteredCustomers.map(c => (
                                        <button
                                            key={c.id}
                                            onClick={() => selectCustomer(c)}
                                            className="w-full text-right px-3 py-2.5 text-sm hover:bg-[#FAF9F6] transition-colors flex items-center justify-between gap-2 border-b border-[#F9F7F4] last:border-0"
                                        >
                                            <div className="flex items-center gap-2">
                                                <div className="w-6 h-6 rounded-full bg-[#D5E6DC] flex items-center justify-center flex-shrink-0">
                                                    <User className="w-3 h-3 text-[#2E5A44]" />
                                                </div>
                                                <span className="text-[#1A2D23] font-medium">{c.name}</span>
                                            </div>
                                            <span className={`text-xs font-bold px-2 py-0.5 rounded-lg ${
                                                c.balance > 0
                                                    ? 'bg-[#FDEEEC] text-[#C0392B]'
                                                    : c.balance < 0
                                                        ? 'bg-[#EAF6EE] text-[#2E5A44]'
                                                        : 'bg-[#FAF9F6] text-[#7C7870]'
                                            }`}>
                                                {c.balance > 0 ? `${c.balance.toFixed(2)} ج.م (عليه)` : c.balance < 0 ? `${Math.abs(c.balance).toFixed(2)} - ج.م (له)` : '0.00 ج.م'}
                                            </span>
                                        </button>
                                    ))
                                )}
                            </div>
                        </div>
                    )}
                </div>
            </div>

            {/* ── Cart Items ── */}
            <div className="flex-1 overflow-y-scroll overflow-x-auto px-3 pt-1.5 pb-14 cart-items-scroll">
                {isLoadingCart ? (
                    <div className="flex flex-col items-center justify-center h-full py-12 text-center">
                        <RefreshCw className="w-6 h-6 text-[#2E5A44] animate-spin mb-2" />
                        <p className="text-xs text-[#9A978F] font-semibold">جاري استرجاع السلة...</p>
                    </div>
                ) : items.length === 0 ? (
                    <div className="flex flex-col items-center justify-center h-full py-12 text-center">
                        <div className="w-16 h-16 rounded-2xl bg-[#FAF9F6] flex items-center justify-center mb-3 border border-[#EAE8E2]">
                            <ShoppingBag className="w-8 h-8" style={{ stroke: '#B8B5AE' }} />
                        </div>
                        <p className="text-sm font-bold text-[#5C5950]">السلة فارغة حالياً</p>
                        <p className="text-xs text-[#9A978F] mt-1">اضغط على أي منتج لإضافته</p>

                        {editingOrder && (
                            <div className="mt-5 p-4 rounded-2xl bg-[#FFF8F7] border border-[#F5C2C0] text-center max-w-xs animate-[zoomIn_0.2s_ease-out]">
                                <div className="w-9 h-9 rounded-full bg-[#FDEEEC] flex items-center justify-center text-[#C0392B] mx-auto mb-2">
                                    <RotateCcw className="w-4 h-4" />
                                </div>
                                <p className="text-xs font-bold text-[#1A2D23] mb-1">تم تفريغ منتجات الطلب ({editingOrder})</p>
                                <p className="text-[11px] text-[#7C7870] mb-3 leading-relaxed">هل ترغب في تأكيد إرجاع الطلب بالكامل وإلغائه كأن لم يكن؟</p>
                                <button
                                    type="button"
                                    onClick={onFullReturnPrompt}
                                    className="w-full py-2 px-3 rounded-xl bg-[#C0392B] hover:bg-[#A93226] text-white text-xs font-bold transition-all shadow-sm flex items-center justify-center gap-1.5 cursor-pointer"
                                >
                                    <RotateCcw className="w-3.5 h-3.5" />
                                    إرجاع الطلب بالكامل
                                </button>
                            </div>
                        )}
                    </div>
                ) : (
                    <table className="w-full text-right border-collapse text-sm">
                        <thead className="bg-[#FAF9F6] border-b border-[#EAE8E2]">
                            <tr>
                                <th className="px-1.5 py-1 font-bold text-[#9A978F] w-6 text-center">#</th>
                                <th className="px-1.5 py-1 font-bold text-[#9A978F]">المنتج</th>
                                <th className="px-1.5 py-1 font-bold text-[#9A978F] text-center">السعر</th>
                                <th className="px-1.5 py-1 font-bold text-[#9A978F] text-center">الكمية</th>
                                <th className="px-1.5 py-1 font-bold text-[#9A978F] text-center">الإجمالي</th>
                            </tr>
                        </thead>
                        <tbody>
                            {items.map((item, index) => (
                                <CartItem
                                    key={item.id}
                                    index={index + 1}
                                    totalItems={items.length}
                                    item={item}
                                    lastCustomerPriceInfo={selectedCustomer ? (customerLastPrices[String(item.id)] || null) : null}
                                    onIncrement={onIncrement}
                                    onDecrement={onDecrement}
                                    onQuantityChange={onQuantityChange}
                                    onRemove={onRemove}
                                    onPriceChange={onPriceChange}
                                    onQtyEnter={onQtyEnter}
                                    onReturnToProducts={onReturnToProducts}
                                    onMoveRow={(direction, field) => onMoveCartItem?.(item.id, direction, field)}
                                    openPriceRef={(fn) => {
                                        if (priceOpeners?.current) {
                                            if (fn) priceOpeners.current[item.id] = fn
                                            else delete priceOpeners.current[item.id]
                                        }
                                    }}
                                    qtyInputRef={(el) => {
                                        if (qtyInputRefs?.current) {
                                            if (el) qtyInputRefs.current[item.id] = el
                                            else delete qtyInputRefs.current[item.id]
                                        }
                                    }}
                                />
                            ))}
                        </tbody>
                    </table>
                )}
            </div>

            {/* ── Footer ── */}
            {items.length > 0 && (
                <div className="border-t border-[#EAE8E2] px-4 py-1.5 space-y-1">

                    {/* Compact Discount & Order Note Row */}
                    <div className="grid grid-cols-1 sm:grid-cols-12 gap-1.5">
                        <div className="sm:col-span-5 flex items-center gap-1 rounded-xl border border-[#EAE8E2] bg-[#FAF9F6] px-1.5 py-1">
                            <Tag className="w-3.5 h-3.5 text-[#C0392B] flex-shrink-0" />
                            <div className="flex rounded-lg border border-[#E2E0DA] overflow-hidden flex-shrink-0">
                                <button
                                    type="button"
                                    onClick={() => setDiscountType('amount')}
                                    className={`px-1.5 py-0.5 text-[10px] font-bold transition-colors cursor-pointer ${
                                        discountType === 'amount' ? 'bg-[#2E5A44] text-white' : 'bg-white text-[#5C5950]'
                                    }`}
                                    title="خصم بالقيمة (ج.م)"
                                >
                                    ج.م
                                </button>
                                <button
                                    type="button"
                                    onClick={() => setDiscountType('percent')}
                                    className={`px-1.5 py-0.5 text-[10px] font-bold transition-colors cursor-pointer ${
                                        discountType === 'percent' ? 'bg-[#2E5A44] text-white' : 'bg-white text-[#5C5950]'
                                    }`}
                                    title="خصم بالنسبة (%)"
                                >
                                    %
                                </button>
                            </div>
                            <input
                                type="number"
                                step="0.01"
                                min="0"
                                max={discountType === 'percent' ? 100 : subtotal}
                                value={discountValue}
                                onChange={(e) => setDiscountValue(e.target.value)}
                                onWheel={(e) => e.target.blur()}
                                placeholder="خصم"
                                className="w-full min-w-0 bg-transparent text-xs font-bold text-[#1A2D23] focus:outline-none text-right [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                            />
                            {discountAmount > 0 && (
                                <button
                                    type="button"
                                    onClick={() => setDiscountValue('')}
                                    className="text-[#9A978F] hover:text-[#C0392B] flex-shrink-0 cursor-pointer"
                                    title="إزالة الخصم"
                                >
                                    <X className="w-3 h-3" />
                                </button>
                            )}
                        </div>

                        <div className="sm:col-span-7 flex items-center gap-1.5 rounded-xl border border-[#EAE8E2] bg-[#FAF9F6] px-2.5 py-1">
                            <StickyNote className="w-3.5 h-3.5 text-[#2E5A44] flex-shrink-0" />
                            <input
                                type="text"
                                maxLength={1000}
                                value={orderNotes}
                                onChange={(e) => setOrderNotes(e.target.value)}
                                placeholder="ملاحظة على الطلب (تُطبع أسفل الفاتورة)..."
                                className="w-full min-w-0 bg-transparent text-xs font-medium text-[#1A2D23] placeholder-[#9A978F] focus:outline-none text-right"
                            />
                            {orderNotes && (
                                <button
                                    type="button"
                                    onClick={() => setOrderNotes('')}
                                    className="text-[#9A978F] hover:text-[#C0392B] flex-shrink-0 cursor-pointer"
                                    title="مسح الملاحظة"
                                >
                                    <X className="w-3 h-3" />
                                </button>
                            )}
                        </div>
                    </div>

                    {/* Total (Right) | Cash Paid (Center) | Customer Change (Left) */}
                    {paymentType === 'كاش' ? (() => {
                        const hasCashInput = cashReceived !== '' && !isNaN(parseFloat(cashReceived))
                        const cashVal = hasCashInput ? parseFloat(cashReceived) : 0
                        const diff = Math.round((cashVal - total) * 100) / 100
                        const isEnough = hasCashInput && diff >= 0
                        return (
                                <div className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-xl bg-[#FAF9F6] border border-[#EAE8E2] flex-wrap sm:flex-nowrap">
                                    {/* Right (Start in RTL): Grand Total */}
                                    <div className="flex items-center gap-1.5 min-w-0 flex-shrink-0">
                                        <span className="text-xs font-bold text-[#1A2D23] whitespace-nowrap">
                                            {discountAmount > 0 ? 'الصافي:' : 'الإجمالي الكلي:'}
                                        </span>
                                        {discountAmount > 0 && (
                                            <span className="text-[10px] text-[#9A978F] flex items-center gap-0.5 whitespace-nowrap">
                                                <span className="line-through">{subtotal.toFixed(2)}</span>
                                                <span className="text-[#C0392B] font-bold">(-{discountAmount.toFixed(2)})</span>
                                            </span>
                                        )}
                                        <span className="text-base font-extrabold text-[#2E5A44] font-mono whitespace-nowrap">
                                            {total.toFixed(2)} <span className="text-xs font-bold font-sans">ج</span>
                                        </span>
                                    </div>

                                    {/* Center: Paid Amount Input */}
                                    <div className="flex items-center gap-1.5 flex-shrink-0">
                                        <Banknote className="w-3.5 h-3.5 text-[#2E5A44] flex-shrink-0" />
                                        <label className="text-[11px] font-bold text-[#5C5950] whitespace-nowrap">المدفوع:</label>
                                        <div className="flex items-center gap-1 bg-white border border-[#D6D4CE] rounded-lg px-2 py-0.5 focus-within:border-[#2E5A44]">
                                            <input
                                                ref={cashInputRef}
                                                type="number"
                                                step="0.01"
                                                min="0"
                                                value={cashReceived}
                                                onChange={(e) => setCashReceived(e.target.value)}
                                                onWheel={(e) => e.target.blur()}
                                                placeholder="0.00"
                                                className="w-20 text-xs font-bold text-[#1A2D23] focus:outline-none text-right [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                                            />
                                            <span className="text-[10px] font-bold text-[#9A978F]">ج</span>
                                            {cashReceived !== '' && (
                                                <button
                                                    type="button"
                                                    onClick={() => setCashReceived('')}
                                                    className="text-[#9A978F] hover:text-[#C0392B] cursor-pointer"
                                                    title="مسح"
                                                >
                                                    <X className="w-3 h-3" />
                                                </button>
                                            )}
                                        </div>
                                    </div>

                                    {/* Left (End in RTL): Customer Change */}
                                    <div
                                        className={`flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-bold border flex-shrink-0 whitespace-nowrap ${
                                            !hasCashInput
                                                ? 'bg-white border-[#EAE8E2] text-[#9A978F]'
                                                : isEnough
                                                ? 'bg-[#EAF6EE] border-[#ADCBBB] text-[#2E5A44]'
                                                : 'bg-[#FDEEEC] border-[#F5C2C0] text-[#C0392B]'
                                        }`}
                                    >
                                        <span>{!hasCashInput ? 'باقي العميل:' : isEnough ? 'باقي العميل:' : 'المتبقي:'}</span>
                                        <span className="font-mono text-sm">
                                            {!hasCashInput ? '—' : `${Math.abs(diff).toFixed(2)} ج`}
                                        </span>
                                    </div>
                                </div>
                        )
                    })() : (
                        <div className="flex items-center justify-between gap-2 flex-wrap">
                            <div className="flex items-center gap-2">
                                <span className="text-sm font-bold text-[#1A2D23]">{discountAmount > 0 ? 'الصافي بعد الخصم:' : 'الإجمالي الكلي:'}</span>
                                {discountAmount > 0 && (
                                    <span className="text-[11px] text-[#9A978F] flex items-center gap-1">
                                        <span className="line-through">{subtotal.toFixed(2)}</span>
                                        <span className="text-[#C0392B] font-bold">(-{discountAmount.toFixed(2)})</span>
                                    </span>
                                )}
                                <span className="text-lg font-bold text-[#2E5A44]">{total.toFixed(2)} ج</span>
                                {paymentType === 'آجل' && paidAmount && (
                                    <span className="text-[10px] text-[#9A978F]">
                                        (دين: <span className="font-bold text-[#C0392B]">{(total - parseFloat(paidAmount || '0')).toFixed(2)} ج</span>)
                                    </span>
                                )}
                            </div>
                        </div>
                    )}

                    {/* Action buttons row: Complete Order (Right) & Save Pending Cart (Left) */}
                    {belowMinItem && (
                        <div className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[#FDEEEC] border border-[#F5C2C0] text-[#C0392B] text-[11px] font-bold">
                            <AlertCircle className="w-3.5 h-3.5 flex-shrink-0" />
                            <span>سعر "{belowMinItem.name}" أقل من الحد الأدنى ({parseFloat(belowMinItem.min_price).toFixed(2)} ج)</span>
                        </div>
                    )}
                    <div className="flex items-center gap-2">
                        {/* Complete / Save Edit Order Button */}
                        <button
                            onClick={handleCompleteOrder}
                            disabled={isSaving || Boolean(belowMinItem)}
                            className={`flex-1 flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl font-bold text-sm transition-all duration-150 active:scale-95 text-white disabled:opacity-60 ${
                                paymentType === 'آجل'
                                    ? 'bg-[#C0392B] hover:bg-[#A93226]'
                                    : 'bg-[#2E5A44] hover:bg-[#234533]'
                            }`}
                        >
                            <CheckCircle className="w-4 h-4 flex-shrink-0" />
                            <span className="truncate">
                                {isSaving
                                    ? 'جاري التسجيل...'
                                    : editingOrder
                                        ? `حفظ وتعديل الطلب (${paymentType === 'آجل' ? 'آجل' : 'كاش'})`
                                        : (paymentType === 'آجل' ? 'إتمام الطلب (آجل)' : 'إتمام الطلب (كاش)')
                                }
                            </span>
                            <span className="hidden sm:inline-block text-[10px] font-mono bg-white/20 px-1.5 py-0.5 rounded" dir="ltr">Ctrl+Z</span>
                        </button>

                        {/* Save Pending Cart Button - Hidden when editing an order */}
                        {!editingOrder && (
                            <button
                                onClick={handleSaveCart}
                                disabled={isSaving}
                                className="flex-shrink-0 flex items-center justify-center gap-1.5 py-2.5 px-4 rounded-xl font-bold text-xs transition-all duration-150 active:scale-95 bg-[#FAF9F6] border border-[#D6D4CE] text-[#5C5950] hover:bg-[#EAE8E2] disabled:opacity-60 whitespace-nowrap"
                            >
                                <Pause className={`w-3.5 h-3.5 ${isSaving ? 'animate-spin' : ''}`} />
                                <span>حفظ كسلة معلقة</span>
                                <span className="hidden sm:inline-block text-[10px] font-mono bg-[#EAE8E2] text-[#5C5950] px-1.5 py-0.5 rounded" dir="ltr">Ctrl+X</span>
                            </button>
                        )}

                        {/* Print draft (no deduction / no order saved) */}
                        {!editingOrder && onPrintDraft && (
                            <button
                                type="button"
                                onClick={() => onPrintDraft({
                                    discount: discountAmount,
                                    notes: orderNotes.trim(),
                                })}
                                disabled={isSaving || isPrinting}
                                className="flex-shrink-0 flex items-center justify-center py-2.5 px-3.5 rounded-xl bg-[#EAE8E2] hover:bg-[#D6D4CE] text-[#5C5950] transition-all duration-150 active:scale-95 disabled:opacity-60 cursor-pointer"
                                title="طباعة الفاتورة بدون تسجيل الطلب أو خصم المخزون"
                            >
                                {isPrinting ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Printer className="w-4 h-4" />}
                            </button>
                        )}

                        {/* Full Return Order Button (when editing an existing order) */}
                        {editingOrder && (
                            <button
                                type="button"
                                onClick={onFullReturnPrompt}
                                disabled={isSaving}
                                className="flex-shrink-0 flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-xl font-bold text-xs transition-all duration-150 active:scale-95 bg-[#FFF8F7] border border-[#F5C2C0] text-[#C0392B] hover:bg-[#FDEEEC] disabled:opacity-60 cursor-pointer shadow-sm whitespace-nowrap"
                            >
                                <RotateCcw className="w-3.5 h-3.5" />
                                إرجاع الطلب بالكامل ({editingOrder})
                            </button>
                        )}
                    </div>
                </div>
            )}

            {cashWarning && (
                <div
                    className="fixed inset-0 z-[110] flex items-center justify-center p-4 bg-black/45 backdrop-blur-sm animate-fade-in"
                    onClick={() => {
                        setCashWarning(null)
                        setTimeout(() => cashInputRef.current?.focus(), 0)
                    }}
                    dir="rtl"
                >
                    <div
                        className="bg-white rounded-2xl border-2 border-[#E8A09A] w-full max-w-sm p-6 shadow-2xl relative text-center"
                        onClick={(e) => e.stopPropagation()}
                    >
                        <button
                            type="button"
                            onClick={() => {
                                setCashWarning(null)
                                setTimeout(() => cashInputRef.current?.focus(), 0)
                            }}
                            className="absolute left-4 top-4 p-1.5 rounded-lg hover:bg-[#FAF9F6] text-[#9A978F] hover:text-[#1A2D23] cursor-pointer"
                        >
                            <X className="w-4 h-4" />
                        </button>

                        <div className="w-12 h-12 rounded-full bg-[#FDEEEC] flex items-center justify-center mx-auto mb-3">
                            <AlertTriangle className="w-6 h-6 text-[#C0392B]" />
                        </div>
                        <h3 className="text-base font-bold text-[#922B21] mb-1">المبلغ المدفوع أقل من قيمة الطلب</h3>
                        <p className="text-xs text-[#7C7870] mb-4">
                            في الدفع كاش يجب أن يكون المبلغ المدفوع مساوياً لقيمة الطلب أو أكبر منه.
                        </p>

                        <div className="rounded-xl bg-[#FAF9F6] border border-[#EAE8E2] p-3 mb-5 space-y-1.5 text-sm">
                            <div className="flex items-center justify-between">
                                <span className="text-[#5C5950] font-semibold">قيمة الطلب</span>
                                <span className="font-bold text-[#1A2D23]">{cashWarning.total.toFixed(2)} ج.م</span>
                            </div>
                            <div className="flex items-center justify-between">
                                <span className="text-[#5C5950] font-semibold">المبلغ المدفوع</span>
                                <span className="font-bold text-[#1A2D23]">{cashWarning.paid.toFixed(2)} ج.م</span>
                            </div>
                            <div className="flex items-center justify-between pt-1.5 border-t border-[#EAE8E2]">
                                <span className="text-[#C0392B] font-bold">المبلغ الناقص</span>
                                <span className="font-black text-[#C0392B]">{cashWarning.shortage.toFixed(2)} ج.م</span>
                            </div>
                        </div>

                        <div className="flex gap-2.5">
                            <button
                                type="button"
                                onClick={() => {
                                    setCashWarning(null)
                                    setTimeout(() => cashInputRef.current?.focus(), 0)
                                }}
                                className="flex-1 py-2.5 rounded-xl font-bold text-sm text-white bg-[#C0392B] hover:bg-[#A93226] transition-colors cursor-pointer"
                            >
                                حسناً
                            </button>
                            <button
                                type="button"
                                onClick={() => {
                                    setPaidAmount(String(cashWarning.paid))
                                    setPaymentType('آجل')
                                    setCashWarning(null)
                                }}
                                className="flex-1 py-2.5 rounded-xl font-bold text-sm border border-[#E2E0DA] text-[#5C5950] hover:bg-[#FAF9F6] transition-colors cursor-pointer"
                            >
                                تحويل إلى آجل
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    )
}
