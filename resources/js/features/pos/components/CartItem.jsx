import { useState, useEffect, useRef, useCallback } from 'react'
import { Minus, Plus, Trash2 } from 'lucide-react'

export default function CartItem({
    index,
    totalItems = 1,
    item,
    lastCustomerPriceInfo = null,
    onIncrement,
    onDecrement,
    onQuantityChange,
    onRemove,
    onPriceChange,
    onQtyEnter,
    onReturnToProducts,
    qtyInputRef,
    openPriceRef,
    onMoveRow,
}) {
    const canMoveUp = index > 1
    const canMoveDown = index < totalItems
    const [isEditing, setIsEditing] = useState(false)
    const [tempPrice, setTempPrice] = useState(item.price)
    const [tempQty, setTempQty] = useState(item.quantity)
    const rowRef = useRef(null)
    const priceInputRef = useRef(null)
    const localQtyRef = useRef(null)
    const skipPriceBlurRef = useRef(false)
    const skipQtyBlurRef = useRef(false)

    useEffect(() => {
        setTempQty(item.quantity)
    }, [item.quantity])

    useEffect(() => {
        setTempPrice(item.price)
    }, [item.price])

    const openPriceEditor = useCallback(() => {
        setTempPrice(item.price)
        setIsEditing(true)
        rowRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' })
        requestAnimationFrame(() => {
            priceInputRef.current?.focus()
            priceInputRef.current?.select?.()
        })
    }, [item.price])

    useEffect(() => {
        openPriceRef?.(openPriceEditor)
        return () => openPriceRef?.(null)
    }, [openPriceRef, openPriceEditor])

    const minPrice = item.min_price !== null && item.min_price !== undefined ? parseFloat(item.min_price) : null
    const isBelowMin = minPrice !== null && parseFloat(item.price) < minPrice

    const lastCustomerPrice = lastCustomerPriceInfo?.price != null ? parseFloat(lastCustomerPriceInfo.price) : null

    const priceOptions = [
        { key: 'wholesale', label: 'جملة', value: item.wholesale_price ?? item.price },
        ...(item.super_wholesale_price != null ? [{ key: 'super_wholesale', label: 'ج.ج', value: item.super_wholesale_price }] : []),
        ...(item.retail_price != null ? [{ key: 'retail', label: 'تجزئة', value: item.retail_price }] : []),
        ...(lastCustomerPrice !== null ? [{ key: 'last_customer', label: 'آخر بيع', value: lastCustomerPrice, meta: lastCustomerPriceInfo }] : []),
    ]

    const activeTierBadge = (() => {
        const curr = parseFloat(item.price)
        if (item.retail_price != null && Math.abs(curr - parseFloat(item.retail_price)) < 0.001 && Math.abs(curr - parseFloat(item.wholesale_price ?? item.price)) >= 0.001) {
            return { label: 'تجزئة', cls: 'bg-[#EFF6FF] text-[#1D4ED8]' }
        }
        if (item.super_wholesale_price != null && Math.abs(curr - parseFloat(item.super_wholesale_price)) < 0.001 && Math.abs(curr - parseFloat(item.wholesale_price ?? item.price)) >= 0.001) {
            return { label: 'ج.ج', cls: 'bg-[#F3E8FF] text-[#6B21A8]' }
        }
        return null
    })()

    const handleSave = () => {
        setIsEditing(false)
        const parsed = parseFloat(tempPrice)
        if (isNaN(parsed) || parsed < 0) {
            setTempPrice(item.price)
            return
        }
        const ok = onPriceChange(item.id, parsed)
        if (ok === false) {
            setTempPrice(item.price)
        }
    }

    const handlePriceBlur = () => {
        if (skipPriceBlurRef.current) {
            skipPriceBlurRef.current = false
            return
        }
        handleSave()
    }

    const stepPrice = (delta) => {
        const current = parseFloat(tempPrice)
        const base = isNaN(current) ? parseFloat(item.price) : current
        const nextVal = Math.max(0, parseFloat((base + delta).toFixed(2)))
        const ok = onPriceChange(item.id, nextVal)
        if (ok !== false) {
            setTempPrice(String(nextVal))
        }
    }

    const handleSelectTierPrice = (val) => {
        skipPriceBlurRef.current = true
        const parsed = parseFloat(val)
        const ok = onPriceChange(item.id, parsed)
        if (ok !== false) {
            setTempPrice(parsed)
        } else {
            setTempPrice(item.price)
        }
        setIsEditing(false)
    }

    const handleQtyChange = (e) => {
        const valStr = e.target.value
        setTempQty(valStr)
        const val = parseFloat(valStr)
        if (!isNaN(val) && val > 0) onQuantityChange(item.id, val)
    }

    const commitQty = () => {
        const val = parseFloat(tempQty)
        if (isNaN(val) || val <= 0) onRemove(item.id)
        else onQuantityChange(item.id, val)
    }

    const handleQtyBlur = () => {
        if (skipQtyBlurRef.current) {
            skipQtyBlurRef.current = false
            return
        }
        commitQty()
    }

    return (
        <tr
            ref={rowRef}
            tabIndex={-1}
            onClick={(e) => {
                if (e.target.closest('button, input')) return
                openPriceEditor()
            }}
            onKeyDown={(e) => {
                if (e.target !== rowRef.current) return
                if (e.ctrlKey && e.key === 'ArrowUp') {
                    e.preventDefault()
                    if (canMoveUp) onMoveRow?.(-1, 'price')
                } else if (e.ctrlKey && e.key === 'ArrowDown') {
                    e.preventDefault()
                    if (canMoveDown) onMoveRow?.(1, 'price')
                }
            }}
            className={`hover:bg-[#FAF9F6] focus:outline-2 focus:-outline-offset-2 focus:outline-[#2E5A44] focus:bg-[#E6F1EB] focus-within:bg-[#E6F1EB] focus-within:outline focus-within:outline-2 focus-within:-outline-offset-2 focus-within:outline-[#2E5A44] transition-colors group border-b border-[#F0EEE8] last:border-0 scroll-mt-10 cursor-pointer ${
                isEditing ? 'bg-[#E6F1EB] outline outline-2 -outline-offset-2 outline-[#2E5A44]' : ''
            }`}
            dir="rtl"
        >
            <td className="px-1.5 py-0.5 text-center text-xs font-bold text-[#9A978F]">
                {index}
            </td>
            
            <td className="px-1.5 py-0.5">
                <div className="flex items-center gap-1 flex-wrap">
                    <p className="text-sm font-bold text-[#1A2D23] leading-tight max-w-[140px] truncate" title={item.name}>{item.name}</p>
                    {item.unit && (
                        <span className="text-[9px] font-bold bg-[#D5E6DC] text-[#2E5A44] px-1 py-0 rounded-full leading-tight flex-shrink-0">
                            {item.unit}
                        </span>
                    )}
                </div>
            </td>

            <td className="px-1.5 py-0.5 text-center">
                {isEditing ? (
                    <div className="flex flex-col items-center gap-1">
                        <div className="flex items-center justify-center gap-1">
                            <input
                                ref={priceInputRef}
                                type="number"
                                value={tempPrice}
                                onChange={(e) => setTempPrice(e.target.value)}
                                onFocus={(e) => e.target.select()}
                                onBlur={handlePriceBlur}
                                onKeyDown={(e) => {
                                    if (e.ctrlKey && e.key === 'ArrowUp') {
                                        e.preventDefault()
                                        if (canMoveUp) {
                                            skipPriceBlurRef.current = true
                                            handleSave()
                                            onMoveRow?.(-1, 'price')
                                        }
                                    } else if (e.ctrlKey && e.key === 'ArrowDown') {
                                        e.preventDefault()
                                        if (canMoveDown) {
                                            skipPriceBlurRef.current = true
                                            handleSave()
                                            onMoveRow?.(1, 'price')
                                        }
                                    } else if (e.key === 'ArrowUp') {
                                        e.preventDefault()
                                        stepPrice(1)
                                    } else if (e.key === 'ArrowDown') {
                                        e.preventDefault()
                                        stepPrice(-1)
                                    } else if (e.key === 'ArrowLeft') {
                                        e.preventDefault()
                                        skipPriceBlurRef.current = true
                                        handleSave()
                                        requestAnimationFrame(() => {
                                            localQtyRef.current?.focus()
                                            localQtyRef.current?.select?.()
                                        })
                                    } else if (e.key === 'ArrowRight') {
                                        e.preventDefault()
                                        skipPriceBlurRef.current = true
                                        handleSave()
                                        onReturnToProducts?.()
                                    } else if (e.key === 'Escape') {
                                        e.preventDefault()
                                        skipPriceBlurRef.current = true
                                        setTempPrice(item.price)
                                        setIsEditing(false)
                                        onReturnToProducts?.()
                                    } else if (e.key === 'Enter') {
                                        e.preventDefault()
                                        skipPriceBlurRef.current = true
                                        handleSave()
                                        onQtyEnter?.()
                                    }
                                }}
                                onWheel={(e) => e.target.blur()}
                                autoFocus
                                className="w-16 px-1 py-0.5 text-center text-xs font-bold text-[#1A2D23] bg-white rounded border border-[#2E5A44] focus:ring-2 focus:ring-[#2E5A44]/40 focus:outline-none [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                                min={minPrice !== null ? minPrice : 0}
                                step="0.01"
                            />
                            <span className="text-xs text-[#9A978F]">ج</span>
                        </div>
                        {priceOptions.length > 1 && (
                            <div className="flex flex-wrap items-center justify-center gap-1">
                                {priceOptions.map(opt => {
                                    const isSelected = Math.abs(parseFloat(item.price) - parseFloat(opt.value)) < 0.001
                                    const isLastCustomer = opt.key === 'last_customer'
                                    const tooltip = isLastCustomer && opt.meta
                                        ? `آخر سعر بيع للعميل (${opt.meta.order_code}${opt.meta.sold_at ? ' - ' + opt.meta.sold_at : ''})`
                                        : undefined
                                    return (
                                        <button
                                            key={opt.key}
                                            type="button"
                                            title={tooltip}
                                            onMouseDown={(e) => {
                                                e.preventDefault()
                                                handleSelectTierPrice(opt.value)
                                            }}
                                            className={`px-1.5 py-0.5 rounded text-[10px] font-bold border transition-colors cursor-pointer whitespace-nowrap ${
                                                isSelected
                                                    ? 'bg-[#2E5A44] text-white border-[#2E5A44]'
                                                    : isLastCustomer
                                                        ? 'bg-amber-50 text-amber-800 border-amber-200 hover:border-amber-400'
                                                        : 'bg-[#FAF9F6] text-[#5C5950] border-[#E2E0DA] hover:border-[#2E5A44]'
                                            }`}
                                        >
                                            {opt.label}: {parseFloat(opt.value).toFixed(2)}
                                        </button>
                                    )
                                })}
                            </div>
                        )}
                    </div>
                ) : (
                    <div className="inline-flex flex-col items-center">
                        <button
                            type="button"
                            onClick={() => { setTempPrice(item.price); setIsEditing(true) }}
                            className={`inline-flex flex-col items-center text-xs hover:underline cursor-pointer ${
                                isBelowMin ? 'text-[#C0392B] font-bold' : 'text-[#5C5950] hover:text-[#2E5A44]'
                            }`}
                            title="تعديل السعر أو اختيار فئة سعر"
                        >
                            <span>{parseFloat(item.price).toFixed(2)} ج</span>
                            {activeTierBadge && (
                                <span className={`text-[9px] font-bold px-1 rounded ${activeTierBadge.cls}`}>
                                    {activeTierBadge.label}
                                </span>
                            )}
                            {isBelowMin && (
                                <span className="text-[9px] font-bold text-[#C0392B] bg-[#FDEEEC] px-1 rounded">
                                    أقل من {minPrice.toFixed(2)}
                                </span>
                            )}
                        </button>
                        {lastCustomerPrice !== null && (
                            <button
                                type="button"
                                onClick={(e) => {
                                    e.stopPropagation()
                                    onPriceChange(item.id, lastCustomerPrice)
                                }}
                                className={`mt-0.5 text-[9px] font-bold px-1.5 py-0.2 rounded border transition-colors cursor-pointer whitespace-nowrap ${
                                    Math.abs(parseFloat(item.price) - lastCustomerPrice) < 0.001
                                        ? 'bg-[#2E5A44] text-white border-[#2E5A44]'
                                        : 'bg-amber-50 text-amber-800 border-amber-200 hover:bg-amber-100'
                                }`}
                                title={`آخر سعر بيع للعميل (${lastCustomerPriceInfo.order_code}${lastCustomerPriceInfo.sold_at ? ' - ' + lastCustomerPriceInfo.sold_at : ''}) - اضغط للتطبيق`}
                            >
                                آخر بيع: {lastCustomerPrice.toFixed(2)}
                            </button>
                        )}
                    </div>
                )}
            </td>

            <td className="px-1.5 py-0.5">
                <div className="flex items-center justify-center gap-1">
                    <button
                        onClick={() => onDecrement(item.id)}
                        className="w-5 h-5 rounded bg-[#EAE8E2] hover:bg-[#D6D4CE] flex items-center justify-center transition-colors"
                    >
                        <Minus className="w-3 h-3 text-[#5C5950]" />
                    </button>
                    <input
                        ref={(el) => {
                            localQtyRef.current = el
                            qtyInputRef?.(el)
                        }}
                        type="number"
                        value={tempQty}
                        onChange={handleQtyChange}
                        onFocus={(e) => e.target.select()}
                        onBlur={handleQtyBlur}
                        onKeyDown={(e) => {
                            if (e.ctrlKey && e.key === 'ArrowUp') {
                                e.preventDefault()
                                if (canMoveUp) {
                                    skipQtyBlurRef.current = true
                                    commitQty()
                                    onMoveRow?.(-1, 'qty')
                                }
                            } else if (e.ctrlKey && e.key === 'ArrowDown') {
                                e.preventDefault()
                                if (canMoveDown) {
                                    skipQtyBlurRef.current = true
                                    commitQty()
                                    onMoveRow?.(1, 'qty')
                                }
                            } else if (e.key === 'ArrowRight') {
                                e.preventDefault()
                                skipQtyBlurRef.current = true
                                commitQty()
                                openPriceEditor()
                            } else if (e.key === 'Enter') {
                                e.preventDefault()
                                skipQtyBlurRef.current = true
                                commitQty()
                                onQtyEnter?.()
                            } else if (e.key === 'Escape') {
                                e.preventDefault()
                                skipQtyBlurRef.current = true
                                commitQty()
                                onReturnToProducts?.()
                            }
                        }}
                        onWheel={(e) => e.target.blur()}
                        className="w-12 text-center text-xs font-bold text-[#1A2D23] bg-transparent rounded border border-transparent hover:border-[#E2E0DA] focus:bg-white focus:border-[#2E5A44] focus:ring-2 focus:ring-[#2E5A44]/40 focus:outline-none [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                        step="any" min="0"
                    />
                    <button
                        onClick={() => onIncrement(item.id)}
                        className="w-5 h-5 rounded bg-[#D5E6DC] hover:bg-[#B9D8C6] flex items-center justify-center transition-colors"
                    >
                        <Plus className="w-3 h-3 text-[#2E5A44]" />
                    </button>
                </div>
            </td>

            <td className="px-1.5 py-0.5">
                <div className="flex items-center justify-end gap-1.5">
                    <span className="text-sm font-bold text-[#1A2D23] text-left tabular-nums">
                        {(item.price * item.quantity).toFixed(2)} ج
                    </span>
                    <button
                        onClick={() => onRemove(item.id)}
                        className="p-1 rounded opacity-0 group-hover:opacity-100 hover:bg-[#FDEEEC] transition-all flex-shrink-0"
                        title="حذف"
                    >
                        <Trash2 className="w-3.5 h-3.5 text-[#C0392B]" />
                    </button>
                </div>
            </td>
        </tr>
    )
}
