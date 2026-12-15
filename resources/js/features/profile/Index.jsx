import { useState, useEffect } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import AppLayout from '../../shared/layouts/AppLayout'
import { User, Mail, Phone, ShieldCheck, Lock, Save, Check, AlertCircle, Eye, EyeOff, Calendar } from 'lucide-react'
import api, { getAuthUser, updateAuthUser } from '../../shared/services/api'

export default function ProfileIndex() {
    const queryClient = useQueryClient()
    const [cachedUser, setCachedUser] = useState(null)

    const [name, setName] = useState('')
    const [email, setEmail] = useState('')
    const [phone, setPhone] = useState('')

    useEffect(() => {
        const u = getAuthUser()
        if (u) {
            setCachedUser(u)
            setName(prev => prev || u.name || '')
            setEmail(prev => prev || u.email || '')
            setPhone(prev => prev || u.phone || '')
        }
    }, [])
    const [currentPassword, setCurrentPassword] = useState('')
    const [password, setPassword] = useState('')
    const [passwordConfirmation, setPasswordConfirmation] = useState('')

    const [showCurrentPwd, setShowCurrentPwd] = useState(false)
    const [showNewPwd, setShowNewPwd] = useState(false)
    const [alert, setAlert] = useState(null)
    const [errors, setErrors] = useState({})

    const { data: profileData, isLoading } = useQuery({
        queryKey: ['staff-profile'],
        queryFn: async () => {
            const res = await api.get('/auth/staff-profile')
            return res.data?.user || null
        },
    })

    useEffect(() => {
        if (!profileData) return
        setName(profileData.name || '')
        setEmail(profileData.email || '')
        setPhone(profileData.phone || '')
        updateAuthUser(profileData)
    }, [profileData])

    const updateMutation = useMutation({
        mutationFn: async (payload) => {
            const res = await api.put('/auth/staff-profile', payload)
            return res.data
        },
        onSuccess: (data) => {
            if (data?.user) {
                updateAuthUser(data.user)
                queryClient.setQueryData(['staff-profile'], data.user)
            }
            setCurrentPassword('')
            setPassword('')
            setPasswordConfirmation('')
            setErrors({})
            setAlert({ type: 'success', message: data?.message || 'تم تحديث بيانات الملف الشخصي بنجاح' })
        },
        onError: (err) => {
            const d = err.response?.data
            if (d?.errors) setErrors(d.errors)
            const firstValidationErr = d?.errors ? Object.values(d.errors)[0]?.[0] : null
            setAlert({ type: 'error', message: firstValidationErr || d?.message || 'حدث خطأ أثناء حفظ البيانات' })
        },
    })

    const handleSubmit = (e) => {
        e.preventDefault()
        setAlert(null)
        setErrors({})

        const payload = {
            name: name.trim(),
            email: email.trim(),
            phone: phone.trim() || null,
        }

        if (password) {
            payload.current_password = currentPassword
            payload.password = password
            payload.password_confirmation = passwordConfirmation
        }

        updateMutation.mutate(payload)
    }

    const user = profileData || cachedUser
    const initials = (name || user?.name || 'م').charAt(0).toUpperCase()
    const isSubAdmin = user?.role === 'sub_admin'

    return (
        <AppLayout title="الملف الشخصي" subtitle="عرض وتعديل بيانات حسابك">
            <div className="max-w-3xl mx-auto space-y-6" dir="rtl">
                {alert && (
                    <div
                        className="p-4 rounded-xl text-sm font-semibold border flex items-center gap-2.5 animate-fade-in"
                        style={{
                            backgroundColor: alert.type === 'success' ? '#EBF5EF' : '#FDEEEC',
                            borderColor: alert.type === 'success' ? '#ADCBBB' : '#E8A09A',
                            color: alert.type === 'success' ? '#2E5A44' : '#922B21',
                        }}
                    >
                        {alert.type === 'success' ? <Check className="w-4 h-4 flex-shrink-0" /> : <AlertCircle className="w-4 h-4 flex-shrink-0" />}
                        <span>{alert.message}</span>
                    </div>
                )}

                {/* Summary Card */}
                <div className="bg-white rounded-3xl border border-[#EAE8E2] p-6 sm:p-8 shadow-sm">
                    <div className="flex flex-col sm:flex-row items-center sm:items-start gap-5">
                        <div
                            className="w-20 h-20 rounded-2xl flex items-center justify-center text-white text-3xl font-bold shadow-md flex-shrink-0"
                            style={{ background: 'linear-gradient(135deg, #559476, #2E5A44)' }}
                        >
                            {initials}
                        </div>
                        <div className="flex-1 text-center sm:text-right">
                            <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2.5 mb-1.5">
                                <h1 className="text-xl font-bold text-[#1A2D23]">
                                    {name || user?.name || 'المستخدم'}
                                </h1>
                                <span
                                    className="inline-flex items-center gap-1.5 text-xs font-bold px-3 py-1 rounded-full"
                                    style={{
                                        backgroundColor: isSubAdmin ? '#FFF8E1' : '#EBF5EF',
                                        color: isSubAdmin ? '#9A6700' : '#2E5A44',
                                        border: `1px solid ${isSubAdmin ? '#F5D67B' : '#ADCBBB'}`,
                                    }}
                                >
                                    <ShieldCheck className="w-3.5 h-3.5" />
                                    {isSubAdmin ? 'موظف / سب أدمن' : 'مسؤول النظام (Admin)'}
                                </span>
                            </div>

                            <div className="flex flex-wrap items-center justify-center sm:justify-start gap-4 text-sm text-[#5C5950] mt-2">
                                <span className="inline-flex items-center gap-1.5">
                                    <Mail className="w-4 h-4 text-[#2E5A44]" />
                                    <span dir="ltr">{email || user?.email || '—'}</span>
                                </span>
                                {(phone || user?.phone) && (
                                    <span className="inline-flex items-center gap-1.5">
                                        <Phone className="w-4 h-4 text-[#2E5A44]" />
                                        <span dir="ltr">{phone || user?.phone}</span>
                                    </span>
                                )}
                                {profileData?.created_at && (
                                    <span className="inline-flex items-center gap-1.5 text-[#9A978F]">
                                        <Calendar className="w-4 h-4" />
                                        تاريخ الانضمام: {profileData.created_at}
                                    </span>
                                )}
                            </div>
                        </div>
                    </div>
                </div>

                {/* Edit Form */}
                <form onSubmit={handleSubmit} className="bg-white rounded-3xl border border-[#EAE8E2] p-6 sm:p-8 shadow-sm space-y-6">
                    <div>
                        <h2 className="text-lg font-bold text-[#1A2D23] mb-1">بيانات الحساب</h2>
                        <p className="text-xs text-[#9A978F]">يمكنك تحديث اسمك وبريدك الإلكتروني ورقم الهاتف</p>
                    </div>

                    {isLoading && !profileData ? (
                        <div className="py-8 text-center text-sm text-[#9A978F]">جاري تحميل البيانات...</div>
                    ) : (
                        <>
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                <div>
                                    <label className="block text-sm font-semibold mb-2 text-[#5C5950]">الاسم</label>
                                    <div className="relative">
                                        <input
                                            type="text"
                                            value={name}
                                            onChange={(e) => setName(e.target.value)}
                                            className="w-full pl-4 pr-11 py-3 rounded-xl text-sm font-semibold focus:outline-none border border-[#E2E0DA] bg-[#F4F3EF] text-[#1A2D23] focus:border-[#2E5A44]"
                                            required
                                        />
                                        <User className="absolute right-3.5 top-1/2 -translate-y-1/2 w-4.5 h-4.5 text-[#9A978F]" />
                                    </div>
                                    {errors.name && <p className="text-xs text-[#C0392B] mt-1">{errors.name[0]}</p>}
                                </div>

                                <div>
                                    <label className="block text-sm font-semibold mb-2 text-[#5C5950]">البريد الإلكتروني المسجل</label>
                                    <div className="relative">
                                        <input
                                            type="email"
                                            value={email}
                                            onChange={(e) => setEmail(e.target.value)}
                                            dir="ltr"
                                            className="w-full pl-4 pr-11 py-3 rounded-xl text-sm font-semibold text-right focus:outline-none border border-[#E2E0DA] bg-[#F4F3EF] text-[#1A2D23] focus:border-[#2E5A44]"
                                            required
                                        />
                                        <Mail className="absolute right-3.5 top-1/2 -translate-y-1/2 w-4.5 h-4.5 text-[#9A978F]" />
                                    </div>
                                    {errors.email && <p className="text-xs text-[#C0392B] mt-1">{errors.email[0]}</p>}
                                </div>

                                <div className="sm:col-span-2">
                                    <label className="block text-sm font-semibold mb-2 text-[#5C5950]">رقم الهاتف (اختياري)</label>
                                    <div className="relative">
                                        <input
                                            type="text"
                                            value={phone}
                                            onChange={(e) => setPhone(e.target.value)}
                                            placeholder="01xxxxxxxxx"
                                            dir="ltr"
                                            className="w-full pl-4 pr-11 py-3 rounded-xl text-sm font-semibold text-right focus:outline-none border border-[#E2E0DA] bg-[#F4F3EF] text-[#1A2D23] focus:border-[#2E5A44]"
                                        />
                                        <Phone className="absolute right-3.5 top-1/2 -translate-y-1/2 w-4.5 h-4.5 text-[#9A978F]" />
                                    </div>
                                    {errors.phone && <p className="text-xs text-[#C0392B] mt-1">{errors.phone[0]}</p>}
                                </div>
                            </div>

                            {/* Password Section */}
                            <div className="pt-5 border-t border-[#EAE8E2] space-y-4">
                                <div>
                                    <h3 className="text-base font-bold text-[#1A2D23]">تغيير كلمة المرور</h3>
                                    <p className="text-xs text-[#9A978F]">اترك الحقول فارغة إذا كنت لا تريد تغيير كلمة المرور</p>
                                </div>

                                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                                    <div>
                                        <label className="block text-xs font-semibold mb-2 text-[#5C5950]">كلمة المرور الحالية</label>
                                        <div className="relative">
                                            <input
                                                type={showCurrentPwd ? 'text' : 'password'}
                                                value={currentPassword}
                                                onChange={(e) => setCurrentPassword(e.target.value)}
                                                placeholder="••••••••"
                                                className="w-full pl-10 pr-10 py-3 rounded-xl text-sm font-semibold focus:outline-none border border-[#E2E0DA] bg-[#F4F3EF] text-[#1A2D23] focus:border-[#2E5A44]"
                                                required={Boolean(password)}
                                            />
                                            <Lock className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[#9A978F]" />
                                            <button
                                                type="button"
                                                onClick={() => setShowCurrentPwd(!showCurrentPwd)}
                                                className="absolute left-3 top-1/2 -translate-y-1/2 text-[#9A978F] hover:text-[#1A2D23]"
                                            >
                                                {showCurrentPwd ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                                            </button>
                                        </div>
                                        {errors.current_password && <p className="text-xs text-[#C0392B] mt-1">{errors.current_password[0]}</p>}
                                    </div>

                                    <div>
                                        <label className="block text-xs font-semibold mb-2 text-[#5C5950]">كلمة المرور الجديدة</label>
                                        <div className="relative">
                                            <input
                                                type={showNewPwd ? 'text' : 'password'}
                                                value={password}
                                                onChange={(e) => setPassword(e.target.value)}
                                                placeholder="6 أحرف على الأقل"
                                                className="w-full pl-10 pr-10 py-3 rounded-xl text-sm font-semibold focus:outline-none border border-[#E2E0DA] bg-[#F4F3EF] text-[#1A2D23] focus:border-[#2E5A44]"
                                            />
                                            <Lock className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[#9A978F]" />
                                            <button
                                                type="button"
                                                onClick={() => setShowNewPwd(!showNewPwd)}
                                                className="absolute left-3 top-1/2 -translate-y-1/2 text-[#9A978F] hover:text-[#1A2D23]"
                                            >
                                                {showNewPwd ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                                            </button>
                                        </div>
                                        {errors.password && <p className="text-xs text-[#C0392B] mt-1">{errors.password[0]}</p>}
                                    </div>

                                    <div>
                                        <label className="block text-xs font-semibold mb-2 text-[#5C5950]">تأكيد كلمة المرور</label>
                                        <div className="relative">
                                            <input
                                                type={showNewPwd ? 'text' : 'password'}
                                                value={passwordConfirmation}
                                                onChange={(e) => setPasswordConfirmation(e.target.value)}
                                                placeholder="••••••••"
                                                className="w-full pl-4 pr-10 py-3 rounded-xl text-sm font-semibold focus:outline-none border border-[#E2E0DA] bg-[#F4F3EF] text-[#1A2D23] focus:border-[#2E5A44]"
                                                required={Boolean(password)}
                                            />
                                            <Lock className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[#9A978F]" />
                                        </div>
                                    </div>
                                </div>
                            </div>

                            <div className="pt-2 flex justify-end">
                                <button
                                    type="submit"
                                    disabled={updateMutation.isPending}
                                    className="px-6 py-3 rounded-xl font-bold text-sm text-white transition-all hover:opacity-95 active:scale-95 flex items-center gap-2 shadow-md disabled:opacity-60"
                                    style={{ backgroundColor: '#2E5A44' }}
                                >
                                    <Save className="w-4 h-4" />
                                    {updateMutation.isPending ? 'جاري الحفظ...' : 'حفظ التغييرات'}
                                </button>
                            </div>
                        </>
                    )}
                </form>
            </div>
        </AppLayout>
    )
}
