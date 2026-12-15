import { useQuery } from '@tanstack/react-query'
import { router } from '@inertiajs/react'
import { Users, Smartphone, ArrowLeft, Package, AlertTriangle, PackageX } from 'lucide-react'
import AppLayout from '../../shared/layouts/AppLayout'
import TopProducts from './components/TopProducts'
import SalesChart from './components/SalesChart'
import api from '../../shared/services/api'

export default function DashboardIndex({
    salesData: initialSalesData,
    topProducts: initialTopProducts,
    recentOrders: initialRecentOrders,
    customerStats: initialCustomerStats,
    productStats: initialProductStats,
}) {
    const { data, isLoading } = useQuery({
        queryKey: ['dashboard'],
        queryFn: async () => {
            const res = await api.get('/dashboard')
            return res.data || {}
        },
        initialData: (initialSalesData && initialSalesData.length && initialCustomerStats) ? {
            salesData: initialSalesData,
            topProducts: initialTopProducts,
            recentOrders: initialRecentOrders,
            customerStats: initialCustomerStats,
            productStats: initialProductStats,
        } : undefined,
        staleTime: 0,
    })

    const salesData = data?.salesData || []
    const topProducts = data?.topProducts || []
    const customerStats = data?.customerStats || { total_customers: 0, app_customers: 0, app_percentage: 0 }
    const productStats = data?.productStats || { total_products: 0, low_stock_products: 0, out_of_stock_products: 0 }

    return (
        <AppLayout title="لوحة التحكم" subtitle="أهلاً بك مجدداً! إليك نظرة سريعة على أداء المتجر.">
            {isLoading ? (
                <div className="flex items-center justify-center p-12">
                    <p className="text-sm font-semibold text-[#9A978F]">جاري تحميل بيانات لوحة التحكم...</p>
                </div>
            ) : (
                <>
                    {/* Product Stats Cards */}
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4 sm:gap-5 mb-5" dir="rtl">
                        {/* Total Products */}
                        <div
                            onClick={() => router.visit('/products')}
                            className="bg-white rounded-2xl border border-[#EAE8E2] p-5 flex items-center justify-between gap-4 hover:border-[#ADCBBB] hover:shadow-md transition-all cursor-pointer group"
                        >
                            <div className="flex items-center gap-4">
                                <div className="w-13 h-13 rounded-2xl bg-[#EEF4F1] flex items-center justify-center flex-shrink-0">
                                    <Package className="w-6 h-6 text-[#2E5A44]" />
                                </div>
                                <div className="text-right">
                                    <p className="text-xs font-bold text-[#9A978F] mb-1">إجمالي المنتجات</p>
                                    <div className="flex items-baseline gap-2">
                                        <span className="text-2xl sm:text-3xl font-black text-[#1A2D23]">
                                            {productStats.total_products ?? 0}
                                        </span>
                                        <span className="text-xs font-semibold text-[#7C7870]">منتج</span>
                                    </div>
                                    <p className="text-[11px] text-[#9A978F] mt-1">عرض كل المنتجات المتاحة</p>
                                </div>
                            </div>
                            <span className="inline-flex items-center gap-1 text-xs font-bold text-[#2E5A44] opacity-75 group-hover:opacity-100 transition-opacity flex-shrink-0">
                                <span>عرض</span>
                                <ArrowLeft className="w-3.5 h-3.5" />
                            </span>
                        </div>

                        {/* Low Stock Products */}
                        <div
                            onClick={() => router.visit('/products?stock_status=low_stock')}
                            className="bg-white rounded-2xl border border-[#EAE8E2] p-5 flex items-center justify-between gap-4 hover:border-[#F5D67B] hover:shadow-md transition-all cursor-pointer group"
                        >
                            <div className="flex items-center gap-4">
                                <div className="w-13 h-13 rounded-2xl bg-[#FFF8E1] flex items-center justify-center flex-shrink-0">
                                    <AlertTriangle className="w-6 h-6 text-[#D97706]" />
                                </div>
                                <div className="text-right">
                                    <p className="text-xs font-bold text-[#9A978F] mb-1">المنتجات اللي قربت تنفذ</p>
                                    <div className="flex items-baseline gap-2 flex-wrap">
                                        <span className="text-2xl sm:text-3xl font-black text-[#D97706]">
                                            {productStats.low_stock_products ?? 0}
                                        </span>
                                        <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-[#FFF8E1] text-[#B45309] border border-[#F5D67B]">
                                            ≤ 5 قطع
                                        </span>
                                    </div>
                                    <p className="text-[11px] text-[#9A978F] mt-1">منتجات تحتاج لإعادة توريد قريباً</p>
                                </div>
                            </div>
                            <span className="inline-flex items-center gap-1 text-xs font-bold text-[#B45309] opacity-75 group-hover:opacity-100 transition-opacity flex-shrink-0">
                                <span>عرض</span>
                                <ArrowLeft className="w-3.5 h-3.5" />
                            </span>
                        </div>

                        {/* Out of Stock Products */}
                        <div
                            onClick={() => router.visit('/products?stock_status=out_of_stock')}
                            className="bg-white rounded-2xl border border-[#EAE8E2] p-5 flex items-center justify-between gap-4 hover:border-[#E8A09A] hover:shadow-md transition-all cursor-pointer group"
                        >
                            <div className="flex items-center gap-4">
                                <div className="w-13 h-13 rounded-2xl bg-[#FDEEEC] flex items-center justify-center flex-shrink-0">
                                    <PackageX className="w-6 h-6 text-[#C0392B]" />
                                </div>
                                <div className="text-right">
                                    <p className="text-xs font-bold text-[#9A978F] mb-1">المنتجات اللي نفذت</p>
                                    <div className="flex items-baseline gap-2 flex-wrap">
                                        <span className="text-2xl sm:text-3xl font-black text-[#C0392B]">
                                            {productStats.out_of_stock_products ?? 0}
                                        </span>
                                        <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-[#FDEEEC] text-[#922B21] border border-[#E8A09A]">
                                            نفذت الكمية
                                        </span>
                                    </div>
                                    <p className="text-[11px] text-[#9A978F] mt-1">منتجات رصيدها صفر بالمخزن</p>
                                </div>
                            </div>
                            <span className="inline-flex items-center gap-1 text-xs font-bold text-[#C0392B] opacity-75 group-hover:opacity-100 transition-opacity flex-shrink-0">
                                <span>عرض</span>
                                <ArrowLeft className="w-3.5 h-3.5" />
                            </span>
                        </div>
                    </div>

                    {/* Customer Stats Cards */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 sm:gap-5 mb-6" dir="rtl">
                        {/* Total Customers */}
                        <div
                            onClick={() => router.visit('/customers')}
                            className="bg-white rounded-2xl border border-[#EAE8E2] p-5 flex items-center justify-between gap-4 hover:border-[#ADCBBB] hover:shadow-md transition-all cursor-pointer group"
                        >
                            <div className="flex items-center gap-4">
                                <div className="w-13 h-13 rounded-2xl bg-[#EEF4F1] flex items-center justify-center flex-shrink-0">
                                    <Users className="w-6 h-6 text-[#2E5A44]" />
                                </div>
                                <div className="text-right">
                                    <p className="text-xs font-bold text-[#9A978F] mb-1">إجمالي العملاء</p>
                                    <div className="flex items-baseline gap-2">
                                        <span className="text-2xl sm:text-3xl font-black text-[#1A2D23]">
                                            {customerStats.total_customers ?? 0}
                                        </span>
                                        <span className="text-xs font-semibold text-[#7C7870]">عميل مسجل</span>
                                    </div>
                                    <p className="text-[11px] text-[#9A978F] mt-1">جميع العملاء بالنظام والتطبيق</p>
                                </div>
                            </div>
                            <span className="inline-flex items-center gap-1 text-xs font-bold text-[#2E5A44] opacity-75 group-hover:opacity-100 transition-opacity flex-shrink-0">
                                <span>عرض</span>
                                <ArrowLeft className="w-3.5 h-3.5" />
                            </span>
                        </div>

                        {/* App Registered Customers */}
                        <div
                            onClick={() => router.visit('/customers?source=app')}
                            className="bg-white rounded-2xl border border-[#EAE8E2] p-5 flex items-center justify-between gap-4 hover:border-[#C7D2FE] hover:shadow-md transition-all cursor-pointer group"
                        >
                            <div className="flex items-center gap-4">
                                <div className="w-13 h-13 rounded-2xl bg-[#EEF2FF] flex items-center justify-center flex-shrink-0">
                                    <Smartphone className="w-6 h-6 text-[#4338CA]" />
                                </div>
                                <div className="text-right">
                                    <p className="text-xs font-bold text-[#9A978F] mb-1">عملاء تطبيق الموبايل</p>
                                    <div className="flex items-baseline gap-2 flex-wrap">
                                        <span className="text-2xl sm:text-3xl font-black text-[#1A2D23]">
                                            {customerStats.app_customers ?? 0}
                                        </span>
                                        <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-[#EEF2FF] text-[#4338CA] border border-[#C7D2FE]">
                                            {customerStats.app_percentage ?? 0}% من العملاء
                                        </span>
                                    </div>
                                    <p className="text-[11px] text-[#9A978F] mt-1">المسجلين والمفعلين على التطبيق</p>
                                </div>
                            </div>
                            <span className="inline-flex items-center gap-1 text-xs font-bold text-[#4338CA] opacity-75 group-hover:opacity-100 transition-opacity flex-shrink-0">
                                <span>عرض</span>
                                <ArrowLeft className="w-3.5 h-3.5" />
                            </span>
                        </div>
                    </div>

                    {/* Charts Row */}
                    <div className="grid grid-cols-1 xl:grid-cols-3 gap-4 sm:gap-5 mb-7">
                        <div className="xl:col-span-2">
                            <SalesChart salesData={salesData} />
                        </div>
                        <TopProducts topProducts={topProducts} />
                    </div>

                </>
            )}
        </AppLayout>
    )
}
