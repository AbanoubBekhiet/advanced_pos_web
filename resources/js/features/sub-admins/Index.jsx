import { useState } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import AppLayout from '../../shared/layouts/AppLayout'
import { SearchInput, showConfirm } from '../../shared/components'
import {
    Plus, ShieldCheck, Mail, Trash2, Edit2, X,
    Check, AlertCircle, Shield, Calendar
} from 'lucide-react'
import api from '../../shared/services/api'

const INPUT_CLS = "w-full px-4 py-2.5 rounded-xl text-sm transition-all focus:outline-none text-right font-medium border border-[#EAE8E2] bg-[#FAF9F6] text-[#1A2D23] focus:border-[#2E5A44]"
const LABEL_CLS = "block text-xs font-bold mb-1.5 text-[#7C7870]"

function Notice({ message, type, onClose }) {
    if (!message) return null
    const ok = type === 'success'
    return (
        <div
            className="p-4 rounded-xl text-sm font-semibold text-center border transition-all animate-fade-in relative flex items-center justify-between gap-4"
            style={{
                backgroundColor: ok ? '#EBF5EF' : '#FDEEEC',
                borderColor: ok ? '#ADCBBB' : '#E8A09A',
                color: ok ? '#2E5A44' : '#922B21'
            }}
            dir="rtl"
        >
            <div className="flex items-center gap-2">
                {ok ? <Check className="w-4 h-4 flex-shrink-0" /> : <AlertCircle className="w-4 h-4 flex-shrink-0" />}
                <span>{message}</span>
            </div>
            <button onClick={onClose} className="p-1 rounded-lg hover:opacity-75"><X className="w-4 h-4" /></button>
        </div>
    )
}

function SubAdminModal({ mode = 'add', subAdmin = null, onClose, onSubmit, isSubmitting, formErrors = {} }) {
    const isEdit = mode === 'edit' && subAdmin
    const [name, setName] = useState(isEdit ? (subAdmin.name || '') : '')
    const [email, setEmail] = useState(isEdit ? (subAdmin.email || '') : '')
    const [password, setPassword] = useState('')

    const handleSubmit = (e) => {
        e.preventDefault()
        const payload = { name, email }
        if (password) payload.password = password
        if (isEdit) {
            onSubmit(subAdmin.id, payload)
        } else {
            onSubmit(payload)
        }
    }

    return (
        <div
            className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4 animate-fade-in"
            onClick={e => e.target === e.currentTarget && onClose()}
        >
            <div className="bg-white rounded-2xl shadow-2xl w-full max-w-md overflow-hidden border border-[#EAE8E2]" dir="rtl">
                <div className="flex items-center justify-between px-6 py-4 border-b border-[#EAE8E2] bg-[#FAF9F6]">
                    <div className="flex items-center gap-2.5">
                        <div className="w-9 h-9 rounded-xl bg-[#EEF4F1] text-[#2E5A44] flex items-center justify-center">
                            <ShieldCheck className="w-5 h-5" />
                        </div>
                        <h3 className="text-base font-bold text-[#1A2D23]">
                            {isEdit ? 'تعديل بيانات الموظف' : 'إضافة موظف جديد'}
                        </h3>
                    </div>
                    <button onClick={onClose} className="p-1.5 rounded-lg hover:bg-white transition-colors">
                        <X className="w-5 h-5 text-[#9A978F]" />
                    </button>
                </div>

                <form onSubmit={handleSubmit} className="p-6 space-y-4 text-right">
                    <div>
                        <label className={LABEL_CLS}>اسم الموظف *</label>
                        <input
                            type="text"
                            placeholder="أدخل اسم الموظف"
                            value={name}
                            onChange={e => setName(e.target.value)}
                            required
                            className={INPUT_CLS}
                        />
                        {formErrors.name && <p className="text-xs text-red-500 mt-1">{formErrors.name[0]}</p>}
                    </div>

                    <div>
                        <label className={LABEL_CLS}>البريد الإلكتروني *</label>
                        <input
                            type="email"
                            placeholder="example@store.com"
                            value={email}
                            onChange={e => setEmail(e.target.value)}
                            required
                            className={INPUT_CLS}
                            dir="ltr"
                        />
                        {formErrors.email && <p className="text-xs text-red-500 mt-1">{formErrors.email[0]}</p>}
                    </div>

                    <div>
                        <label className={LABEL_CLS}>
                            {isEdit ? 'كلمة المرور الجديدة (اختياري)' : 'كلمة المرور *'}
                        </label>
                        <input
                            type="password"
                            value={password}
                            onChange={e => setPassword(e.target.value)}
                            placeholder={isEdit ? 'اتركه فارغاً للإبقاء على كلمة المرور الحالية' : 'كلمة مرور الحساب (6 أحرف على الأقل)'}
                            required={!isEdit}
                            minLength={6}
                            className={INPUT_CLS}
                        />
                        {formErrors.password && <p className="text-xs text-red-500 mt-1">{formErrors.password[0]}</p>}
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
                            className="px-5 py-2 rounded-xl text-sm font-bold text-white transition-all disabled:opacity-60 flex items-center gap-2"
                            style={{ backgroundColor: '#2E5A44' }}
                        >
                            {!isEdit && <Plus className="w-4 h-4" />}
                            {isSubmitting ? 'جارٍ الحفظ...' : (isEdit ? 'حفظ التغييرات' : 'تسجيل الموظف')}
                        </button>
                    </div>
                </form>
            </div>
        </div>
    )
}

