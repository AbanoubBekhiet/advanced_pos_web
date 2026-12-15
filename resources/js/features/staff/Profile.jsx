import { useState, useEffect } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { Link } from '@inertiajs/react'
import AppLayout from '../../shared/layouts/AppLayout'
import StaffFormModal from './StaffFormModal'
import {
    ArrowRight, Calendar, Phone, Edit2, Plus, Trash2, Check, AlertCircle, X,
    KeyRound, Wallet, MinusCircle, HandCoins, CalendarOff, CheckCircle2
} from 'lucide-react'
import api from '../../shared/services/api'

function getInitialMonth() {
    if (typeof window !== 'undefined') {
        const m = new URLSearchParams(window.location.search).get('month')
        if (m && /^\d{4}-\d{2}$/.test(m)) return m
    }
    const now = new Date()
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`
}

function fmtMoney(n) {
    return `${Number(n || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ج.م`
}

function defaultDateInMonth(monthKey) {
    const today = new Date()
    const currentKey = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}`
    if (monthKey === currentKey) {
        return `${currentKey}-${String(today.getDate()).padStart(2, '0')}`
    }
    return `${monthKey}-01`
}

export default function StaffProfile({ staffId }) {
    const backHref = '/staff'
    const queryClient = useQueryClient()

    const [month, setMonth] = useState(getInitialMonth)
    const [alert, setAlert] = useState(null)
    const [isEditOpen, setIsEditOpen] = useState(false)
    const [formErrors, setFormErrors] = useState({})

    // Quick add deduction/advance forms
    const [deductionForm, setDeductionForm] = useState({
        amount: '',
        entry_date: defaultDateInMonth(getInitialMonth()),
        reason: '',
    })
    const [advanceForm, setAdvanceForm] = useState({
        amount: '',
        entry_date: defaultDateInMonth(getInitialMonth()),
        reason: '',
    })

    useEffect(() => {
        const d = defaultDateInMonth(month)
        setDeductionForm((prev) => ({ ...prev, entry_date: d }))
        setAdvanceForm((prev) => ({ ...prev, entry_date: d }))
    }, [month])

    const { data, isLoading, isError } = useQuery({
        queryKey: ['staff-profile', staffId, month],
        queryFn: async () => {
            const res = await api.get(`/staff/${staffId}`, { params: { month } })
            return res.data
        },
    })

    const member = data?.member
    const payroll = data?.payroll
    const summary = payroll?.summary || {}
    const days = payroll?.days || []
    const weeks = payroll?.weeks || []
    const deductions = payroll?.deductions || []
    const advances = payroll?.advances || []

    const refreshProfile = () => {
        queryClient.invalidateQueries({ queryKey: ['staff-profile', staffId, month] })
        queryClient.invalidateQueries({ queryKey: ['staff'] })
    }

    const updateMemberMutation = useMutation({
        mutationFn: async ({ id, payload }) => {
            const res = await api.put(`/staff/${id}`, payload)
            return res.data
        },
        onSuccess: (res) => {
            setAlert({ type: 'success', message: res.message || 'تم تحديث الملف بنجاح' })
            setIsEditOpen(false)
            setFormErrors({})
            refreshProfile()
        },
        onError: (err) => {
            const d = err.response?.data
            if (d?.errors) setFormErrors(d.errors)
            setAlert({ type: 'error', message: d?.message || 'حدث خطأ أثناء التحديث' })
        },
    })

    const dayToggleMutation = useMutation({
        mutationFn: async (payload) => {
            const res = await api.post(`/staff/${staffId}/day-toggle`, payload)
            return res.data
        },
        onSuccess: refreshProfile,
        onError: (err) => {
            setAlert({ type: 'error', message: err.response?.data?.message || 'تعذر حفظ حالة اليوم' })
        },
    })

    const periodToggleMutation = useMutation({
        mutationFn: async (payload) => {
            const res = await api.post(`/staff/${staffId}/period-toggle`, payload)
            return res.data
        },
        onSuccess: refreshProfile,
        onError: (err) => {
            setAlert({ type: 'error', message: err.response?.data?.message || 'تعذر تحديث حالة القبض' })
        },
    })

    const addEntryMutation = useMutation({
        mutationFn: async (payload) => {
            const res = await api.post(`/staff/${staffId}/entries`, payload)
            return { data: res.data, entryType: payload.entry_type }
        },
        onSuccess: ({ data: resData, entryType }) => {
            setAlert({ type: 'success', message: resData.message || 'تم الحفظ بنجاح' })
            const d = defaultDateInMonth(month)
            if (entryType === 'deduction') {
                setDeductionForm({ amount: '', entry_date: d, reason: '' })
            } else {
                setAdvanceForm({ amount: '', entry_date: d, reason: '' })
            }
            refreshProfile()
        },
        onError: (err) => {
            setAlert({ type: 'error', message: err.response?.data?.message || 'تعذر تسجيل البند' })
        },
    })

    const deleteEntryMutation = useMutation({
        mutationFn: async (entryId) => {
            const res = await api.delete(`/staff/${staffId}/entries/${entryId}`)
            return res.data
        },
        onSuccess: (res) => {
            setAlert({ type: 'success', message: res.message || 'تم حذف البند' })
            refreshProfile()
        },
        onError: (err) => {
            setAlert({ type: 'error', message: err.response?.data?.message || 'تعذر حذف البند' })
        },
    })

    const handleAddEntry = (e, entryType) => {
        e.preventDefault()
        const form = entryType === 'deduction' ? deductionForm : advanceForm
        const amount = parseFloat(form.amount)
        if (!amount || amount <= 0) return
        addEntryMutation.mutate({
            entry_type: entryType,
            amount,
            entry_date: form.entry_date,
            reason: form.reason.trim() || null,
        })
    }

    const title = member ? `ملف: ${member.name}` : 'ملف الموظف'

    return (
        <AppLayout
            title={title}
            subtitle={member ? `${member.job_title ? `${member.job_title} • ` : ''}نظام الحساب: ${member.pay_type_label}` : ''}
        >
            {alert && (
                <div
                    className="p-4 rounded-xl text-sm font-semibold mb-5 border flex items-center justify-between gap-4"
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

            {isLoading ? (
                <div className="bg-white rounded-2xl border border-[#EAE8E2] p-12 flex flex-col items-center gap-3">
                    <div className="animate-spin w-7 h-7 border-2 border-[#2E5A44] border-t-transparent rounded-full" />
                    <span className="text-sm font-semibold text-[#7C7870]">جاري تحميل الملف...</span>
                </div>
            ) : isError || !member ? (
                <div className="bg-white rounded-2xl border border-[#EAE8E2] p-12 text-center space-y-3" dir="rtl">
                    <p className="text-sm font-bold text-[#C0392B]">تعذر العثور على هذا الملف</p>
                    <Link
                        href={backHref}
                        className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#2E5A44] text-white text-xs font-bold"
                    >
                        <ArrowRight className="w-4 h-4" />
                        العودة للقائمة
                    </Link>
                </div>
            ) : (
                <div className="space-y-6" dir="rtl">
                    {/* Header Card */}
                    <div className="bg-white rounded-2xl border border-[#EAE8E2] p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                        <div className="flex flex-wrap items-center gap-4">
                            <Link
                                href={backHref}
                                className="p-2.5 rounded-xl border border-[#EAE8E2] bg-[#FAF9F6] text-[#5C5950] hover:border-[#2E5A44] hover:text-[#2E5A44] transition-colors"
                                title="العودة للموظفين"
                            >
                                <ArrowRight className="w-4 h-4" />
                            </Link>
                            <div>
                                <div className="flex items-center gap-2 flex-wrap">
                                    <h2 className="text-xl font-bold text-[#1A2D23]">{member.name}</h2>
                                    <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-[#EEF4F1] text-[#2E5A44] border border-[#ADCBBB]">
                                        شغال {member.pay_type_label}
                                    </span>
                                    {!member.is_active && (
                                        <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-gray-100 text-gray-600">
                                            متوقف عن العمل
                                        </span>
                                    )}
                                </div>
                                <div className="flex flex-wrap items-center gap-4 mt-1.5 text-xs text-[#7C7870]">
                                    {member.job_title && <span>{member.job_title}</span>}
                                    {member.phone && (
                                        <span className="flex items-center gap-1" dir="ltr">
                                            <Phone className="w-3.5 h-3.5" />
                                            {member.phone}
                                        </span>
                                    )}
                                    <span className="font-bold text-[#1A2D23]">
                                        الأجر المسجل: {fmtMoney(member.wage_amount)} / {member.pay_type === 'daily' ? 'يوم' : member.pay_type === 'weekly' ? 'أسبوع' : 'شهر'}
                                    </span>
                                    {member.has_login && (
                                        <span className="inline-flex items-center gap-1 text-[#2E5A44] font-semibold">
                                            <KeyRound className="w-3.5 h-3.5" />
                                            دخول: {member.login_email}
                                        </span>
                                    )}
                                </div>
                                {member.notes && <p className="text-xs text-[#9A978F] mt-1">{member.notes}</p>}
                            </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-2.5">
                            <div className="flex items-center gap-2 bg-[#FAF9F6] border border-[#D6D4CE] rounded-xl px-3 h-10">
                                <Calendar className="w-4 h-4 text-[#2E5A44]" />
                                <span className="text-xs font-bold text-[#5C5950]">عرض شهر:</span>
                                <input
                                    type="month"
                                    value={month}
                                    onChange={(e) => setMonth(e.target.value)}
                                    className="bg-transparent text-xs sm:text-sm font-bold text-[#1A2D23] focus:outline-none cursor-pointer"
                                    dir="ltr"
                                />
                            </div>
                            <button
                                type="button"
                                onClick={() => {
                                    setFormErrors({})
                                    setIsEditOpen(true)
                                }}
                                className="h-10 px-4 rounded-xl border border-[#2E5A44] text-[#2E5A44] font-bold text-xs sm:text-sm hover:bg-[#EEF4F1] transition-colors flex items-center gap-2 cursor-pointer"
                            >
                                <Edit2 className="w-4 h-4" />
                                تعديل الملف
                            </button>
                        </div>
                    </div>

                    {/* Monthly Summary KPIs */}
                    <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3">
                        <div className="bg-white rounded-2xl border border-[#EAE8E2] p-4">
                            <div className="text-[11px] font-bold text-[#7C7870]">الأجر الأساسي ({payroll?.month_label})</div>
                            <div className="text-base font-extrabold text-[#1A2D23] mt-1">{fmtMoney(summary.gross_wage)}</div>
                            <div className="text-[10px] text-[#9A978F] mt-0.5">أجر اليوم: {fmtMoney(summary.daily_rate)}</div>
                        </div>
                        <div className="bg-white rounded-2xl border border-[#EAE8E2] p-4">
                            <div className="text-[11px] font-bold text-[#7C7870] flex items-center gap-1">
                                <CalendarOff className="w-3.5 h-3.5 text-amber-600" />
                                الأجازات ({summary.leave_days || 0} يوم)
                            </div>
                            <div className="text-base font-extrabold text-amber-700 mt-1">- {fmtMoney(summary.leave_deduction)}</div>
                            <div className="text-[10px] text-[#9A978F] mt-0.5">تخصم تلقائياً</div>
                        </div>
                        <div className="bg-white rounded-2xl border border-[#EAE8E2] p-4">
                            <div className="text-[11px] font-bold text-[#7C7870] flex items-center gap-1">
                                <MinusCircle className="w-3.5 h-3.5 text-[#C0392B]" />
                                الخصومات في الشهر
                            </div>
                            <div className="text-base font-extrabold text-[#C0392B] mt-1">- {fmtMoney(summary.deductions_total)}</div>
                            <div className="text-[10px] text-[#9A978F] mt-0.5">{deductions.length} بند</div>
                        </div>
                        <div className="bg-white rounded-2xl border border-[#EAE8E2] p-4">
                            <div className="text-[11px] font-bold text-[#7C7870] flex items-center gap-1">
                                <HandCoins className="w-3.5 h-3.5 text-orange-600" />
                                السلفيات في الشهر
                            </div>
                            <div className="text-base font-extrabold text-orange-700 mt-1">- {fmtMoney(summary.advances_total)}</div>
                            <div className="text-[10px] text-[#9A978F] mt-0.5">{advances.length} سلفة</div>
                        </div>
                        <div className="bg-[#EEF4F1] rounded-2xl border border-[#ADCBBB] p-4">
                            <div className="text-[11px] font-bold text-[#2E5A44]">الصافي المستحق للشهر</div>
                            <div className="text-base font-extrabold text-[#1A2D23] mt-1">{fmtMoney(summary.net_after_adjustments)}</div>
                            <div className="text-[10px] text-[#2E5A44] mt-0.5">المقبوض: {fmtMoney(summary.paid_total)}</div>
                        </div>
                        <div className="bg-white rounded-2xl border border-[#EAE8E2] p-4">
                            <div className="text-[11px] font-bold text-[#7C7870] flex items-center gap-1">
                                <Wallet className="w-3.5 h-3.5 text-[#2E5A44]" />
                                المتبقي للدفع
                            </div>
                            <div
                                className={`text-base font-extrabold mt-1 ${
                                    summary.remaining_due > 0
                                        ? 'text-[#2E5A44]'
                                        : summary.remaining_due < 0
                                            ? 'text-[#C0392B]'
                                            : 'text-[#5C5950]'
                                }`}
                            >
                                {fmtMoney(summary.remaining_due)}
                            </div>
                            <div className="text-[10px] text-[#9A978F] mt-0.5">
                                {summary.remaining_due === 0 ? 'خالص بالكامل' : summary.remaining_due < 0 ? 'مطلوب منه' : 'مستحق له'}
                            </div>
                        </div>
                    </div>

                    {/* Deductions & Advances Section */}
                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                        {/* Deductions */}
                        <div className="bg-white rounded-2xl border border-[#EAE8E2] p-5 space-y-4">
                            <div className="flex items-center justify-between">
                                <h3 className="text-sm font-bold text-[#1A2D23] flex items-center gap-2">
                                    <MinusCircle className="w-4 h-4 text-[#C0392B]" />
                                    الخصومات في {payroll?.month_label}
                                </h3>
                                <span className="text-xs font-bold px-2.5 py-1 rounded-full bg-[#FDEEEC] text-[#C0392B]">
                                    الإجمالي: {fmtMoney(summary.deductions_total)}
                                </span>
                            </div>

                            <form onSubmit={(e) => handleAddEntry(e, 'deduction')} className="grid grid-cols-1 sm:grid-cols-12 gap-2">
                                <input
                                    type="number"
                                    step="0.01"
                                    min="0.01"
                                    placeholder="المبلغ"
                                    value={deductionForm.amount}
                                    onWheel={(e) => e.target.blur()}
                                    onChange={(e) => setDeductionForm((p) => ({ ...p, amount: e.target.value }))}
                                    className="sm:col-span-3 px-3 py-2 rounded-xl text-xs font-bold bg-[#FAF9F6] border border-[#EAE8E2] focus:outline-none focus:border-[#2E5A44]"
                                    required
                                />
                                <input
                                    type="date"
                                    value={deductionForm.entry_date}
                                    onChange={(e) => setDeductionForm((p) => ({ ...p, entry_date: e.target.value }))}
                                    className="sm:col-span-4 px-2.5 py-2 rounded-xl text-xs font-semibold bg-[#FAF9F6] border border-[#EAE8E2] focus:outline-none focus:border-[#2E5A44]"
                                    dir="ltr"
                                    required
                                />
                                <input
                                    type="text"
                                    placeholder="سبب الخصم (اختياري)"
                                    value={deductionForm.reason}
                                    onChange={(e) => setDeductionForm((p) => ({ ...p, reason: e.target.value }))}
                                    className="sm:col-span-3 px-3 py-2 rounded-xl text-xs bg-[#FAF9F6] border border-[#EAE8E2] focus:outline-none focus:border-[#2E5A44]"
                                />
                                <button
                                    type="submit"
                                    disabled={addEntryMutation.isPending}
                                    className="sm:col-span-2 py-2 px-3 rounded-xl bg-[#C0392B] text-white text-xs font-bold hover:opacity-90 cursor-pointer flex items-center justify-center gap-1"
                                >
                                    <Plus className="w-3.5 h-3.5" />
                                    خصم
                                </button>
                            </form>

                            {deductions.length === 0 ? (
                                <p className="text-xs text-[#9A978F] text-center py-4">لا توجد خصومات مسجلة في هذا الشهر</p>
                            ) : (
                                <div className="space-y-2 max-h-60 overflow-y-auto">
                                    {deductions.map((entry) => (
                                        <div
                                            key={entry.id}
                                            className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-[#FAF9F6] border border-[#EAE8E2] text-xs"
                                        >
                                            <div className="min-w-0">
                                                <span className="font-bold text-[#C0392B]">{fmtMoney(entry.amount)}</span>
                                                <span className="mx-2 text-[#9A978F]" dir="ltr">({entry.entry_date})</span>
                                                {entry.reason && <span className="text-[#5C5950]">— {entry.reason}</span>}
                                            </div>
                                            <button
                                                type="button"
                                                onClick={() => deleteEntryMutation.mutate(entry.id)}
                                                className="p-1 text-[#9A978F] hover:text-[#C0392B]"
                                                title="حذف الخصم"
                                            >
                                                <Trash2 className="w-3.5 h-3.5" />
                                            </button>
                                        </div>
                                    ))}
                                </div>
                            )}
                        </div>

                        {/* Advances */}
                        <div className="bg-white rounded-2xl border border-[#EAE8E2] p-5 space-y-4">
                            <div className="flex items-center justify-between">
                                <h3 className="text-sm font-bold text-[#1A2D23] flex items-center gap-2">
                                    <HandCoins className="w-4 h-4 text-orange-600" />
                                    السلفيات في {payroll?.month_label}
                                </h3>
                                <span className="text-xs font-bold px-2.5 py-1 rounded-full bg-orange-50 text-orange-700">
                                    الإجمالي: {fmtMoney(summary.advances_total)}
                                </span>
                            </div>

                            <form onSubmit={(e) => handleAddEntry(e, 'advance')} className="grid grid-cols-1 sm:grid-cols-12 gap-2">
                                <input
                                    type="number"
                                    step="0.01"
                                    min="0.01"
                                    placeholder="المبلغ"
                                    value={advanceForm.amount}
                                    onWheel={(e) => e.target.blur()}
                                    onChange={(e) => setAdvanceForm((p) => ({ ...p, amount: e.target.value }))}
                                    className="sm:col-span-3 px-3 py-2 rounded-xl text-xs font-bold bg-[#FAF9F6] border border-[#EAE8E2] focus:outline-none focus:border-[#2E5A44]"
                                    required
                                />
                                <input
                                    type="date"
                                    value={advanceForm.entry_date}
                                    onChange={(e) => setAdvanceForm((p) => ({ ...p, entry_date: e.target.value }))}
                                    className="sm:col-span-4 px-2.5 py-2 rounded-xl text-xs font-semibold bg-[#FAF9F6] border border-[#EAE8E2] focus:outline-none focus:border-[#2E5A44]"
                                    dir="ltr"
                                    required
                                />
                                <input
                                    type="text"
                                    placeholder="ملاحظة (اختياري)"
                                    value={advanceForm.reason}
                                    onChange={(e) => setAdvanceForm((p) => ({ ...p, reason: e.target.value }))}
                                    className="sm:col-span-3 px-3 py-2 rounded-xl text-xs bg-[#FAF9F6] border border-[#EAE8E2] focus:outline-none focus:border-[#2E5A44]"
                                />
                                <button
                                    type="submit"
                                    disabled={addEntryMutation.isPending}
                                    className="sm:col-span-2 py-2 px-3 rounded-xl bg-orange-600 text-white text-xs font-bold hover:opacity-90 cursor-pointer flex items-center justify-center gap-1"
                                >
                                    <Plus className="w-3.5 h-3.5" />
                                    سلفة
                                </button>
                            </form>

                            {advances.length === 0 ? (
                                <p className="text-xs text-[#9A978F] text-center py-4">لا توجد سلفيات مسجلة في هذا الشهر</p>
                            ) : (
                                <div className="space-y-2 max-h-60 overflow-y-auto">
                                    {advances.map((entry) => (
                                        <div
                                            key={entry.id}
                                            className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-[#FAF9F6] border border-[#EAE8E2] text-xs"
                                        >
                                            <div className="min-w-0">
                                                <span className="font-bold text-orange-700">{fmtMoney(entry.amount)}</span>
                                                <span className="mx-2 text-[#9A978F]" dir="ltr">({entry.entry_date})</span>
                                                {entry.reason && <span className="text-[#5C5950]">— {entry.reason}</span>}
                                            </div>
                                            <button
                                                type="button"
                                                onClick={() => deleteEntryMutation.mutate(entry.id)}
                                                className="p-1 text-[#9A978F] hover:text-[#C0392B]"
                                                title="حذف السلفة"
                                            >
                                                <Trash2 className="w-3.5 h-3.5" />
                                            </button>
                                        </div>
                                    ))}
                                </div>
                            )}
                        </div>
                    </div>

                    {/* Attendance & Pay Checkboxes Section (depends on pay_type) */}
                    {member.pay_type === 'monthly' && (
                        <div className="bg-white rounded-2xl border border-[#EAE8E2] p-5 space-y-5">
                            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-[#EAE8E2]">
                                <div>
                                    <h3 className="text-base font-bold text-[#1A2D23]">سجل القبض والأجازات — {payroll?.month_label}</h3>
                                    <p className="text-xs text-[#7C7870]">
                                        علّم على أي يوم أجازة ليتم خصم أجر اليوم ({fmtMoney(summary.daily_rate)}) تلقائياً، وعلّم على «تم قبض الشهر» عند الصرف.
                                    </p>
                                </div>

                                <label
                                    className="flex items-center gap-3 px-4 py-3 rounded-2xl border-2 cursor-pointer transition-all select-none"
                                    style={
                                        summary.month_is_paid
                                            ? { backgroundColor: '#EBF5EF', borderColor: '#2E5A44', color: '#2E5A44' }
                                            : { backgroundColor: '#FAF9F6', borderColor: '#D6D4CE', color: '#1A2D23' }
                                    }
                                >
                                    <input
                                        type="checkbox"
                                        checked={Boolean(summary.month_is_paid)}
                                        disabled={periodToggleMutation.isPending}
                                        onChange={(e) =>
                                            periodToggleMutation.mutate({
                                                month,
                                                period_type: 'month',
                                                period_index: 1,
                                                is_paid: e.target.checked,
                                                amount: Math.max(0, summary.net_after_adjustments || 0),
                                            })
                                        }
                                        className="w-5 h-5 accent-[#2E5A44] rounded cursor-pointer"
                                    />
                                    <div>
                                        <div className="text-sm font-bold flex items-center gap-1.5">
                                            <CheckCircle2 className="w-4 h-4" />
                                            تم قبض راتب الشهر ده ({fmtMoney(Math.max(0, summary.net_after_adjustments || 0))})
                                        </div>
                                        {summary.month_paid_at && (
                                            <div className="text-[11px] opacity-80">تاريخ الصرف: {summary.month_paid_at}</div>
                                        )}
                                    </div>
                                </label>
                            </div>

                            {/* Days grid for leave checkboxes */}
                            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-2.5">
                                {days.map((d) => (
                                    <label
                                        key={d.date}
                                        className="flex items-center justify-between gap-2 p-2.5 rounded-xl border cursor-pointer transition-all select-none"
                                        style={
                                            d.is_leave
                                                ? { backgroundColor: '#FFF7E6', borderColor: '#F2D49B', color: '#8A5A00' }
                                                : { backgroundColor: '#FAF9F6', borderColor: '#EAE8E2', color: '#1A2D23' }
                                        }
                                    >
                                        <div className="min-w-0">
                                            <div className="text-xs font-bold">يوم {d.day} ({d.day_name})</div>
                                            <div className="text-[10px] opacity-75" dir="ltr">{d.date}</div>
                                        </div>
                                        <div className="flex flex-col items-center gap-0.5 flex-shrink-0">
                                            <input
                                                type="checkbox"
                                                checked={d.is_leave}
                                                onChange={(e) =>
                                                    dayToggleMutation.mutate({
                                                        date: d.date,
                                                        is_leave: e.target.checked,
                                                    })
                                                }
                                                className="w-4 h-4 accent-amber-600 cursor-pointer"
                                            />
                                            <span className="text-[10px] font-bold">أجازة</span>
                                        </div>
                                    </label>
                                ))}
                            </div>
                        </div>
                    )}

                    {member.pay_type === 'weekly' && (
                        <div className="space-y-4">
                            <div className="bg-white rounded-2xl border border-[#EAE8E2] p-4">
                                <h3 className="text-base font-bold text-[#1A2D23]">أسابيع {payroll?.month_label} (القبض والأجازات)</h3>
                                <p className="text-xs text-[#7C7870]">
                                    لكل أسبوع تشيك بوكس للقبض، ولكل يوم تشيك بوكس للأجازة (تخصم أجر اليوم {fmtMoney(summary.daily_rate)} تلقائياً).
                                </p>
                            </div>

                            {weeks.map((week) => (
                                <div key={week.week_index} className="bg-white rounded-2xl border border-[#EAE8E2] p-5 space-y-4">
                                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-[#EAE8E2]">
                                        <div>
                                            <h4 className="text-sm font-bold text-[#1A2D23]">{week.label}</h4>
                                            <p className="text-xs text-[#7C7870]">
                                                {week.days_count} أيام • أجازات: {week.leave_days} يوم (خصم {fmtMoney(week.leave_deduction)}) • الصافي: <strong className="text-[#2E5A44]">{fmtMoney(week.net)}</strong>
                                            </p>
                                        </div>

                                        <label
                                            className="flex items-center gap-2.5 px-4 py-2 rounded-xl border-2 cursor-pointer transition-all select-none"
                                            style={
                                                week.is_paid
                                                    ? { backgroundColor: '#EBF5EF', borderColor: '#2E5A44', color: '#2E5A44' }
                                                    : { backgroundColor: '#FAF9F6', borderColor: '#D6D4CE', color: '#1A2D23' }
                                            }
                                        >
                                            <input
                                                type="checkbox"
                                                checked={week.is_paid}
                                                disabled={periodToggleMutation.isPending}
                                                onChange={(e) =>
                                                    periodToggleMutation.mutate({
                                                        month,
                                                        period_type: 'week',
                                                        period_index: week.week_index,
                                                        is_paid: e.target.checked,
                                                        amount: week.net,
                                                    })
                                                }
                                                className="w-4 h-4 accent-[#2E5A44] rounded cursor-pointer"
                                            />
                                            <span className="text-xs sm:text-sm font-bold">
                                                قبض الأسبوع ({fmtMoney(week.net)})
                                            </span>
                                        </label>
                                    </div>

                                    <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2.5">
                                        {week.days.map((d) => (
                                            <label
                                                key={d.date}
                                                className="flex items-center justify-between gap-2 p-2.5 rounded-xl border cursor-pointer transition-all select-none"
                                                style={
                                                    d.is_leave
                                                        ? { backgroundColor: '#FFF7E6', borderColor: '#F2D49B', color: '#8A5A00' }
                                                        : { backgroundColor: '#FAF9F6', borderColor: '#EAE8E2', color: '#1A2D23' }
                                                }
                                            >
                                                <div className="min-w-0">
                                                    <div className="text-xs font-bold">يوم {d.day}</div>
                                                    <div className="text-[10px] opacity-75">{d.day_name}</div>
                                                </div>
                                                <div className="flex flex-col items-center gap-0.5 flex-shrink-0">
                                                    <input
                                                        type="checkbox"
                                                        checked={d.is_leave}
                                                        onChange={(e) =>
                                                            dayToggleMutation.mutate({
                                                                date: d.date,
                                                                is_leave: e.target.checked,
                                                            })
                                                        }
                                                        className="w-4 h-4 accent-amber-600 cursor-pointer"
                                                    />
                                                    <span className="text-[10px] font-bold">أجازة</span>
                                                </div>
                                            </label>
                                        ))}
                                    </div>
                                </div>
                            ))}
                        </div>
                    )}

                    {member.pay_type === 'daily' && (
                        <div className="bg-white rounded-2xl border border-[#EAE8E2] overflow-hidden">
                            <div className="p-5 border-b border-[#EAE8E2] flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                                <div>
                                    <h3 className="text-base font-bold text-[#1A2D23]">سجل اليومية — {payroll?.month_label}</h3>
                                    <p className="text-xs text-[#7C7870]">
                                        تم قبض <strong className="text-[#2E5A44]">{summary.paid_days || 0} يوم</strong> • أجازات <strong className="text-amber-700">{summary.leave_days || 0} يوم</strong> • متبقي {(summary.work_days || 0) - (summary.paid_days || 0)} يوم غير مقبوض
                                    </p>
                                </div>
                            </div>

                            <table className="w-full text-right">
                                <thead>
                                    <tr className="border-b border-[#EAE8E2] bg-[#FAF9F6] text-xs font-bold text-[#7C7870]">
                                        <th className="px-4 py-3">اليوم</th>
                                        <th className="px-4 py-3">التاريخ</th>
                                        <th className="px-4 py-3 text-center">قبض اليوم ({fmtMoney(member.wage_amount)})</th>
                                        <th className="px-4 py-3 text-center">أجازة (يخصم اليوم)</th>
                                        <th className="px-4 py-3">الحالة</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {days.map((d) => (
                                        <tr
                                            key={d.date}
                                            className="border-b border-[#FAF9F6] transition-colors"
                                            style={{
                                                backgroundColor: d.is_leave
                                                    ? '#FFFDF6'
                                                    : d.is_paid
                                                        ? '#F6FBF8'
                                                        : '#FFFFFF',
                                            }}
                                        >
                                            <td className="px-4 py-2.5 text-sm font-bold text-[#1A2D23]">
                                                {d.day} — {d.day_name}
                                            </td>
                                            <td className="px-4 py-2.5 text-xs font-mono text-[#7C7870]" dir="ltr">
                                                {d.date}
                                            </td>
                                            <td className="px-4 py-2.5 text-center">
                                                <label className="inline-flex items-center gap-2 cursor-pointer select-none">
                                                    <input
                                                        type="checkbox"
                                                        checked={d.is_paid}
                                                        disabled={d.is_leave}
                                                        onChange={(e) =>
                                                            dayToggleMutation.mutate({
                                                                date: d.date,
                                                                is_paid: e.target.checked,
                                                            })
                                                        }
                                                        className="w-4 h-4 accent-[#2E5A44] rounded cursor-pointer disabled:opacity-40"
                                                    />
                                                    <span className="text-xs font-bold text-[#2E5A44]">قبض</span>
                                                </label>
                                            </td>
                                            <td className="px-4 py-2.5 text-center">
                                                <label className="inline-flex items-center gap-2 cursor-pointer select-none">
                                                    <input
                                                        type="checkbox"
                                                        checked={d.is_leave}
                                                        onChange={(e) =>
                                                            dayToggleMutation.mutate({
                                                                date: d.date,
                                                                is_leave: e.target.checked,
                                                            })
                                                        }
                                                        className="w-4 h-4 accent-amber-600 rounded cursor-pointer"
                                                    />
                                                    <span className="text-xs font-bold text-amber-700">أجازة</span>
                                                </label>
                                            </td>
                                            <td className="px-4 py-2.5 text-xs font-bold">
                                                {d.is_leave ? (
                                                    <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-800">أجازة (- {fmtMoney(member.wage_amount)})</span>
                                                ) : d.is_paid ? (
                                                    <span className="px-2 py-0.5 rounded-full bg-[#EBF5EF] text-[#2E5A44]">تم القبض</span>
                                                ) : (
                                                    <span className="px-2 py-0.5 rounded-full bg-[#F4F3EF] text-[#7C7870]">لم يُقبض</span>
                                                )}
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    )}
                </div>
            )}

            {isEditOpen && member && (
                <StaffFormModal
                    mode="edit"
                    member={member}
                    formErrors={formErrors}
                    isSubmitting={updateMemberMutation.isPending}
                    onClose={() => {
                        setIsEditOpen(false)
                        setFormErrors({})
                    }}
                    onSubmit={(id, payload) => updateMemberMutation.mutate({ id, payload })}
                />
            )}
        </AppLayout>
    )
}
