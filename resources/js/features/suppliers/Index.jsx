import { useState, useEffect, useRef, useCallback } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { router } from '@inertiajs/react'
import AppLayout from '../../shared/layouts/AppLayout'
import { SearchInput, showConfirm } from '../../shared/components'
import {
    Plus, Phone, MapPin, Trash2, Edit2, X,
    ShoppingCart, Eye, User, Truck, ClipboardCheck
} from 'lucide-react'
import api from '../../shared/services/api'

export default function SuppliersIndex({ suppliers: initialSuppliers, filters: initialFilters = {} }) {
    const queryClient = useQueryClient()
    const [alert, setAlert] = useState(null)
    const [search, setSearch] = useState(initialFilters?.search || '')
    const [isAddOpen, setIsAddOpen] = useState(false)
    const [editingSupplier, setEditingSupplier] = useState(null)

    const [formData, setFormData] = useState({
        name: '',
        contact_name: '',
        phone: '',
        address: '',
    })
    const [formErrors, setFormErrors] = useState({})

    // Infinite scroll page state
    const [page, setPage] = useState(1)
    const [allSuppliers, setAllSuppliers] = useState(() => {
        if (initialSuppliers?.data) return initialSuppliers.data
        if (Array.isArray(initialSuppliers)) return initialSuppliers
        return []
    })
    const [hasMore, setHasMore] = useState(() => initialSuppliers?.next_page_url != null || initialSuppliers?.next_page != null)
    const [isLoadingMore, setIsLoadingMore] = useState(false)
    const loadMoreRef = useRef(null)

    // Reset pagination when search changes
    useEffect(() => {
        setAllSuppliers([])
        setHasMore(true)
        setPage(1)
    }, [search])

    const fetchSuppliers = useCallback(async (pageNum) => {
        const res = await api.get('/suppliers', {
            params: {
                search: search || undefined,
                page: pageNum,
            }
        })
        return res.data
    }, [search])

    // React Query: Fetch first page
    const { data: suppliersData, isLoading: isSuppliersLoading } = useQuery({
        queryKey: ['suppliers', search],
        queryFn: async () => fetchSuppliers(1),
        placeholderData: !search && initialSuppliers ? { suppliers: initialSuppliers } : undefined,
        staleTime: 0,
    })

    // Seed allSuppliers on first page
    useEffect(() => {
        if (!suppliersData) return
        const data = suppliersData.suppliers?.data || suppliersData?.data || []
        setAllSuppliers(data)
        setHasMore(!!(suppliersData.suppliers?.next_page_url || suppliersData.suppliers?.next_page))
        setPage(1)
    }, [suppliersData])

    // Infinite scroll observer
    useEffect(() => {
        if (!loadMoreRef.current) return
        const observer = new IntersectionObserver(
            (entries) => {
                if (entries[0].isIntersecting && hasMore && !isLoadingMore && !isSuppliersLoading) {
                    const nextPage = page + 1
                    setIsLoadingMore(true)
                    fetchSuppliers(nextPage).then(res => {
                        const more = res.suppliers?.data || res.data || []
                        setAllSuppliers(prev => {
                            const existingIds = new Set(prev.map(s => s.id))
                            return [...prev, ...more.filter(s => !existingIds.has(s.id))]
                        })
                        setHasMore(!!(res.suppliers?.next_page_url || res.suppliers?.next_page))
                        setPage(nextPage)
                        setIsLoadingMore(false)
                    }).catch(() => setIsLoadingMore(false))
                }
            },
            { threshold: 0.1 }
        )
        observer.observe(loadMoreRef.current)
        return () => observer.disconnect()
    }, [hasMore, isLoadingMore, isSuppliersLoading, page, fetchSuppliers])

    const loadedSuppliers = allSuppliers

    // Add Supplier Mutation
    const addMutation = useMutation({
        mutationFn: async (payload) => {
            const res = await api.post('/suppliers', payload)
            return res.data
        },
        onSuccess: (data) => {
            setAlert({ type: 'success', message: data.message || 'تم إضافة المورد بنجاح!' })
            setIsAddOpen(false)
            setFormData({ name: '', contact_name: '', phone: '', address: '' })
            setFormErrors({})
            queryClient.invalidateQueries({ queryKey: ['suppliers'] })
        },
        onError: (err) => {
            const errData = err.response?.data
            if (errData?.errors) {
                setFormErrors(errData.errors)
            } else {
                setAlert({ type: 'error', message: errData?.message || 'حدث خطأ أثناء إضافة المورد' })
            }
        }
    })

    // Update Supplier Mutation
    const updateMutation = useMutation({
        mutationFn: async ({ id, payload }) => {
            const res = await api.put(`/suppliers/${id}`, payload)
            return res.data
        },
        onSuccess: (data) => {
            setAlert({ type: 'success', message: data.message || 'تم تحديث بيانات المورد بنجاح!' })
            setEditingSupplier(null)
            setFormData({ name: '', contact_name: '', phone: '', address: '' })
            setFormErrors({})
            queryClient.invalidateQueries({ queryKey: ['suppliers'] })
        },
        onError: (err) => {
            const errData = err.response?.data
            if (errData?.errors) {
                setFormErrors(errData.errors)
            } else {
                setAlert({ type: 'error', message: errData?.message || 'حدث خطأ أثناء تحديث المورد' })
            }
        }
    })

    // Delete Supplier Mutation
    const deleteMutation = useMutation({
        mutationFn: async (id) => {
            const res = await api.delete(`/suppliers/${id}`)
            return res.data
        },
        onSuccess: (data, id) => {
            setAlert({ type: 'success', message: data.message || 'تم حذف المورد بنجاح!' })
            setAllSuppliers(prev => prev.filter(s => s.id !== id))
            queryClient.invalidateQueries({ queryKey: ['suppliers'] })
        },
        onError: (err) => {
            setAlert({ type: 'error', message: err.response?.data?.message || 'حدث خطأ أثناء حذف المورد' })
        }
    })

    const openAddModal = () => {
        setFormErrors({})
        setFormData({ name: '', contact_name: '', phone: '', address: '' })
        setIsAddOpen(true)
    }

    const openEditModal = (sup) => {
        setFormErrors({})
        setEditingSupplier(sup)
        setFormData({
            name: sup.name || '',
            contact_name: (sup.contact_name === '—' || !sup.contact_name) ? '' : sup.contact_name,
            phone: (sup.phone === '—' || !sup.phone) ? '' : sup.phone,
            address: (sup.address === '—' || !sup.address) ? '' : sup.address,
        })
    }

    const handleAddSubmit = (e) => {
        e.preventDefault()
        setFormErrors({})
        if (!formData.name.trim()) return
        addMutation.mutate(formData)
    }

    const handleUpdateSubmit = (e) => {
        e.preventDefault()
        setFormErrors({})
        if (!formData.name.trim()) return
        updateMutation.mutate({ id: editingSupplier.id, payload: formData })
    }

    const handleDelete = async (id) => {
        const ok = await showConfirm({
            title: 'حذف المورد',
            message: 'هل أنت متأكد من حذف بيانات هذا المورد؟ لا يمكن التراجع عن هذا الإجراء.',
            confirmLabel: 'حذف',
        })
        if (ok) {
            deleteMutation.mutate(id)
        }
    }

    return (
        <AppLayout title="إدارة الموردين" subtitle={`${loadedSuppliers.length} مورد مسجل بالنظام`}>
            <div className="space-y-5" dir="rtl">
                {/* Status/Flash Alerts */}
                {alert && (
                    <div
                        className="p-4 rounded-xl text-sm font-semibold text-center border transition-all animate-fade-in relative flex items-center justify-between gap-4"
                        style={{
                            backgroundColor: alert.type === 'success' ? '#EBF5EF' : '#FDEEEC',
                            borderColor: alert.type === 'success' ? '#ADCBBB' : '#E8A09A',
                            color: alert.type === 'success' ? '#2E5A44' : '#922B21'
                        }}
                    >
                        <span className="flex-1 text-right">{alert.message}</span>
                        <button
                            onClick={() => setAlert(null)}
                            className="opacity-70 hover:opacity-100 transition-opacity"
                        >
                            <X className="w-4 h-4" />
                        </button>
                    </div>
                )}

                {/* Toolbar */}
                <div className="bg-white rounded-2xl p-4 sm:p-5 border border-[#EAE8E2] flex flex-col md:flex-row items-center justify-between gap-4">
                    <div className="flex flex-col sm:flex-row items-center gap-3 w-full md:w-auto">
                        <SearchInput
                            placeholder="البحث عن الموردين..."
                            value={search}
                            onChange={(e) => setSearch(e.target.value)}
                            className="w-full sm:w-80"
                        />
                    </div>
                    <div className="flex items-center gap-3 w-full md:w-auto flex-wrap sm:flex-nowrap">
                        <button
                            onClick={() => router.visit('/suppliers-orders')}
                            className="flex-1 sm:flex-initial px-5 py-2.5 rounded-xl font-bold text-sm border border-[#2E5A44] text-[#2E5A44] transition-all hover:bg-[#EEF4F1] active:scale-95 flex items-center justify-center gap-2"
                        >
                            <ClipboardCheck className="w-4.5 h-4.5" />
                            طلبات الموردين
                        </button>
                        <button
                            onClick={() => router.visit('/suppliers/receive')}
                            className="flex-1 sm:flex-initial px-5 py-2.5 rounded-xl font-bold text-sm border border-[#2E5A44] text-[#2E5A44] transition-all hover:bg-[#EEF4F1] active:scale-95 flex items-center justify-center gap-2"
                        >
                            <ShoppingCart className="w-4.5 h-4.5" />
                            استلام بضاعة
                        </button>
                        <button
                            onClick={openAddModal}
                            className="flex-1 sm:flex-initial px-5 py-2.5 rounded-xl font-bold text-sm text-white transition-all hover:opacity-95 active:scale-95 flex items-center justify-center gap-2"
                            style={{ backgroundColor: '#2E5A44' }}
                        >
                            <Plus className="w-4.5 h-4.5" />
                            إضافة مورد
                        </button>
                    </div>
                </div>

                {/* Cards Grid */}
                {isSuppliersLoading && loadedSuppliers.length === 0 ? (
                    <div className="bg-white rounded-2xl border border-[#EAE8E2] p-12 text-center text-[#7C7870]">
                        <div className="flex justify-center items-center gap-2">
                            <div className="w-5 h-5 border-2 border-[#2E5A44] border-t-transparent rounded-full animate-spin" />
                            <span className="font-bold text-sm">جاري تحميل الموردين...</span>
                        </div>
                    </div>
                ) : loadedSuppliers.length === 0 ? (
                    <div className="bg-white rounded-2xl border border-[#EAE8E2] p-12 text-center text-[#7C7870]">
                        <Truck className="w-10 h-10 mx-auto mb-3 text-[#B8B5AE]" />
                        <p className="font-bold">لا يوجد موردون مطابقون للبحث أو مسجلون بالنظام حالياً.</p>
                    </div>
                ) : (
                    <>
                        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4 sm:gap-5">
                            {loadedSuppliers.map((sup, i) => (
                                <div
                                    key={sup.id}
                                    className="rounded-2xl p-5 transition-all duration-300 animate-fade-in hover:shadow-md text-right relative flex flex-col justify-between"
                                    style={{
                                        backgroundColor: '#FFFFFF',
                                        border: '1px solid #EAE8E2',
                                        animationDelay: `${i * 40}ms`,
                                    }}
                                    onMouseEnter={e => e.currentTarget.style.borderColor = '#ADCBBB'}
                                    onMouseLeave={e => e.currentTarget.style.borderColor = '#EAE8E2'}
                                >
                                    <div>
                                        {/* Header */}
                                        <div className="flex items-start justify-between mb-4 flex-row-reverse">
                                            <div className="flex items-center gap-3">
                                                <div
                                                    className="w-12 h-12 rounded-full flex items-center justify-center text-white text-lg font-bold shadow-sm flex-shrink-0"
                                                    style={{ background: 'linear-gradient(135deg, #559476, #2E5A44)' }}
                                                >
                                                    {(sup.name || 'م').charAt(0)}
                                                </div>
                                                <div className="text-right">
                                                    <h3 className="text-sm font-bold" style={{ color: '#1A2D23' }}>{sup.name || 'مورد'}</h3>
                                                    <p className="text-xs" style={{ color: '#B8B5AE' }}>
                                                        {sup.date && sup.date !== '—' ? `مورد منذ ${sup.date}` : 'جهة توريد'}
                                                    </p>
                                                </div>
                                            </div>
                                        </div>

                                        {/* Supplier Details */}
                                        {((sup.contact_name && sup.contact_name !== '—') || (sup.address && sup.address !== '—')) && (
                                            <div className="bg-[#FAF9F6] p-3 rounded-xl mb-4 space-y-2 text-sm text-[#7C7870]">
                                                {sup.contact_name && sup.contact_name !== '—' && (
                                                    <div className="flex items-center gap-2">
                                                        <User className="w-4 h-4 text-[#2E5A44] flex-shrink-0" />
                                                        <span className="font-bold text-[#1A2D23]">{sup.contact_name}</span>
                                                    </div>
                                                )}
                                                {sup.address && sup.address !== '—' && (
                                                    <div className="flex items-center gap-2">
                                                        <MapPin className="w-3.5 h-3.5 flex-shrink-0" />
                                                        <span className="truncate">{sup.address}</span>
                                                    </div>
                                                )}
                                            </div>
                                        )}

                                        {/* Contact */}
                                        <div className="space-y-2 mb-4 text-right px-1">
                                            {sup.phone && sup.phone !== '—' && (
                                                <div className="flex items-center gap-2 justify-start">
                                                    <Phone className="w-3.5 h-3.5 flex-shrink-0 text-[#9A978F]" />
                                                    <span className="text-sm" style={{ color: '#7C7870' }} dir="ltr">{sup.phone}</span>
                                                </div>
                                            )}
                                        </div>
                                    </div>

                                    {/* Action Buttons */}
                                    <div className="flex items-center justify-end gap-2 pt-3 border-t border-[#EAE8E2]">
                                        <button
                                            onClick={() => router.visit(`/suppliers/${sup.id}/orders`)}
                                            className="p-2 rounded-xl bg-[#EEF4F1] text-[#2E5A44] hover:bg-[#ADCBBB] transition-all flex items-center justify-center"
                                            title="عرض الطلبات الواردة"
                                        >
                                            <Eye className="w-4 h-4" />
                                        </button>
                                        <button
                                            onClick={() => router.visit(`/suppliers/${sup.id}/receive`)}
                                            className="px-3 py-2 rounded-xl bg-[#EEF4F1] text-[#2E5A44] hover:bg-[#ADCBBB] transition-all flex items-center justify-center gap-1.5 text-xs font-bold"
                                            title="تسجيل طلب وارد"
                                        >
                                            <ShoppingCart className="w-4 h-4" />
                                            <span>استلام بضاعة</span>
                                        </button>
                                        <button
                                            onClick={() => openEditModal(sup)}
                                            className="p-2 rounded-xl bg-[#FAF9F6] text-[#7C7870] hover:text-[#2E5A44] transition-all hover:bg-[#EEF4F1] flex items-center justify-center"
                                            title="تعديل"
                                        >
                                            <Edit2 className="w-4 h-4" />
                                        </button>
                                        <button
                                            onClick={() => handleDelete(sup.id)}
                                            className="p-2 rounded-xl bg-[#FAF9F6] text-[#7C7870] hover:text-[#C0392B] transition-all hover:bg-[#FDEEEC] flex items-center justify-center"
                                            title="حذف"
                                        >
                                            <Trash2 className="w-4 h-4" />
                                        </button>
                                    </div>
                                </div>
                            ))}
                        </div>

                        {/* Infinite Scroll Sentinel */}
                        <div ref={loadMoreRef} className="py-6 flex justify-center">
                            {(isLoadingMore || (isSuppliersLoading && loadedSuppliers.length > 0)) && (
                                <div className="flex items-center gap-2 px-4 py-2 rounded-full bg-white border border-[#EAE8E2] shadow-sm">
                                    <div className="w-4 h-4 border-2 border-[#2E5A44] border-t-transparent rounded-full animate-spin"></div>
                                    <span className="text-xs font-bold text-[#5C5950]">جاري تحميل المزيد...</span>
                                </div>
                            )}
                            {!hasMore && loadedSuppliers.length > 0 && (
                                <span className="text-xs font-bold text-[#9A978F]">تم تحميل جميع الموردين</span>
                            )}
                        </div>
                    </>
                )}

                {/* Add / Edit Supplier Modal */}
                {(isAddOpen || editingSupplier) && (
                    <SupplierFormModal
                        title={editingSupplier ? 'تعديل بيانات المورد' : 'إضافة مورد جديد'}
                        submitLabel={editingSupplier ? 'حفظ التغييرات' : 'حفظ المورد'}
                        formData={formData}
                        setFormData={setFormData}
                        formErrors={formErrors}
                        isSubmitting={editingSupplier ? updateMutation.isPending : addMutation.isPending}
                        onClose={() => {
                            setIsAddOpen(false)
                            setEditingSupplier(null)
                        }}
                        onSubmit={editingSupplier ? handleUpdateSubmit : handleAddSubmit}
                    />
                )}
            </div>
        </AppLayout>
    )
}

