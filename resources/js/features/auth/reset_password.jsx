import { useState } from 'react'
import { Link, router } from '@inertiajs/react'
import { Mail, ArrowLeft } from 'lucide-react'
import api from '../../shared/services/api'

export default function ResetPassword() {
    const [email, setEmail] = useState('')
    const [error, setError] = useState(null)
    const [success, setSuccess] = useState(null)
    const [processing, setProcessing] = useState(false)

    const handleSubmit = async (e) => {
        e.preventDefault()
        setProcessing(true)
        setError(null)
        setSuccess(null)
        try {
            const res = await api.post('/auth/reset-password', { email: email.trim() })
            if (res.data?.success) {
                const msg = res.data.message || 'تم إرسال رمز التحقق إلى بريدك الإلكتروني بنجاح.'
                setSuccess(msg)
                try {
                    sessionStorage.setItem('reset_password_notice', msg)
                } catch { /* ignore */ }
                router.visit('/auth/verify-reset-code')
            } else {
                setError(res.data?.message || 'حدث خطأ أثناء التحقق من البريد الإلكتروني')
            }
        } catch (err) {
            const d = err.response?.data
            const firstValidationErr = d?.errors ? Object.values(d.errors)[0]?.[0] : null
            setError(firstValidationErr || d?.message || 'حدث خطأ في الاتصال بالخادم')
        } finally {
            setProcessing(false)
        }
    }

    return (
        <div
            className="min-h-screen flex flex-col items-center justify-center p-4 sm:p-6"
            dir="rtl"
            style={{ backgroundColor: '#FAF9F6' }}
        >
            <div
                className="w-full max-w-md rounded-3xl p-6 sm:p-8 transition-all duration-300 shadow-xl"
                style={{
                    backgroundColor: '#FFFFFF',
                    border: '1px solid #EAE8E2',
                    boxShadow: '0 4px 20px rgba(46, 50, 48, 0.05)',
                }}
            >
                {/* Brand / Logo */}
                <div className="flex flex-col items-center text-center mb-6">
                    <img
                        src="/logo.jpeg"
                        alt="أبو الدهب"
                        className="w-16 h-16 rounded-2xl object-cover mb-4 shadow-md border border-[#EAE8E2] bg-white"
                    />
                    <h1
                        className="text-2xl font-bold tracking-tight"
                        style={{ color: '#2E5A44', fontFamily: 'Literata, serif' }}
                    >
                        نسيت كلمة المرور؟
                    </h1>
                    <p className="text-xs mt-1 font-medium" style={{ color: '#9A978F' }}>
                        أدخل البريد الإلكتروني لحساب الأدمن أو السب أدمن لإرسال رمز التحقق لإعادة تعيين كلمة المرور
                    </p>
                </div>

                {/* Alerts */}
                {error && (
                    <div
                        className="p-4 mb-4 rounded-xl text-sm font-semibold text-center animate-fade-in"
                        style={{ backgroundColor: '#FDEEEC', color: '#922B21', border: '1px solid #E8A09A' }}
                    >
                        {error}
                    </div>
                )}
                {success && (
                    <div
                        className="p-4 mb-4 rounded-xl text-sm font-semibold text-center animate-fade-in"
                        style={{ backgroundColor: '#EBF5EF', color: '#2E5A44', border: '1px solid #ADCBBB' }}
                    >
                        {success}
                    </div>
                )}

                {/* Form */}
                <form onSubmit={handleSubmit} className="space-y-6">
                    <div>
                        <label className="block text-sm font-semibold mb-2" style={{ color: '#5C5950' }}>
                            البريد الإلكتروني
                        </label>
                        <div className="relative">
                            <input
                                type="email"
                                value={email}
                                onChange={(e) => {
                                    setEmail(e.target.value)
                                    if (error) setError(null)
                                }}
                                placeholder="name@domain.com"
                                className="w-full pl-4 pr-12 py-3 rounded-xl text-sm transition-all duration-200 focus:outline-none font-medium"
                                style={{
                                    backgroundColor: '#F4F3EF',
                                    border: '1px solid #E2E0DA',
                                    color: '#1A2D23',
                                }}
                                onFocus={(e) => {
                                    e.target.style.borderColor = '#2E5A44'
                                    e.target.style.boxShadow = '0 0 0 3px rgba(46,90,68,0.1)'
                                }}
                                onBlur={(e) => {
                                    e.target.style.borderColor = '#E2E0DA'
                                    e.target.style.boxShadow = 'none'
                                }}
                                required
                                autoFocus
                            />
                            <Mail
                                className="absolute right-4 top-1/2 -translate-y-1/2 w-4.5 h-4.5"
                                style={{ color: '#B8B5AE' }}
                            />
                        </div>
                    </div>

                    {/* Submit & Back buttons */}
                    <div className="space-y-2">
                        <button
                            type="submit"
                            disabled={processing}
                            className="w-full py-3.5 rounded-xl font-bold text-white transition-all duration-200 hover:opacity-95 active:scale-[0.98] shadow-md disabled:opacity-50"
                            style={{
                                backgroundColor: '#2E5A44',
                                boxShadow: '0 4px 12px rgba(46,90,68,0.25)',
                            }}
                        >
                            {processing ? 'جاري التحقق والإرسال...' : 'إرسال رمز التحقق'}
                        </button>
                        <Link
                            href="/auth/login"
                            className="w-full py-3 rounded-xl font-bold transition-all duration-200 hover:bg-[#EAE8E2] flex items-center justify-center gap-2 border border-[#E2E0DA]"
                            style={{ color: '#5C5950' }}
                        >
                            <ArrowLeft className="w-4 h-4" />
                            العودة لتسجيل الدخول
                        </Link>
                    </div>
                </form>
            </div>
        </div>
    )
}
