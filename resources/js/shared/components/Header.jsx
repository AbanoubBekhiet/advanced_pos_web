import { useState, useEffect } from 'react'
import { Settings, Menu, User } from 'lucide-react'
import { getAuthUser } from '../services/api'

export default function Header({ title, subtitle, onMenuClick }) {
    const [user, setUser] = useState(null)

    useEffect(() => {
        const syncUser = () => setUser(getAuthUser())
        syncUser()
        window.addEventListener('auth-user-updated', syncUser)
        window.addEventListener('storage', syncUser)
        return () => {
            window.removeEventListener('auth-user-updated', syncUser)
            window.removeEventListener('storage', syncUser)
        }
    }, [])

    const initials = user?.name ? user.name.charAt(0).toUpperCase() : 'م'
    const roleLabel = user?.role === 'sub_admin' ? 'موظف / سب أدمن' : 'مسؤول النظام'
    const canViewSettings = user?.role === 'admin'

    return (
        <header className="sticky top-0 z-30 glass">
            <div className="flex items-center justify-between px-4 sm:px-6 lg:px-8 py-3">
                {/* Left: Mobile Menu toggle */}
                <div className="flex items-center gap-4">
                    <button
                        onClick={onMenuClick}
                        className="lg:hidden p-2 rounded-xl transition-colors hover:bg-[#EAE8E2]"
                    >
                        <Menu className="w-5 h-5" style={{ color: '#5C5950' }} />
                    </button>
                </div>

                {/* Right: Settings icon + Profile + User Avatar */}
                <div className="flex items-center gap-2">
                    {/* Profile Icon */}
                    <a
                        href="/profile"
                        className="p-2.5 rounded-xl transition-colors hover:bg-[#EAE8E2]"
                        title="الملف الشخصي"
                    >
                        <User className="w-5 h-5" style={{ color: '#5C5950' }} />
                    </a>

                    {/* Settings (Admin Only) */}
                    {canViewSettings && (
                        <a
                            href="/settings"
                            className="p-2.5 rounded-xl transition-colors hover:bg-[#EAE8E2]"
                            title="الإعدادات"
                        >
                            <Settings className="w-5 h-5" style={{ color: '#5C5950' }} />
                        </a>
                    )}

                    {/* User Avatar -> Profile Link */}
                    <a
                        href="/profile"
                        title="فتح الملف الشخصي"
                        className="flex items-center gap-3 px-2.5 py-1.5 ml-1 border-l rounded-xl transition-colors hover:bg-[#EAE8E2]"
                        style={{ borderColor: '#E2E0DA' }}
                    >
                        <div className="hidden sm:block text-right">
                            <p className="text-sm font-semibold leading-tight" style={{ color: '#1A2D23' }}>
                                {user?.name || 'المستخدم'}
                            </p>
                            <p className="text-xs" style={{ color: '#9A978F' }}>{roleLabel}</p>
                        </div>
                        <div
                            className="w-9 h-9 rounded-full flex items-center justify-center text-white text-sm font-bold shadow-sm ring-2 ring-white"
                            style={{ background: 'linear-gradient(135deg, #559476, #2E5A44)' }}
                        >
                            {initials}
                        </div>
                    </a>
                </div>
            </div>
        </header>
    )
}
