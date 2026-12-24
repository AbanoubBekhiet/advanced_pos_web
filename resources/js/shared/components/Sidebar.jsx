import { useState, useMemo } from 'react'
import {
    LayoutDashboard,
    Package,
    ShoppingCart,
    ClipboardList,
    ClipboardCheck,
    Users,
    Layers,
    Scale,
    Truck,
    BarChart3,
    Plus,
    LogOut,
    Settings,
    Wallet,
    Building2,
    ShieldCheck,
    Tag,
    Bell,
    MapPin,
    EyeOff,
    SlidersHorizontal,
    Search,
    X,
    Keyboard,
} from 'lucide-react'
import api, { clearAuthToken, isAdmin } from '../services/api'

const normalizeArabic = (str = '') =>
    str
        .toLowerCase()
        .replace(/[أإآ]/g, 'ا')
        .replace(/ة/g, 'ه')
        .replace(/ى/g, 'ي')
        .trim()

const navItems = [
    { name: 'لوحة التحكم',   icon: LayoutDashboard, href: '/' },
    { name: 'المنتجات',     icon: Package,         href: '/products' },
    { name: 'التصنيفات',   icon: Layers,          href: '/categories' },
    { name: 'الوحدات',     icon: Scale,           href: '/units' },
    { name: 'العملاء',     icon: Users,           href: '/customers' },
    { name: 'حسابات العملاء', icon: Wallet,     href: '/customers-accounts' },
    { name: 'السلال النشطة', icon: ShoppingCart, href: '/active-carts' },
    { name: 'الطلبات',     icon: ClipboardList,   href: '/orders' },
    { name: 'الموردين',    icon: Truck,           href: '/suppliers' },
    { name: 'طلبات الموردين', icon: ClipboardCheck, href: '/suppliers-orders' },
    { name: 'حسابات الموردين', icon: Building2, href: '/suppliers-accounts' },
    { name: 'الموظفين', icon: ShieldCheck, href: '/staff', adminOnly: true },
    { name: 'الإحصائيات',  icon: BarChart3,       href: '/statistics', adminOnly: true },
    { name: 'العروض',      icon: Tag,             href: '/offers' },
    { name: 'الإشعارات',   icon: Bell,            href: '/notifications' },
    { name: 'المناطق',     icon: MapPin,          href: '/regions' },
    { name: 'تسوية المنتجات', icon: SlidersHorizontal, href: '/product-adjustments' },
    { name: 'المنتجات المخفية', icon: EyeOff,      href: '/hidden-products' },
    { name: 'الإعدادات',   icon: Settings,        href: '/settings', adminOnly: true },
    { name: 'اختصارات شاشة المبيعات', icon: Keyboard, href: '/shortcuts' },
]

