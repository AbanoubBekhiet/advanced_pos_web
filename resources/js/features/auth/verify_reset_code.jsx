import { useState, useEffect } from 'react'
import { Link } from '@inertiajs/react'
import { Lock, ArrowLeft } from 'lucide-react'
import api from '../../shared/services/api'

export default function VerifyResetCode() {
    const [code, setCode] = useState('')
    const [password, setPassword] = useState('')
    const [passwordConfirmation, setPasswordConfirmation] = useState('')
    const [error, setError] = useState(null)
    const [success, setSuccess] = useState(null)
    const [processing, setProcessing] = useState(false)

    useEffect(() => {
        try {
            const notice = sessionStorage.getItem('reset_password_notice')
            if (notice) {
                setSuccess(notice)
                sessionStorage.removeItem('reset_password_notice')
            }
        } catch { /* ignore */ }
    }, [])

    const handleSubmit = async (e) => {
        e.preventDefault()
        setProcessing(true)
        setError(null)
        try {
            const res = await api.post('/auth/verify-reset-code', {
                code: code.trim(),
                password,
                password_confirmation: passwordConfirmation,
            })
            if (res.data?.success) {
                setSuccess(res.data.message || 'تم تغيير كلمة المرور بنجاح.')
                setTimeout(() => {
                    window.location.href = '/login'
                }, 900)
            } else {
                setError(res.data?.message || 'حدث خطأ أثناء التحقق')
            }
        } catch (err) {
            const d = err.response?.data
            const firstErr = d?.errors ? Object.values(d.errors)[0]?.[0] : null
            setError(firstErr || d?.message || 'رمز التحقق غير صحيح أو البيانات غير صالحة')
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
                        تأكيد رمز التحقق
                    </h1>
                    <p className="text-xs mt-1 font-medium" style={{ color: '#9A978F' }}>
                        أدخل الرمز المكون من 6 أرقام وكلمة المرور الجديدة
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
                <form onSubmit={handleSubmit} className="space-y-4">
                    <div>
                        <label className="block text-sm font-semibold mb-2" style={{ color: '#5C5950' }}>
                            رمز التحقق (6 خانات)
                        </label>
                        <input
                            type="text"
                            maxLength={6}
                            value={code}
                            onChange={(e) => setCode(e.target.value)}
                            placeholder="------"
                            className="w-full py-3.5 rounded-xl text-xl font-bold text-center tracking-[0.4em] uppercase transition-all duration-200 focus:outline-none"
                            style={{
                                backgroundColor: '#F4F3EF',
                                border: '1px solid #E2E0DA',
                                color: '#1A2D23',
                            }}
                            required
                            autoFocus
                        />
                    </div>

                    <div>
                        <label className="block text-sm font-semibold mb-2" style={{ color: '#5C5950' }}>
                            كلمة المرور الجديدة
                        </label>
                        <div className="relative">
                            <input
                                type="password"
                                value={password}
                                onChange={(e) => setPassword(e.target.value)}
                                className="w-full pl-4 pr-12 py-3 rounded-xl text-sm transition-all duration-200 focus:outline-none font-bold"
                                style={{
                                    backgroundColor: '#F4F3EF',
                                    border: '1px solid #E2E0DA',
                                    color: '#1A2D23',
                                }}
                                required
                                minLength={6}
                            />
                            <Lock
                                className="absolute right-4 top-1/2 -translate-y-1/2 w-4.5 h-4.5"
                                style={{ color: '#B8B5AE' }}
                            />
                        </div>
                    </div>

                    <div>
                        <label className="block text-sm font-semibold mb-2" style={{ color: '#5C5950' }}>
                            تأكيد كلمة المرور الجديدة
                        </label>
                        <div className="relative">
                            <input
                                type="password"
                                value={passwordConfirmation}
                                onChange={(e) => setPasswordConfirmation(e.target.value)}
                                className="w-full pl-4 pr-12 py-3 rounded-xl text-sm transition-all duration-200 focus:outline-none font-bold"
                                style={{
                                    backgroundColor: '#F4F3EF',
                                    border: '1px solid #E2E0DA',
                                    color: '#1A2D23',
                                }}
                                required
                                minLength={6}
                            />
                            <Lock
                                className="absolute right-4 top-1/2 -translate-y-1/2 w-4.5 h-4.5"
                                style={{ color: '#B8B5AE' }}
                            />
                        </div>
                    </div>

                    <div className="pt-2 space-y-2">
                        <button
                            type="submit"
                            disabled={processing}
                            className="w-full py-3.5 rounded-xl font-bold text-white transition-all duration-200 hover:opacity-95 active:scale-[0.98] shadow-md disabled:opacity-50"
                            style={{
                                backgroundColor: '#2E5A44',
                                boxShadow: '0 4px 12px rgba(46,90,68,0.25)',
                            }}
                        >
                            {processing ? 'جاري التحقق والتحديث...' : 'تأكيد وتغيير كلمة المرور'}
                        </button>
                        <Link
                            href="/auth/reset-password"
                            className="w-full py-3 rounded-xl font-bold transition-all duration-200 hover:bg-[#EAE8E2] flex items-center justify-center gap-2 border border-[#E2E0DA]"
                            style={{ color: '#5C5950' }}
                        >
                            <ArrowLeft className="w-4 h-4" />
                            تغيير البريد الإلكتروني
                        </Link>
                    </div>
                </form>
            </div>
        </div>
    )
}
