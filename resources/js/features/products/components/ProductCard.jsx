import { Badge } from '../../../shared/components'
import { Edit2, Trash2, Tag, EyeOff } from 'lucide-react'
import { getLogoUrl } from '../../../shared/services/api'

export default function ProductCard({ product, index, onAddToCart, onEdit, onDelete, onHide, onAddOffer }) {
    return (
        <div
            className="rounded-2xl overflow-hidden group transition-all duration-300 hover:shadow-lg text-right cursor-pointer"
            onClick={() => onEdit?.(product)}
            style={{ backgroundColor: '#FFFFFF', border: '1px solid #EAE8E2' }}
            onMouseEnter={e => e.currentTarget.style.borderColor = '#ADCBBB'}
            onMouseLeave={e => e.currentTarget.style.borderColor = '#EAE8E2'}
            dir="rtl"
        >
            {/* Image area */}
            <div className="relative aspect-square overflow-hidden" style={{ backgroundColor: '#F4F3EF' }}>
                <div className="absolute inset-0 flex items-center justify-center">
                    {product.image_url ? (
                        <img
                            src={product.image_url}
                            alt={product.name}
                            className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                        />
                    ) : (
                        <img
                            src="/logo.jpeg"
                            alt={product.name}
                            className="w-full h-full object-contain p-4 bg-white group-hover:scale-105 transition-transform duration-500"
                        />
                    )}
                </div>

                {index !== undefined && (
                    <div className="absolute top-3 left-3 z-10">
                        <span className="px-2 py-0.5 rounded-lg text-xs font-bold bg-[#1A2D23]/80 backdrop-blur-sm text-white shadow-sm font-mono" dir="ltr">
                            #{index + 1}
                        </span>
                    </div>
                )}

                {product.stock <= 5 && product.stock > 0 && (
                    <div className="absolute top-3 right-3">
                        <Badge variant="warning">مخزون منخفض</Badge>
                    </div>
                )}
                {product.stock === 0 && (
                    <div className="absolute top-3 right-3">
                        <Badge variant="danger">نفذت الكمية</Badge>
                    </div>
                )}
            </div>

            {/* Info */}
            <div className="p-4">
                <div className="flex items-center justify-between">
                    <p className="text-xs font-semibold uppercase tracking-wider text-right" style={{ color: '#9A978F' }}>{product.category_name}</p>
                    {index !== undefined && (
                        <span className="text-[11px] font-bold px-1.5 py-0.5 rounded-md bg-[#FAF9F6] border border-[#EAE8E2] text-[#5C5950] font-mono" dir="ltr">
                            #{index + 1}
                        </span>
                    )}
                </div>
                <h3 className="text-xs sm:text-sm font-bold mt-1 transition-colors text-right break-words leading-snug line-clamp-none min-h-[1.5rem]" style={{ color: '#1A2D23' }}>
                    {product.name}
                </h3>

                {/* Price row */}
                <div className="flex items-center justify-between mt-3 flex-row-reverse">
                    <p className="text-lg font-bold" style={{ color: '#1A2D23' }}>{(Number(product.wholesale_price ?? product.price) || 0).toFixed(2)} ج</p>
                    <p className="text-xs font-bold" style={{ color: '#2E5A44' }}>المخزون: {Number(product.stock).toLocaleString('en-US')} {product.unit}</p>
                </div>

                {/* Extra price tiers & min price */}
                {(product.retail_price != null || product.super_wholesale_price != null || product.app_price != null || product.min_price != null) && (
                    <div className="mt-2 flex items-center justify-end gap-1 flex-wrap text-[10px] font-bold">
                        {product.retail_price != null && (
                            <span className="px-1.5 py-0.5 rounded bg-[#EFF6FF] border border-[#BFDBFE] text-[#1D4ED8]">تجزئة: {Number(product.retail_price).toFixed(2)}</span>
                        )}
                        {product.super_wholesale_price != null && (
                            <span className="px-1.5 py-0.5 rounded bg-[#F3E8FF] border border-[#E9D5FF] text-[#6B21A8]">ج.ج: {Number(product.super_wholesale_price).toFixed(2)}</span>
                        )}
                        {product.app_price != null && (
                            <span className="px-1.5 py-0.5 rounded bg-[#EEF4F1] border border-[#ADCBBB] text-[#2E5A44]">تطبيق: {Number(product.app_price).toFixed(2)}</span>
                        )}
                        {product.min_price != null && (
                            <span className="px-1.5 py-0.5 rounded bg-[#FDEEEC] border border-[#F5C2C0] text-[#C0392B]">أدنى: {Number(product.min_price).toFixed(2)}</span>
                        )}
                    </div>
                )}

                {/* Cost price */}
                {product.cost_price > 0 && (
                    <div className="mt-1.5 flex items-center justify-end gap-1">
                        <span className="text-[11px] font-semibold" style={{ color: '#9A978F' }}>سعر التكلفة:</span>
                        <span className="text-[11px] font-bold px-2 py-0.5 rounded-full" style={{ backgroundColor: '#FEF3C7', color: '#92400E' }}>
                            {(Number(product.cost_price) || 0).toFixed(2)} ج
                        </span>
                    </div>
                )}

                {product.number_of_items_in_unit > 1 && (
                    <div className="mt-2 flex items-center justify-end gap-1">
                        <span className="text-[11px] font-semibold text-[#9A978F]">القطع في الوحدة:</span>
                        <span className="text-[11px] font-bold bg-[#EEF4F1] text-[#2E5A44] px-2 py-0.5 rounded-full">{product.number_of_items_in_unit}</span>
                    </div>
                )}

                {/* App Availability Status */}
                <div className="mt-2 flex items-center justify-between text-[11px] font-bold pt-2 border-t border-[#F4F3EF]">
                    <span>تطبيق الموبايل:</span>
                    {product.is_available_on_app ? (
                        <span className="px-2 py-0.5 rounded-full bg-[#EBF5EF] text-[#2E5A44]">
                            متاح {product.max_app_order_quantity ? `(أقصى كمية: ${product.max_app_order_quantity})` : '(كمية مفتوحة)'}
                        </span>
                    ) : (
                        <span className="px-2 py-0.5 rounded-full bg-[#FDEEEC] text-[#922B21]">
                            مخفي من التطبيق
                        </span>
                    )}
                </div>

                {/* Actions */}
                <div className="flex items-center justify-end gap-2 mt-3 pt-3 border-t border-[#FAF9F6]">
                    <button
                        onClick={(e) => { e.stopPropagation(); onAddOffer?.(product); }}
                        className="flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-bold transition-all hover:shadow-sm active:scale-95"
                        style={{ backgroundColor: '#EBF5EF', color: '#2E5A44', border: '1px solid #ADCBBB' }}
                        title="إضافة عرض على هذا المنتج"
                    >
                        <Tag className="w-3.5 h-3.5" />
                        <span>عرض</span>
                    </button>
                    <button
                        onClick={(e) => { e.stopPropagation(); onEdit?.(product); }}
                        className="p-1.5 rounded-lg hover:bg-[#FAF9F6] text-[#7C7870] hover:text-[#2E5A44] transition-colors"
                        title="تعديل"
                    >
                        <Edit2 className="w-4 h-4" />
                    </button>
                    <button
                        onClick={(e) => { e.stopPropagation(); onHide?.(product); }}
                        className="p-1.5 rounded-lg hover:bg-amber-50 text-[#7C7870] hover:text-amber-700 transition-colors"
                        title="إخفاء المنتج"
                    >
                        <EyeOff className="w-4 h-4" />
                    </button>
                    <button
                        onClick={(e) => { e.stopPropagation(); onDelete?.(product); }}
                        className="p-1.5 rounded-lg hover:bg-[#FAF9F6] text-[#7C7870] hover:text-[#C0392B] transition-colors"
                        title="حذف"
                    >
                        <Trash2 className="w-4 h-4" />
                    </button>
                </div>
            </div>
        </div>
    )
}