export default function Sidebar({ collapsed, onToggle }) {
    const url = typeof window !== 'undefined' ? window.location.pathname : '/'
    const [searchQuery, setSearchQuery] = useState('')

    const visibleNavItems = useMemo(() => {
        const accessible = navItems.filter(item => !item.adminOnly || isAdmin())
        const q = normalizeArabic(searchQuery)
        if (!q) return accessible
        return accessible.filter(item =>
            normalizeArabic(item.name).includes(q) ||
            item.href.toLowerCase().includes(q)
        )
    }, [searchQuery])

    const isActive = (href) => {
        if (href === '/') return url === '/'
        return url === href || url.startsWith(href + '/')
    }

    const handleLogout = async () => {
        try {
            await api.post('/auth/logout')
        } catch (e) {
        } finally {
            clearAuthToken()
            window.location.href = '/login'
        }
    }

    return (
        <aside
            className={`
                h-full border-l transition-all duration-300 ease-in-out
                flex flex-col
                ${collapsed ? 'w-20' : 'w-60'}
            `}
            style={{ backgroundColor: '#F4F3EF', borderColor: '#E2E0DA' }}
        >
            {/* Brand */}
            <div className="flex items-center gap-3 px-5 py-5 border-b" style={{ borderColor: '#E2E0DA' }}>
                <img
                    src="/logo.jpeg"
                    alt="أبو الدهب"
                    className="w-10 h-10 rounded-xl object-cover flex-shrink-0 shadow-sm border border-[#E2E0DA] bg-white"
                />
                {!collapsed && (
                    <div className="animate-fade-in min-w-0 text-right">
                        <h1 className="text-base font-bold tracking-tight leading-tight" style={{ color: '#2E5A44' }}>
                            أبو الدهب
                        </h1>
                        <p className="text-[10px] uppercase tracking-widest" style={{ color: '#9A978F' }}>
                            منظومة الإدارة
                        </p>
                    </div>
                )}
            </div>

            {/* Sidebar Search */}
            {!collapsed && (
                <div className="px-3 pt-3 pb-1">
                    <div className="relative">
                        <Search className="w-3.5 h-3.5 text-[#9A978F] absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                        <input
                            type="text"
                            value={searchQuery}
                            onChange={(e) => setSearchQuery(e.target.value)}
                            onKeyDown={(e) => {
                                if (e.key === 'Enter' && searchQuery.trim() && visibleNavItems.length > 0) {
                                    e.preventDefault()
                                    window.location.href = visibleNavItems[0].href
                                } else if (e.key === 'Escape' && searchQuery) {
                                    setSearchQuery('')
                                }
                            }}
                            placeholder="ابحث في القوائم..."
                            className="w-full pr-8 pl-7 py-2 rounded-xl text-xs font-medium bg-white border border-[#E2E0DA] text-[#1A2D23] placeholder-[#9A978F] focus:outline-none focus:border-[#2E5A44] transition-colors text-right"
                        />
                        {searchQuery && (
                            <button
                                type="button"
                                onClick={() => setSearchQuery('')}
                                className="absolute left-2 top-1/2 -translate-y-1/2 p-0.5 rounded text-[#9A978F] hover:text-[#1A2D23] transition-colors"
                                title="مسح البحث"
                            >
                                <X className="w-3.5 h-3.5" />
                            </button>
                        )}
                    </div>
                </div>
            )}

            {/* Navigation */}
            <nav className="flex-1 py-3 px-3 space-y-0.5 overflow-y-auto">
                {visibleNavItems.map((item) => {
                    const active = isActive(item.href)
                    return (
                        <a
                            key={item.name}
                            href={item.href}
                            className={`
                                group flex items-center gap-3 px-3 py-2.5 rounded-xl
                                transition-all duration-200
                                ${collapsed ? 'justify-center' : ''}
                            `}
                            style={active
                                ? { backgroundColor: '#D5E6DC', color: '#2E5A44' }
                                : { color: '#5C5950' }
                            }
                            onMouseEnter={e => { if (!active) e.currentTarget.style.backgroundColor = '#EAE8E2' }}
                            onMouseLeave={e => { if (!active) e.currentTarget.style.backgroundColor = 'transparent' }}
                            title={collapsed ? item.name : undefined}
                        >
                            <item.icon
                                className="w-5 h-5 flex-shrink-0 transition-colors"
                                style={{ color: active ? '#2E5A44' : '#7C7870' }}
                            />
                            {!collapsed && (
                                <span className={`text-sm animate-fade-in ${active ? 'font-bold' : 'font-medium'}`}>
                                    {item.name}
                                </span>
                            )}
                        </a>
                    )
                })}
                {!collapsed && visibleNavItems.length === 0 && (
                    <div className="py-6 px-3 text-center text-xs text-[#9A978F]">
                        لا توجد قوائم مطابقة
                    </div>
                )}
            </nav>

            {/* Bottom Section */}
            <div className="px-3 pb-3 space-y-1">
                {/* New Order CTA */}
                <a
                    href="/pos"
                    className={`
                        flex items-center justify-center gap-2 py-3 rounded-xl
                        font-bold text-sm text-white transition-all duration-200
                        hover:opacity-90 active:scale-[0.97] shadow-md
                        ${collapsed ? 'px-2' : 'px-4'}
                    `}
                    style={{ backgroundColor: '#2E5A44', boxShadow: '0 4px 12px rgba(46,90,68,0.3)' }}
                >
                    <Plus className="w-5 h-5" />
                    {!collapsed && <span>طلب جديد</span>}
                </a>

                <div className="pt-2 border-t mt-2 space-y-0.5" style={{ borderColor: '#E2E0DA' }}>
                    {!collapsed && (
                        <button
                            onClick={handleLogout}
                            className="w-full flex items-center gap-3 px-3 py-2 rounded-xl text-sm font-medium transition-colors hover:bg-[#EAE8E2] text-right"
                            style={{ color: '#7C7870' }}
                        >
                            <LogOut className="w-4.5 h-4.5" style={{ color: '#9A978F' }} />
                            تسجيل الخروج
                        </button>
                    )}
                </div>
            </div>
        </aside>
    )
}