function SupplierFormModal({
    title,
    submitLabel,
    formData,
    setFormData,
    formErrors,
    isSubmitting,
    onClose,
    onSubmit,
}) {
    return (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4 z-50 animate-fade-in" onClick={e => e.target === e.currentTarget && onClose()}>
            <div className="bg-white rounded-2xl w-full max-w-lg overflow-hidden border border-[#EAE8E2] shadow-2xl">
                <div className="px-6 py-4 border-b border-[#FAF9F6] flex items-center justify-between bg-[#FAF9F6]">
                    <h3 className="font-bold text-lg text-[#1A2D23]">{title}</h3>
                    <button onClick={onClose} className="p-1 rounded-lg hover:bg-white transition-colors">
                        <X className="w-5 h-5 text-[#9A978F]" />
                    </button>
                </div>
                <form onSubmit={onSubmit} className="p-6 space-y-4">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <div className="space-y-1 text-right">
                            <label className="text-xs font-bold text-[#7C7870]">اسم المورد / الشركة *</label>
                            <input
                                type="text"
                                placeholder="اسم الشركة أو المورد"
                                value={formData.name}
                                onChange={e => setFormData({ ...formData, name: e.target.value })}
                                className="w-full px-3 py-2 border border-[#EAE8E2] rounded-xl text-sm focus:outline-none focus:border-[#2E5A44]"
                                required
                            />
                            {formErrors.name && <p className="text-xs text-red-500">{formErrors.name}</p>}
                        </div>
                        <div className="space-y-1 text-right">
                            <label className="text-xs font-bold text-[#7C7870]">المسؤول عن التوريد</label>
                            <input
                                type="text"
                                placeholder="الاسم الكامل"
                                value={formData.contact_name}
                                onChange={e => setFormData({ ...formData, contact_name: e.target.value })}
                                className="w-full px-3 py-2 border border-[#EAE8E2] rounded-xl text-sm focus:outline-none focus:border-[#2E5A44]"
                            />
                            {formErrors.contact_name && <p className="text-xs text-red-500">{formErrors.contact_name}</p>}
                        </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <div className="space-y-1 text-right">
                            <label className="text-xs font-bold text-[#7C7870]">رقم الهاتف</label>
                            <input
                                type="text"
                                placeholder="0100xxxxxxx"
                                value={formData.phone}
                                onChange={e => setFormData({ ...formData, phone: e.target.value })}
                                className="w-full px-3 py-2 border border-[#EAE8E2] rounded-xl text-sm focus:outline-none focus:border-[#2E5A44]"
                            />
                            {formErrors.phone && <p className="text-xs text-red-500">{formErrors.phone}</p>}
                        </div>
                        <div className="space-y-1 text-right">
                            <label className="text-xs font-bold text-[#7C7870]">العنوان</label>
                            <input
                                type="text"
                                placeholder="المنطقة، المدينة"
                                value={formData.address}
                                onChange={e => setFormData({ ...formData, address: e.target.value })}
                                className="w-full px-3 py-2 border border-[#EAE8E2] rounded-xl text-sm focus:outline-none focus:border-[#2E5A44]"
                            />
                            {formErrors.address && <p className="text-xs text-red-500">{formErrors.address}</p>}
                        </div>
                    </div>

                    <div className="flex items-center justify-end gap-3 pt-4 border-t border-[#FAF9F6]">
                        <button
                            type="button"
                            onClick={onClose}
                            className="px-4 py-2 border border-[#EAE8E2] rounded-xl text-sm font-bold text-[#7C7870] hover:bg-[#FAF9F6]"
                        >
                            إلغاء
                        </button>
                        <button
                            type="submit"
                            disabled={isSubmitting}
                            className="px-5 py-2 rounded-xl text-sm font-bold text-white transition-all disabled:opacity-50"
                            style={{ backgroundColor: '#2E5A44' }}
                        >
                            {isSubmitting ? 'جاري الحفظ...' : submitLabel}
                        </button>
                    </div>
                </form>
            </div>
        </div>
    )
}
