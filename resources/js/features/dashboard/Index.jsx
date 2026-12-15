import { useQuery } from '@tanstack/react-query'
import { router } from '@inertiajs/react'
import { Users, Smartphone, ArrowLeft } from 'lucide-react'
import AppLayout from '../../shared/layouts/AppLayout'
import TopProducts from './components/TopProducts'
import SalesChart from './components/SalesChart'
import api from '../../shared/services/api'

export default function DashboardIndex({
    salesData: initialSalesData,
    topProducts: initialTopProducts,
    recentOrders: initialRecentOrders,
    customerStats: initialCustomerStats,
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
        } : undefined,
        staleTime: 0,
    })

    const salesData = data?.salesData || []
    const topProducts = data?.topProducts || []
    const customerStats = data?.customerStats || { total_customers: 0, app_customers: 0, app_percentage: 0 }

    return (
        <AppLayout title="لوحة التحكم" subtitle="أهلاً بك مجدداً! إليك نظرة سريعة على أداء المتجر.">
            {isLoading ? (
                <div className="flex items-center justify-center p-12">
                    <p className="text-sm font-semibold text-[#9A978F]">جاري تحميل بيانات لوحة التحكم...</p>
                </div>
            ) : (
                <>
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
