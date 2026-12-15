import { useState } from 'react'
import { X, ShieldCheck } from 'lucide-react'

const INPUT_CLS =
    'w-full px-3.5 py-2.5 rounded-xl text-sm transition-all focus:outline-none text-right font-medium border border-[#E2E0DA] bg-[#FAF9F6] text-[#1A2D23] focus:border-[#2E5A44]'
const LABEL_CLS = 'block text-xs font-bold mb-1.5 text-[#5C5950]'

const WAGE_LABELS = {
    daily: 'الأجر اليومي (ج.م) *',
    weekly: 'الأجر الأسبوعي (ج.م) *',
    monthly: 'الراتب الشهري (ج.م) *',
}

export default function StaffFormModal({
    mode = 'add',
    member = null,
    onClose,
    onSubmit,
    isSubmitting = false,
    formErrors = {},
}) {
    const isEdit = mode === 'edit' && Boolean(member)

    const [name, setName] = useState(isEdit ? member.name || '' : '')
    const [phone, setPhone] = useState(isEdit ? member.phone || '' : '')
    const [jobTitle, setJobTitle] = useState(isEdit ? member.job_title || '' : '')
    const [payType, setPayType] = useState(isEdit ? member.pay_type || 'monthly' : 'monthly')
    const [wageAmount, setWageAmount] = useState(isEdit ? String(member.wage_amount ?? '') : '')
    const [isActive, setIsActive] = useState(isEdit ? Boolean(member.is_active) : true)
    const [notes, setNotes] = useState(isEdit ? member.notes || '' : '')

    // Optional login registration credentials
    const [createLogin, setCreateLogin] = useState(isEdit ? Boolean(member.has_login) : false)
    const [email, setEmail] = useState(isEdit ? member.login_email || '' : '')
    const [password, setPassword] = useState('')

    const handleSubmit = (e) => {
        e.preventDefault()
        const payload = {
            type: isEdit ? (member.type || 'employee') : 'employee',
            name: name.trim(),
            phone: phone.trim() || null,
            job_title: jobTitle.trim() || null,
            pay_type: payType,
            wage_amount: parseFloat(wageAmount || 0),
            is_active: isActive,
            notes: notes.trim() || null,
            create_login: createLogin,
        }

        if (createLogin) {
            payload.email = email.trim()
            if (password) payload.password = password
        }

        if (isEdit) {
            onSubmit(member.id, payload)
        } else {
            onSubmit(payload)
        }
    }

    const titleText = isEdit ? `تعديل ملف: ${member.name}` : 'إضافة موظف جديد'

    return (
        <div
            className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4 animate-fade-in"
            onClick={(e) => e.target === e.currentTarget && onClose()}
        >
            <div
                className="bg-white rounded-2xl shadow-2xl w-full max-w-lg max-h-[92vh] flex flex-col overflow-hidden border border-[#EAE8E2]"
                dir="rtl"
            >
                <div className="flex items-center justify-between px-6 py-4 border-b border-[#EAE8E2] bg-[#FAF9F6] flex-shrink-0">
                    <div className="flex items-center gap-2.5">
                        <div className="w-9 h-9 rounded-xl bg-[#EEF4F1] flex items-center justify-center text-[#2E5A44]">
                            <ShieldCheck className="w-5 h-5" />
                        </div>
                        <h3 className="text-base font-bold text-[#1A2D23]">{titleText}</h3>
                    </div>
                    <button
                        type="button"
                        onClick={onClose}
                        className="p-1.5 rounded-lg text-[#9A978F] hover:bg-[#EAE8E2] hover:text-[#1A2D23] transition-colors"
                    >
                        <X className="w-4 h-4" />
                    </button>
                </div>

                <form onSubmit={handleSubmit} className="p-6 space-y-4 overflow-y-auto flex-1">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                        <div className="sm:col-span-2">
                            <label className={LABEL_CLS}>الاسم بالكامل *</label>
                            <input
                                type="text"
                                value={name}
                                onChange={(e) => setName(e.target.value)}
                                className={INPUT_CLS}
                                placeholder="مثال: أحمد محمد"
                                required
                            />
                            {formErrors.name && <p className="text-xs text-[#C0392B] mt-1">{formErrors.name[0]}</p>}
                        </div>

                        <div>
                            <label className={LABEL_CLS}>رقم الهاتف</label>
                            <input
                                type="text"
                                value={phone}
                                onChange={(e) => setPhone(e.target.value)}
                                className={INPUT_CLS}
                                placeholder="01xxxxxxxxx"
                                dir="ltr"
                            />
                            {formErrors.phone && <p className="text-xs text-[#C0392B] mt-1">{formErrors.phone[0]}</p>}
                        </div>

                        <div>
                            <label className={LABEL_CLS}>المسمى الوظيفي</label>
                            <input
                                type="text"
                                value={jobTitle}
                                onChange={(e) => setJobTitle(e.target.value)}
                                className={INPUT_CLS}
                                placeholder="مثال: كاشير / مخزن / توصيل"
                            />
                            {formErrors.job_title && <p className="text-xs text-[#C0392B] mt-1">{formErrors.job_title[0]}</p>}
                        </div>
                    </div>

                    {/* Pay type selector */}
                    <div>
                        <label className={LABEL_CLS}>نظام الحساب / القبض *</label>
                        <div className="grid grid-cols-3 gap-2">
                            {[
                                { key: 'daily', label: 'باليوم', sub: 'يومية' },
                                { key: 'weekly', label: 'بالأسبوع', sub: 'أسبوعي' },
                                { key: 'monthly', label: 'بالشهر', sub: 'راتب شهري' },
                            ].map((opt) => {
                                const active = payType === opt.key
                                return (
                                    <button
                                        key={opt.key}
                                        type="button"
                                        onClick={() => setPayType(opt.key)}
                                        className="p-2.5 rounded-xl text-center transition-all cursor-pointer border"
                                        style={
                                            active
                                                ? { backgroundColor: '#EEF4F1', borderColor: '#2E5A44', color: '#2E5A44' }
                                                : { backgroundColor: '#FAF9F6', borderColor: '#E2E0DA', color: '#5C5950' }
                                        }
                                    >
                                        <div className="text-xs sm:text-sm font-bold">{opt.label}</div>
                                        <div className="text-[10px] opacity-75">{opt.sub}</div>
                                    </button>
                                )
                            })}
                        </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 items-end">
                        <div>
                            <label className={LABEL_CLS}>{WAGE_LABELS[payType]}</label>
                            <input
                                type="number"
                                step="0.01"
                                min="0"
                                value={wageAmount}
                                onWheel={(e) => e.target.blur()}
                                onChange={(e) => setWageAmount(e.target.value)}
                                className={`${INPUT_CLS} font-bold`}
                                placeholder="0.00"
                                required
                            />
                            {formErrors.wage_amount && (
                                <p className="text-xs text-[#C0392B] mt-1">{formErrors.wage_amount[0]}</p>
                            )}
                        </div>

                        <label className="flex items-center justify-between p-2.5 rounded-xl border border-[#EAE8E2] bg-[#FAF9F6] cursor-pointer">
                            <span className="text-xs font-bold text-[#1A2D23]">شغال حالياً (نشط)</span>
                            <input
                                type="checkbox"
                                checked={isActive}
                                onChange={(e) => setIsActive(e.target.checked)}
                                className="w-4 h-4 accent-[#2E5A44] rounded cursor-pointer"
                            />
                        </label>
                    </div>

                    <div>
                        <label className={LABEL_CLS}>ملاحظات</label>
                        <textarea
                            rows={2}
                            value={notes}
                            onChange={(e) => setNotes(e.target.value)}
                            className={INPUT_CLS}
                            placeholder="أي تفاصيل أو ملاحظات إضافية..."
                        />
                    </div>

                    {/* Optional system login account */}
                    <div className="p-4 rounded-2xl border border-[#EAE8E2] bg-[#FAF9F6] space-y-3">
                        <label className="flex items-center justify-between gap-2 cursor-pointer">
                            <div>
                                <div className="text-xs font-bold text-[#1A2D23]">
                                    حساب تسجيل دخول للنظام (اختياري)
                                </div>
                                <div className="text-[11px] text-[#7C7870]">
                                    فعّله لو الموظف هيدخل على النظام (بالبريد الإلكتروني أو رقم الهاتف)، أو سيبه مغلقاً لو متابعة راتب فقط
                                </div>
                            </div>
                            <input
                                type="checkbox"
                                checked={createLogin}
                                onChange={(e) => setCreateLogin(e.target.checked)}
                                className="w-4 h-4 accent-[#2E5A44] rounded cursor-pointer flex-shrink-0"
                            />
                        </label>

                        {createLogin && (
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-[#E2E0DA]">
                                <div>
                                    <label className={LABEL_CLS}>
                                        البريد الإلكتروني للدخول {!phone.trim() ? '*' : '(اختياري مع الهاتف)'}
                                    </label>
                                    <input
                                        type="email"
                                        value={email}
                                        onChange={(e) => setEmail(e.target.value)}
                                        className="w-full px-3 py-2 rounded-xl text-sm border border-[#E2E0DA] bg-white text-[#1A2D23] focus:outline-none focus:border-[#2E5A44]"
                                        placeholder="employee@example.com"
                                        dir="ltr"
                                        required={createLogin && !phone.trim()}
                                    />
                                    {formErrors.email && (
                                        <p className="text-xs text-[#C0392B] mt-1">{formErrors.email[0]}</p>
                                    )}
                                </div>
                                <div>
                                    <label className={LABEL_CLS}>
                                        {isEdit && member?.has_login ? 'كلمة مرور جديدة (اختياري)' : 'كلمة المرور *'}
                                    </label>
                                    <input
                                        type="password"
                                        value={password}
                                        onChange={(e) => setPassword(e.target.value)}
                                        className="w-full px-3 py-2 rounded-xl text-sm border border-[#E2E0DA] bg-white text-[#1A2D23] focus:outline-none focus:border-[#2E5A44]"
                                        placeholder="••••••"
                                        dir="ltr"
                                        required={createLogin && !(isEdit && member?.has_login)}
                                        minLength={6}
                                    />
                                    {formErrors.password && (
                                        <p className="text-xs text-[#C0392B] mt-1">{formErrors.password[0]}</p>
                                    )}
                                </div>
                            </div>
                        )}
                    </div>

                    <div className="flex items-center justify-end gap-2.5 pt-2">
                        <button
                            type="button"
                            onClick={onClose}
                            className="px-4 py-2.5 rounded-xl text-xs font-bold border border-[#EAE8E2] text-[#5C5950] hover:bg-[#FAF9F6]"
                        >
                            إلغاء
                        </button>
                        <button
                            type="submit"
                            disabled={isSubmitting}
                            className="px-5 py-2.5 rounded-xl text-xs font-bold bg-[#2E5A44] text-white hover:bg-[#234535] disabled:opacity-50 transition-colors cursor-pointer"
                        >
                            {isSubmitting ? 'جاري الحفظ...' : isEdit ? 'حفظ التعديلات' : 'حفظ وإضافة'}
                        </button>
                    </div>
                </form>
            </div>
        </div>
    )
}
