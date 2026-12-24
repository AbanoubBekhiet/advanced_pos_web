import { useState, useEffect } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import AppLayout from '../../shared/layouts/AppLayout'
import { SearchInput } from '../../shared/components'
import { Plus, Edit2, Trash2, X, Scale, AlertTriangle } from 'lucide-react'
import api from '../../shared/services/api'

export default function UnitsIndex({ units: initialUnits, filters: initialFilters }) {
    const queryClient = useQueryClient()
    const [search, setSearch] = useState(initialFilters?.search || '')
    const [debouncedSearch, setDebouncedSearch] = useState(initialFilters?.search || '')
    const [alert, setAlert] = useState(null)

    const [isAddOpen, setIsAddOpen] = useState(false)
    const [editingUnit, setEditingUnit] = useState(null)
    const [deleteTarget, setDeleteTarget] = useState(null)
    const [unitName, setUnitName] = useState('')
    const [formErrors, setFormErrors] = useState({})

    useEffect(() => {
        const timer = setTimeout(() => setDebouncedSearch(search), 250)
        return () => clearTimeout(timer)
    }, [search])

    useEffect(() => {
        if (!alert) return
        const timer = setTimeout(() => setAlert(null), alert.type === 'error' ? 7000 : 4000)
        return () => clearTimeout(timer)
    }, [alert])

    const { data: units = [], isLoading } = useQuery({
        queryKey: ['units', debouncedSearch],
        queryFn: async () => {
            const res = await api.get('/units', { params: { search: debouncedSearch || undefined } })
            return res.data.units || []
        },
        initialData: debouncedSearch === (initialFilters?.search || '') ? (initialUnits || undefined) : undefined,
    })

    const addMutation = useMutation({
        mutationFn: async (name) => {
            const res = await api.post('/units', { name })
            return res.data
        },
        onSuccess: (data) => {
            setAlert({ type: 'success', message: data.message || 'تم إضافة الوحدة بنجاح!' })
            setIsAddOpen(false)
            setUnitName('')
            setFormErrors({})
            queryClient.invalidateQueries({ queryKey: ['units'] })
        },
        onError: (err) => {
            const errData = err.response?.data
            if (errData?.errors) {
                setFormErrors(errData.errors)
            } else {
                setAlert({ type: 'error', message: errData?.message || 'حدث خطأ أثناء إضافة الوحدة' })
            }
        },
    })

    const updateMutation = useMutation({
        mutationFn: async ({ id, name }) => {
            const res = await api.put(`/units/${id}`, { name })
            return res.data
        },
        onSuccess: (data) => {
            setAlert({ type: 'success', message: data.message || 'تم تحديث الوحدة بنجاح!' })
            setEditingUnit(null)
            setUnitName('')
            setFormErrors({})
            queryClient.invalidateQueries({ queryKey: ['units'] })
            queryClient.invalidateQueries({ queryKey: ['products'] })
            queryClient.invalidateQueries({ queryKey: ['pos'] })
        },
        onError: (err) => {
            const errData = err.response?.data
            if (errData?.errors) {
                setFormErrors(errData.errors)
            } else {
                setAlert({ type: 'error', message: errData?.message || 'حدث خطأ أثناء تحديث الوحدة' })
            }
        },
    })

    const deleteMutation = useMutation({
        mutationFn: async (id) => {
            const res = await api.delete(`/units/${id}`)
            return res.data
        },
        onSuccess: (data) => {
            setAlert({ type: 'success', message: data.message || 'تم حذف الوحدة بنجاح!' })
            setDeleteTarget(null)
            queryClient.invalidateQueries({ queryKey: ['units'] })
        },
        onError: (err) => {
            setDeleteTarget(null)
            setAlert({ type: 'error', message: err.response?.data?.message || 'حدث خطأ أثناء حذف الوحدة' })
        },
    })

    const openAddModal = () => {
        setFormErrors({})
        setUnitName('')
        setIsAddOpen(true)
    }

    const openEditModal = (unit) => {
        setFormErrors({})
        setEditingUnit(unit)
        setUnitName(unit.name)
    }

    const handleAddSubmit = (e) => {
        e.preventDefault()
        setFormErrors({})
        addMutation.mutate(unitName)
    }

    const handleUpdateSubmit = (e) => {
        e.preventDefault()
        setFormErrors({})
        updateMutation.mutate({ id: editingUnit.id, name: unitName })
    }

    const fieldError = (key) => {
        const val = formErrors[key]
        return Array.isArray(val) ? val[0] : val
    }

    return (
        <AppLayout title="وحدات المخزون" subtitle="إدارة وحدات المنتجات لسهولة الإضافة والمبيعات">
            <div className="space-y-5" dir="rtl">
                {/* Status Alerts */}
                {alert && (
                    <div
                        className="p-4 rounded-xl text-sm font-semibold text-center border transition-all animate-fade-in relative flex items-center justify-between gap-4"
                        style={{
                            backgroundColor: alert.type === 'success' ? '#EBF5EF' : '#FDEEEC',
                            borderColor: alert.type === 'success' ? '#ADCBBB' : '#E8A09A',
                            color: alert.type === 'success' ? '#2E5A44' : '#922B21',
                        }}
                    >
                        <span className="flex-1 text-right">{alert.message}</span>
                        <button
                            type="button"
                            onClick={() => setAlert(null)}
                            className="opacity-70 hover:opacity-100 transition-opacity cursor-pointer"
                        >
                            <X className="w-4 h-4" />
                        </button>
                    </div>
                )}

                {/* Toolbar */}
                <div className="bg-white rounded-2xl p-4 sm:p-5 border border-[#EAE8E2] flex flex-col sm:flex-row items-center justify-between gap-4">
                    <SearchInput
                        placeholder="ابحث عن وحدة..."
                        value={search}
                        onChange={(e) => setSearch(e.target.value)}
                        className="w-full sm:w-80"
                    />
                    <button
                        type="button"
                        onClick={openAddModal}
                        className="w-full sm:w-auto px-5 py-2.5 rounded-xl font-bold text-white transition-all hover:opacity-95 active:scale-95 flex items-center justify-center gap-2 cursor-pointer"
                        style={{ backgroundColor: '#2E5A44' }}
                    >
                        <Plus className="w-4 h-4" />
                        إضافة وحدة جديدة
                    </button>
                </div>

                {/* Units List */}
                {isLoading && units.length === 0 ? (
                    <div className="bg-white rounded-2xl p-12 text-center border border-[#EAE8E2]">
                        <p className="text-sm font-semibold text-[#9A978F]">جاري تحميل الوحدات...</p>
                    </div>
                ) : (
                    <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                        {units.map((unit, i) => (
                            <div
                                key={unit.id}
                                className="bg-white rounded-2xl p-5 border border-[#EAE8E2] flex flex-col justify-between transition-all hover:shadow-md hover:border-[#ADCBBB] animate-fade-in text-right"
                                style={{ animationDelay: `${i * 40}ms` }}
                            >
                                <div className="flex items-center gap-4 mb-4">
                                    <img
                                        src="/logo.jpeg"
                                        alt={unit.name}
                                        className="w-14 h-14 rounded-xl object-contain bg-white border border-[#EAE8E2] flex-shrink-0"
                                    />
                                    <div className="min-w-0">
                                        <h4 className="text-sm font-bold text-[#1A2D23] truncate">{unit.name}</h4>
                                        <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-[#FAF9F6] border border-[#EAE8E2] text-[#5C5950] inline-flex items-center gap-1 mt-1">
                                            <Scale className="w-3 h-3 text-[#2E5A44]" />
                                            {unit.products_count} منتج
                                        </span>
                                    </div>
                                </div>

                                <div className="flex items-center justify-between pt-4 border-t border-[#FAF9F6]">
                                    <div className="flex items-center gap-1.5">
                                        <button
                                            type="button"
                                            onClick={() => openEditModal(unit)}
                                            className="p-2 rounded-lg hover:bg-[#EAE8E2] text-[#5C5950] transition-colors cursor-pointer"
                                            title="تعديل"
                                        >
                                            <Edit2 className="w-3.5 h-3.5" />
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() => setDeleteTarget(unit)}
                                            className="p-2 rounded-lg hover:bg-[#FDEEEC] text-[#C0392B] transition-colors cursor-pointer"
                                            title="حذف"
                                        >
                                            <Trash2 className="w-3.5 h-3.5" />
                                        </button>
                                    </div>
                                </div>
                            </div>
                        ))}

                        {units.length === 0 && (
                            <div className="col-span-full bg-white rounded-2xl p-12 text-center border border-[#EAE8E2]">
                                <p className="text-sm font-semibold text-[#9A978F]">لم يتم العثور على أي وحدة مطابقة للبحث</p>
                            </div>
                        )}
                    </div>
                )}

                {/* Add Modal */}
                {isAddOpen && (
                    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#FAF9F6]/70 backdrop-blur-md overflow-y-auto animate-fade-in">
                        <div className="bg-white rounded-3xl border border-[#EAE8E2] w-full max-w-lg p-6 sm:p-8 shadow-2xl relative">
                            <button
                                type="button"
                                onClick={() => setIsAddOpen(false)}
                                className="absolute left-6 top-6 p-2 rounded-xl hover:bg-[#FAF9F6] text-[#9A978F] hover:text-[#1A2D23] transition-colors cursor-pointer"
                            >
                                <X className="w-5 h-5" />
                            </button>

                            <h3 className="text-lg font-bold text-[#1A2D23] mb-6 text-right">إضافة وحدة جديدة</h3>

                            <form onSubmit={handleAddSubmit} className="space-y-5 text-right">
                                <div>
                                    <label className="block text-sm font-semibold mb-1.5" style={{ color: '#5C5950' }}>اسم الوحدة</label>
                                    <input
                                        type="text"
                                        placeholder="مثال: كرتونة"
                                        value={unitName}
                                        onChange={(e) => setUnitName(e.target.value)}
                                        className="w-full px-4 py-2.5 rounded-xl text-sm transition-all focus:outline-none text-right font-medium"
                                        style={{ backgroundColor: '#F4F3EF', border: '1px solid #E2E0DA', color: '#1A2D23' }}
                                        autoFocus
                                        required
                                    />
                                    {fieldError('name') && <p className="text-xs text-[#C0392B] mt-1">{fieldError('name')}</p>}
                                </div>

                                <div className="flex gap-3 pt-2">
                                    <button
                                        type="submit"
                                        disabled={addMutation.isPending}
                                        className="flex-1 py-3 rounded-xl font-bold text-white transition-all hover:opacity-95 active:scale-95 shadow-md flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
                                        style={{ backgroundColor: '#2E5A44' }}
                                    >
                                        {addMutation.isPending ? 'جاري الحفظ...' : 'إضافة الوحدة'}
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => setIsAddOpen(false)}
                                        className="flex-1 py-3 rounded-xl font-bold transition-all hover:bg-[#EAE8E2] border border-[#E2E0DA] cursor-pointer"
                                        style={{ color: '#5C5950' }}
                                    >
                                        إلغاء
                                    </button>
                                </div>
                            </form>
                        </div>
                    </div>
                )}

                {/* Edit Modal */}
                {editingUnit && (
                    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#FAF9F6]/70 backdrop-blur-md overflow-y-auto animate-fade-in">
                        <div className="bg-white rounded-3xl border border-[#EAE8E2] w-full max-w-lg p-6 sm:p-8 shadow-2xl relative">
                            <button
                                type="button"
                                onClick={() => setEditingUnit(null)}
                                className="absolute left-6 top-6 p-2 rounded-xl hover:bg-[#FAF9F6] text-[#9A978F] hover:text-[#1A2D23] transition-colors cursor-pointer"
                            >
                                <X className="w-5 h-5" />
                            </button>

                            <h3 className="text-lg font-bold text-[#1A2D23] mb-6 text-right">تعديل الوحدة: {editingUnit.name}</h3>

                            <form onSubmit={handleUpdateSubmit} className="space-y-5 text-right">
                                <div>
                                    <label className="block text-sm font-semibold mb-1.5" style={{ color: '#5C5950' }}>اسم الوحدة</label>
                                    <input
                                        type="text"
                                        placeholder="مثال: كرتونة"
                                        value={unitName}
                                        onChange={(e) => setUnitName(e.target.value)}
                                        className="w-full px-4 py-2.5 rounded-xl text-sm transition-all focus:outline-none text-right font-medium"
                                        style={{ backgroundColor: '#F4F3EF', border: '1px solid #E2E0DA', color: '#1A2D23' }}
                                        autoFocus
                                        required
                                    />
                                    {fieldError('name') && <p className="text-xs text-[#C0392B] mt-1">{fieldError('name')}</p>}
                                    {editingUnit.products_count > 0 && (
                                        <p className="text-[11px] text-[#7C7870] mt-1.5">
                                            سيتم تحديث اسم الوحدة تلقائياً في {editingUnit.products_count} منتج مرتبط بها.
                                        </p>
                                    )}
                                </div>

                                <div className="flex gap-3 pt-2">
                                    <button
                                        type="submit"
                                        disabled={updateMutation.isPending}
                                        className="flex-1 py-3 rounded-xl font-bold text-white transition-all hover:opacity-95 active:scale-95 shadow-md flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
                                        style={{ backgroundColor: '#2E5A44' }}
                                    >
                                        {updateMutation.isPending ? 'جاري التحديث...' : 'تحديث الوحدة'}
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => setEditingUnit(null)}
                                        className="flex-1 py-3 rounded-xl font-bold transition-all hover:bg-[#EAE8E2] border border-[#E2E0DA] cursor-pointer"
                                        style={{ color: '#5C5950' }}
                                    >
                                        إلغاء
                                    </button>
                                </div>
                            </form>
                        </div>
                    </div>
                )}

                {/* Delete Confirmation Modal */}
                {deleteTarget && (
                    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#1A2D23]/40 backdrop-blur-sm animate-fade-in">
                        <div className="bg-white rounded-3xl border border-[#EAE8E2] w-full max-w-md p-6 shadow-2xl text-right" dir="rtl">
                            <div className="flex items-center gap-3 mb-3">
                                <div className="w-10 h-10 rounded-xl bg-[#FDEEEC] flex items-center justify-center flex-shrink-0">
                                    <AlertTriangle className="w-5 h-5 text-[#C0392B]" />
                                </div>
                                <h3 className="text-base font-bold text-[#1A2D23]">حذف الوحدة</h3>
                            </div>
                            <p className="text-sm text-[#5C5950] mb-5 leading-relaxed">
                                هل أنت متأكد من حذف الوحدة «{deleteTarget.name}»؟ لا يمكن التراجع عن هذا الإجراء.
                            </p>
                            <div className="flex gap-3">
                                <button
                                    type="button"
                                    disabled={deleteMutation.isPending}
                                    onClick={() => deleteMutation.mutate(deleteTarget.id)}
                                    className="flex-1 py-2.5 rounded-xl font-bold text-sm text-white bg-[#C0392B] hover:bg-[#A93226] transition-colors cursor-pointer disabled:opacity-60"
                                >
                                    {deleteMutation.isPending ? 'جاري الحذف...' : 'حذف'}
                                </button>
                                <button
                                    type="button"
                                    onClick={() => setDeleteTarget(null)}
                                    className="flex-1 py-2.5 rounded-xl font-bold text-sm border border-[#E2E0DA] text-[#5C5950] hover:bg-[#EAE8E2] transition-colors cursor-pointer"
                                >
                                    إلغاء
                                </button>
                            </div>
                        </div>
                    </div>
                )}
            </div>
        </AppLayout>
    )
}