export default function SubAdminsIndex() {
    const queryClient = useQueryClient()
    const [search, setSearch] = useState('')
    const [isAddOpen, setIsAddOpen] = useState(false)
    const [editTarget, setEditTarget] = useState(null)
    const [notice, setNotice] = useState(null)
    const [formErrors, setFormErrors] = useState({})

    // Fetch Sub-Admins
    const { data: subAdminsData, isLoading } = useQuery({
        queryKey: ['sub-admins', search],
        queryFn: async () => {
            const res = await api.get('/sub-admins', { params: { search: search || undefined } })
            return res.data
        },
    })

    const subAdmins = subAdminsData?.data || []

    // Mutations
    const addMutation = useMutation({
        mutationFn: async (payload) => {
            const res = await api.post('/sub-admins', payload)
            return res.data
        },
        onSuccess: (data) => {
            queryClient.invalidateQueries({ queryKey: ['sub-admins'] })
            setIsAddOpen(false)
            setFormErrors({})
            setNotice({ text: data.message || 'تم إضافة الموظف بنجاح', type: 'success' })
        },
        onError: (err) => {
            const errData = err.response?.data
            if (errData?.errors) {
                setFormErrors(errData.errors)
            } else {
                setNotice({ text: errData?.message || 'حدث خطأ أثناء إضافة الموظف', type: 'error' })
            }
        }
    })

    const editMutation = useMutation({
        mutationFn: async ({ id, payload }) => {
            const res = await api.put(`/sub-admins/${id}`, payload)
            return res.data
        },
        onSuccess: (data) => {
            queryClient.invalidateQueries({ queryKey: ['sub-admins'] })
            setEditTarget(null)
            setFormErrors({})
            setNotice({ text: data.message || 'تم تعديل بيانات الموظف بنجاح', type: 'success' })
        },
        onError: (err) => {
            const errData = err.response?.data
            if (errData?.errors) {
                setFormErrors(errData.errors)
            } else {
                setNotice({ text: errData?.message || 'حدث خطأ أثناء تعديل الموظف', type: 'error' })
            }
        }
    })

    const deleteMutation = useMutation({
        mutationFn: async (id) => {
            const res = await api.delete(`/sub-admins/${id}`)
            return res.data
        },
        onSuccess: (data) => {
            queryClient.invalidateQueries({ queryKey: ['sub-admins'] })
            setNotice({ text: data.message || 'تم حذف الموظف بنجاح', type: 'success' })
        },
        onError: (err) => {
            setNotice({ text: err.response?.data?.message || 'حدث خطأ أثناء حذف الموظف', type: 'error' })
        }
    })

    const handleDelete = async (id, name) => {
        const ok = await showConfirm({
            title: 'حذف الموظف',
            message: `هل أنت متأكد من حذف الموظف: ${name}؟`,
            confirmLabel: 'حذف',
        })
        if (ok) {
            deleteMutation.mutate(id)
        }
    }

    const formatCreatedDate = (iso) => {
        if (!iso) return 'موظف إداري'
        try {
            return `منذ ${new Date(iso).toLocaleDateString('ar-EG', { year: 'numeric', month: 'short', day: 'numeric' })}`
        } catch {
            return 'موظف إداري'
        }
    }

    return (
        <AppLayout title="إدارة الموظفين" subtitle={`${subAdmins.length} موظف مسجل بالنظام`}>
            <div className="space-y-5" dir="rtl">
                <Notice message={notice?.text} type={notice?.type} onClose={() => setNotice(null)} />

                {/* Toolbar */}
                <div className="bg-white rounded-2xl p-4 sm:p-5 border border-[#EAE8E2] flex flex-col md:flex-row items-center justify-between gap-4">
                    <div className="flex flex-col sm:flex-row items-center gap-3 w-full md:w-auto">
                        <SearchInput
                            placeholder="ابحث باسم الموظف أو البريد الإلكتروني..."
                            value={search}
                            onChange={(e) => setSearch(e.target.value)}
                            className="w-full sm:w-80"
                        />
                    </div>
                    <div className="flex items-center gap-3 w-full md:w-auto justify-between md:justify-end">
                        <span className="text-xs font-bold px-3 py-1.5 rounded-xl bg-[#FAF9F6] border border-[#EAE8E2] text-[#7C7870]">
                            إجمالي الموظفين: <span className="text-[#2E5A44]">{subAdmins.length}</span>
                        </span>
                        <button
                            onClick={() => {
                                setFormErrors({})
                                setIsAddOpen(true)
                            }}
                            className="px-5 py-2.5 rounded-xl font-bold text-sm text-white transition-all hover:opacity-95 active:scale-95 flex items-center justify-center gap-2"
                            style={{ backgroundColor: '#2E5A44' }}
                        >
                            <Plus className="w-4.5 h-4.5" />
                            إضافة موظف
                        </button>
                    </div>
                </div>

                {/* Cards Grid (matching Customers & Suppliers layout) */}
                {isLoading ? (
                    <div className="bg-white rounded-2xl border border-[#EAE8E2] p-12 text-center text-[#7C7870]">
                        <div className="flex justify-center items-center gap-2">
                            <div className="w-5 h-5 border-2 border-[#2E5A44] border-t-transparent rounded-full animate-spin" />
                            <span className="font-bold text-sm">جاري تحميل قائمة الموظفين...</span>
                        </div>
                    </div>
                ) : subAdmins.length === 0 ? (
                    <div className="bg-white rounded-2xl border border-[#EAE8E2] p-12 text-center text-[#7C7870]">
                        <Shield className="w-10 h-10 mx-auto mb-3 text-[#B8B5AE]" />
                        <p className="font-bold">لا يوجد موظفون مطابقون للبحث أو مسجلون بالنظام حالياً.</p>
                    </div>
                ) : (
                    <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4 sm:gap-5">
                        {subAdmins.map((subAdmin, i) => (
                            <div
                                key={subAdmin.id}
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
                                        <span className="text-[11px] font-bold px-2.5 py-1 rounded-full bg-[#EEF4F1] text-[#2E5A44] border border-[#ADCBBB]">
                                            Sub Admin
                                        </span>
                                        <div className="flex items-center gap-3">
                                            <div
                                                className="w-12 h-12 rounded-full flex items-center justify-center text-white text-lg font-bold shadow-sm flex-shrink-0"
                                                style={{ background: 'linear-gradient(135deg, #559476, #2E5A44)' }}
                                            >
                                                {(subAdmin.name || 'م').charAt(0)}
                                            </div>
                                            <div className="text-right">
                                                <h3 className="text-sm font-bold text-[#1A2D23]">{subAdmin.name}</h3>
                                                <p className="text-xs text-[#B8B5AE] flex items-center gap-1 mt-0.5">
                                                    <Calendar className="w-3 h-3" />
                                                    <span>{formatCreatedDate(subAdmin.created_at)}</span>
                                                </p>
                                            </div>
                                        </div>
                                    </div>

                                    {/* Employee Details Box */}
                                    <div className="bg-[#FAF9F6] p-3 rounded-xl mb-4 space-y-2 text-sm text-[#7C7870]">
                                        <div className="flex items-center gap-2">
                                            <Mail className="w-4 h-4 text-[#2E5A44] flex-shrink-0" />
                                            <span className="font-medium text-[#1A2D23] truncate" dir="ltr">{subAdmin.email}</span>
                                        </div>
                                        <div className="flex items-center gap-2 text-xs">
                                            <ShieldCheck className="w-4 h-4 text-[#2E5A44] flex-shrink-0" />
                                            <span>صلاحية موظف مساعد (إدارة النظام)</span>
                                        </div>
                                    </div>
                                </div>

                                {/* Action Buttons Footer */}
                                <div className="flex items-center justify-end gap-2 pt-3 border-t border-[#EAE8E2]">
                                    <button
                                        onClick={() => {
                                            setFormErrors({})
                                            setEditTarget(subAdmin)
                                        }}
                                        className="px-3 py-2 rounded-xl bg-[#FAF9F6] text-[#7C7870] hover:text-[#2E5A44] transition-all hover:bg-[#EEF4F1] flex items-center justify-center gap-1.5 text-xs font-bold"
                                        title="تعديل"
                                    >
                                        <Edit2 className="w-4 h-4" />
                                        <span>تعديل</span>
                                    </button>
                                    <button
                                        onClick={() => handleDelete(subAdmin.id, subAdmin.name)}
                                        className="p-2 rounded-xl bg-[#FAF9F6] text-[#7C7870] hover:text-[#C0392B] transition-all hover:bg-[#FDEEEC] flex items-center justify-center"
                                        title="حذف"
                                    >
                                        <Trash2 className="w-4 h-4" />
                                    </button>
                                </div>
                            </div>
                        ))}
                    </div>
                )}

                {/* Add Employee Modal */}
                {isAddOpen && (
                    <SubAdminModal
                        mode="add"
                        onClose={() => setIsAddOpen(false)}
                        onSubmit={(payload) => addMutation.mutate(payload)}
                        isSubmitting={addMutation.isPending}
                        formErrors={formErrors}
                    />
                )}

                {/* Edit Employee Modal */}
                {editTarget && (
                    <SubAdminModal
                        mode="edit"
                        subAdmin={editTarget}
                        onClose={() => setEditTarget(null)}
                        onSubmit={(id, payload) => editMutation.mutate({ id, payload })}
                        isSubmitting={editMutation.isPending}
                        formErrors={formErrors}
                    />
                )}
            </div>
        </AppLayout>
    )
}
