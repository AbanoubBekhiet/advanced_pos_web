import { useState } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { Link } from '@inertiajs/react'
import AppLayout from '../../shared/layouts/AppLayout'
import { SearchInput, showConfirm } from '../../shared/components'
import StaffFormModal from './StaffFormModal'
import {
    Plus, Phone, Edit2, Trash2, X,
    Check, AlertCircle, Calendar, FileText, ChevronLeft, KeyRound, Users
} from 'lucide-react'
import api from '../../shared/services/api'

function currentMonthKey() {
    const now = new Date()
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`
}

function fmtMoney(n) {
    return `${Number(n || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ج`
}

export default function StaffIndex() {
    const queryClient = useQueryClient()

    const [month, setMonth] = useState(currentMonthKey)
    const [search, setSearch] = useState('')
    const [payTypeFilter, setPayTypeFilter] = useState('all')
    const [alert, setAlert] = useState(null)
    const [modalState, setModalState] = useState(null) // { mode: 'add' | 'edit', member?: object }
    const [formErrors, setFormErrors] = useState({})

    const { data, isLoading } = useQuery({
        queryKey: ['staff', 'all', month, search, payTypeFilter],
        queryFn: async () => {
            const res = await api.get('/staff', {
                params: {
                    type: 'all',
                    month,
                    search: search.trim() || undefined,
                    pay_type: payTypeFilter !== 'all' ? payTypeFilter : undefined,
                },
            })
            return res.data
        },
    })

    const members = data?.members || []
    const monthLabel = data?.month_label || month

    const invalidateAll = () => {
        queryClient.invalidateQueries({ queryKey: ['staff'] })
    }

    const addMutation = useMutation({
        mutationFn: async (payload) => {
            const res = await api.post('/staff', payload)
            return res.data
        },
        onSuccess: (res) => {
            setAlert({ type: 'success', message: res.message || 'تم إضافة الموظف بنجاح' })
            setModalState(null)
            setFormErrors({})
            invalidateAll()
        },
        onError: (err) => {
            const d = err.response?.data
            if (d?.errors) setFormErrors(d.errors)
            setAlert({ type: 'error', message: d?.message || 'حدث خطأ أثناء الإضافة' })
        },
    })

    const updateMutation = useMutation({
        mutationFn: async ({ id, payload }) => {
            const res = await api.put(`/staff/${id}`, payload)
            return res.data
        },
        onSuccess: (res) => {
            setAlert({ type: 'success', message: res.message || 'تم التعديل بنجاح' })
            setModalState(null)
            setFormErrors({})
            invalidateAll()
        },
        onError: (err) => {
            const d = err.response?.data
            if (d?.errors) setFormErrors(d.errors)
            setAlert({ type: 'error', message: d?.message || 'حدث خطأ أثناء التعديل' })
        },
    })

    const deleteMutation = useMutation({
        mutationFn: async (id) => {
            const res = await api.delete(`/staff/${id}`)
            return res.data
        },
        onSuccess: (res) => {
            setAlert({ type: 'success', message: res.message || 'تم الحذف بنجاح' })
            invalidateAll()
        },
        onError: (err) => {
            setAlert({ type: 'error', message: err.response?.data?.message || 'تعذر الحذف' })
        },
    })

    const handleDelete = async (e, member) => {
        e.preventDefault()
        e.stopPropagation()
        const ok = await showConfirm({
            title: 'حذف الموظف',
            message: `هل أنت متأكد من حذف «${member.name}» وكل سجلاته نهائياً؟`,
            confirmLabel: 'حذف',
        })
        if (ok) {
            deleteMutation.mutate(member.id)
        }
    }

    return (
        <AppLayout
            title="الموظفين"
            subtitle="إدارة ملفات الموظفين، نظام القبض (يومي / أسبوعي / شهري)، الأجازات، الخصومات، السلفيات، وحسابات الدخول"
        >
            {alert && (
                <div
                    className="p-4 rounded-xl text-sm font-semibold mb-5 border flex items-center justify-between gap-4 animate-fade-in"
                    style={{
                        backgroundColor: alert.type === 'success' ? '#EBF5EF' : '#FDEEEC',
                        borderColor: alert.type === 'success' ? '#ADCBBB' : '#E8A09A',
                        color: alert.type === 'success' ? '#2E5A44' : '#922B21',
                    }}
                    dir="rtl"
                >
                    <div className="flex items-center gap-2">
                        {alert.type === 'success' ? <Check className="w-4 h-4" /> : <AlertCircle className="w-4 h-4" />}
                        <span>{alert.message}</span>
                    </div>
                    <button onClick={() => setAlert(null)} className="opacity-70 hover:opacity-100">
                        <X className="w-4 h-4" />
                    </button>
                </div>
            )}

            {/* Toolbar */}
            <div className="bg-white rounded-2xl border border-[#EAE8E2] p-4 mb-6" dir="rtl">
                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                    <div className="flex flex-wrap items-center gap-2.5 flex-1">
                        <SearchInput
                            placeholder="ابحث بالاسم أو التليفون أو الوظيفة..."
                            value={search}
                            onChange={(e) => setSearch(e.target.value)}
                            className="w-full sm:w-72"
                        />

                        <select
                            value={payTypeFilter}
                            onChange={(e) => setPayTypeFilter(e.target.value)}
                            className="h-10 px-3.5 rounded-xl border border-[#D6D4CE] bg-[#FAF9F6] text-xs sm:text-sm font-bold text-[#1A2D23] focus:outline-none focus:border-[#2E5A44] cursor-pointer"
                        >
                            <option value="all">كل أنظمة الحساب</option>
                            <option value="daily">باليوم</option>
                            <option value="weekly">بالأسبوع</option>
                            <option value="monthly">بالشهر</option>
                        </select>

                        <div className="flex items-center gap-2 bg-[#FAF9F6] border border-[#D6D4CE] rounded-xl px-3 h-10">
                            <Calendar className="w-4 h-4 text-[#2E5A44]" />
                            <span className="text-xs font-bold text-[#5C5950]">الشهر:</span>
                            <input
                                type="month"
                                value={month}
                                onChange={(e) => setMonth(e.target.value)}
                                className="bg-transparent text-xs sm:text-sm font-bold text-[#1A2D23] focus:outline-none cursor-pointer"
                                dir="ltr"
                            />
                        </div>
                    </div>

                    <button
                        type="button"
                        onClick={() => {
                            setFormErrors({})
                            setModalState({ mode: 'add' })
                        }}
                        className="h-10 px-4 rounded-xl bg-[#2E5A44] text-white font-bold text-xs sm:text-sm hover:bg-[#234535] transition-colors flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap"
                    >
                        <Plus className="w-4 h-4" />
                        <span>إضافة موظف</span>
                    </button>
                </div>
            </div>

            {/* List */}
            {isLoading ? (
                <div className="bg-white rounded-2xl border border-[#EAE8E2] p-12 flex flex-col items-center gap-3">
                    <div className="animate-spin w-7 h-7 border-2 border-[#2E5A44] border-t-transparent rounded-full" />
                    <span className="text-sm font-semibold text-[#7C7870]">جاري التحميل...</span>
                </div>
            ) : members.length === 0 ? (
                <div className="bg-white rounded-2xl border border-[#EAE8E2] p-12 text-center space-y-3" dir="rtl">
                    <div className="w-12 h-12 mx-auto rounded-2xl bg-[#EEF4F1] flex items-center justify-center text-[#2E5A44]">
                        <Users className="w-6 h-6" />
                    </div>
                    <p className="text-sm font-bold text-[#1A2D23]">لا يوجد موظفون مسجلون حالياً</p>
                    <p className="text-xs text-[#9A978F]">
                        اضغط على «إضافة موظف» لإنشاء ملف جديد بمتابعة القبض والأجازات والخصومات والسلفيات.
                    </p>
                </div>
            ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4" dir="rtl">
                    {members.map((m) => {
                        const s = m.month_summary || {}
                        const remaining = Number(s.remaining_due ?? 0)
                        return (
                            <Link
                                key={m.id}
                                href={`/staff/${m.id}?month=${month}`}
                                className="group bg-white rounded-2xl border border-[#EAE8E2] p-5 hover:border-[#2E5A44] hover:shadow-md transition-all flex flex-col justify-between gap-4"
                            >
                                <div>
                                    <div className="flex items-start justify-between gap-3">
                                        <div className="flex items-center gap-3 min-w-0">
                                            <div className="w-11 h-11 rounded-2xl bg-[#EEF4F1] text-[#2E5A44] flex items-center justify-center font-bold text-base flex-shrink-0">
                                                {m.name?.charAt(0) || 'م'}
                                            </div>
                                            <div className="min-w-0">
                                                <div className="flex items-center gap-2 flex-wrap">
                                                    <h3 className="text-base font-bold text-[#1A2D23] group-hover:text-[#2E5A44] transition-colors truncate">
                                                        {m.name}
                                                    </h3>
                                                    {!m.is_active && (
                                                        <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-gray-100 text-gray-600">
                                                            متوقف
                                                        </span>
                                                    )}
                                                </div>
                                                <p className="text-xs text-[#7C7870] truncate">
                                                    {m.job_title || '—'}
                                                </p>
                                            </div>
                                        </div>

                                        <span className="px-2.5 py-1 rounded-xl text-[11px] font-bold bg-[#FAF9F6] border border-[#EAE8E2] text-[#2E5A44] flex-shrink-0">
                                            {m.pay_type_label}
                                        </span>
                                    </div>

                                    <div className="flex flex-wrap items-center gap-2.5 mt-3 text-xs text-[#5C5950]">
                                        {m.phone && (
                                            <span className="flex items-center gap-1" dir="ltr">
                                                <Phone className="w-3.5 h-3.5 text-[#9A978F]" />
                                                {m.phone}
                                            </span>
                                        )}
                                        {m.has_login ? (
                                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#EEF4F1] text-[#2E5A44] text-[10px] font-bold">
                                                <KeyRound className="w-3 h-3" />
                                                له حساب دخول
                                            </span>
                                        ) : (
                                            <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-[#F4F3EF] text-[#7C7870] text-[10px] font-semibold">
                                                بدون حساب دخول
                                            </span>
                                        )}
                                    </div>

                                    {/* Month Snapshot */}
                                    <div className="mt-4 p-3 rounded-xl bg-[#FAF9F6] border border-[#EAE8E2] space-y-1.5 text-xs">
                                        <div className="flex items-center justify-between text-[#7C7870]">
                                            <span>ملخص {monthLabel}:</span>
                                            <span className="font-bold text-[#1A2D23]">
                                                الأجر: {fmtMoney(m.wage_amount)} / {m.pay_type === 'daily' ? 'يوم' : m.pay_type === 'weekly' ? 'أسبوع' : 'شهر'}
                                            </span>
                                        </div>
                                        <div className="grid grid-cols-3 gap-2 pt-1.5 border-t border-[#EAE8E2] text-center">
                                            <div>
                                                <div className="text-[10px] text-[#9A978F]">الأجازات</div>
                                                <div className="font-bold text-[#1A2D23]">{s.leave_days || 0} يوم</div>
                                            </div>
                                            <div>
                                                <div className="text-[10px] text-[#9A978F]">خصم + سلف</div>
                                                <div className="font-bold text-[#C0392B]">
                                                    {fmtMoney((s.deductions_total || 0) + (s.advances_total || 0))}
                                                </div>
                                            </div>
                                            <div>
                                                <div className="text-[10px] text-[#9A978F]">المتبقي</div>
                                                <div className={`font-bold ${remaining > 0 ? 'text-[#2E5A44]' : remaining < 0 ? 'text-[#C0392B]' : 'text-[#5C5950]'}`}>
                                                    {fmtMoney(remaining)}
                                                </div>
                                            </div>
                                        </div>
                                    </div>
                                </div>

                                <div className="flex items-center justify-between pt-3 border-t border-[#F4F3EF]">
                                    <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#2E5A44]">
                                        <FileText className="w-3.5 h-3.5" />
                                        فتح الملف والحساب
                                        <ChevronLeft className="w-3.5 h-3.5 group-hover:-translate-x-0.5 transition-transform" />
                                    </span>

                                    <div className="flex items-center gap-1">
                                        <button
                                            type="button"
                                            onClick={(e) => {
                                                e.preventDefault()
                                                e.stopPropagation()
                                                setFormErrors({})
                                                setModalState({ mode: 'edit', member: m })
                                            }}
                                            className="p-1.5 rounded-lg hover:bg-[#FAF9F6] text-[#7C7870] hover:text-[#2E5A44] transition-colors"
                                            title="تعديل البيانات"
                                        >
                                            <Edit2 className="w-4 h-4" />
                                        </button>
                                        <button
                                            type="button"
                                            onClick={(e) => handleDelete(e, m)}
                                            className="p-1.5 rounded-lg hover:bg-[#FDEEEC] text-[#7C7870] hover:text-[#C0392B] transition-colors"
                                            title="حذف"
                                        >
                                            <Trash2 className="w-4 h-4" />
                                        </button>
                                    </div>
                                </div>
                            </Link>
                        )
                    })}
                </div>
            )}

            {modalState && (
                <StaffFormModal
                    mode={modalState.mode}
                    member={modalState.member}
                    formErrors={formErrors}
                    isSubmitting={addMutation.isPending || updateMutation.isPending}
                    onClose={() => {
                        setModalState(null)
                        setFormErrors({})
                    }}
                    onSubmit={(idOrPayload, maybePayload) => {
                        if (modalState.mode === 'edit') {
                            updateMutation.mutate({ id: idOrPayload, payload: maybePayload })
                        } else {
                            addMutation.mutate(idOrPayload)
                        }
                    }}
                />
            )}
        </AppLayout>
    )
}
