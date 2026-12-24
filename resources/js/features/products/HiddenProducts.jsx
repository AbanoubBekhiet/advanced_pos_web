import { useState, useRef, useEffect, useCallback } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { Link } from '@inertiajs/react'
import AppLayout from '../../shared/layouts/AppLayout'
import { SearchInput, showConfirm } from '../../shared/components'
import CategoryFilter from './components/CategoryFilter'
import { Eye, EyeOff, Trash2, X, ArrowRight, Package, RotateCcw } from 'lucide-react'
import api, { getLogoUrl } from '../../shared/services/api'

export default function HiddenProducts() {
    const queryClient = useQueryClient()
    const [alert, setAlert] = useState(null)
    const [search, setSearch] = useState('')
    const [selectedCategory, setSelectedCategory] = useState('all')

    const [page, setPage] = useState(1)
    const [allProducts, setAllProducts] = useState([])
    const [hasMore, setHasMore] = useState(true)
    const [isLoadingMore, setIsLoadingMore] = useState(false)
    const loadMoreRef = useRef(null)

    useEffect(() => {
        setAllProducts([])
        setHasMore(true)
        setPage(1)
    }, [search, selectedCategory])

    const fetchHiddenProducts = useCallback(async (pageNum) => {
        const res = await api.get('/products/hidden', {
            params: {
                search: search || undefined,
                category_id: selectedCategory !== 'all' ? selectedCategory : undefined,
                page: pageNum,
            },
        })
        return res.data
    }, [search, selectedCategory])

    const { data: hiddenData, isLoading } = useQuery({
        queryKey: ['hidden-products', search, selectedCategory],
        queryFn: async () => fetchHiddenProducts(1),
        staleTime: 0,
    })

    useEffect(() => {
        if (!hiddenData) return
        setAllProducts(hiddenData.products?.data || [])
        setHasMore(!!hiddenData.products?.next_page)
    }, [hiddenData])

    useEffect(() => {
        if (!loadMoreRef.current) return
        const observer = new IntersectionObserver(
            (entries) => {
                if (entries[0].isIntersecting && hasMore && !isLoadingMore && !isLoading) {
                    const nextPage = page + 1
                    setIsLoadingMore(true)
                    fetchHiddenProducts(nextPage)
                        .then((res) => {
                            const more = res.products?.data || []
                            setAllProducts((prev) => [...prev, ...more])
                            setHasMore(!!res.products?.next_page)
                            setPage(nextPage)
                            setIsLoadingMore(false)
                        })
                        .catch(() => setIsLoadingMore(false))
                }
            },
            { threshold: 0.1 }
        )
        observer.observe(loadMoreRef.current)
        return () => observer.disconnect()
    }, [hasMore, isLoadingMore, isLoading, page, fetchHiddenProducts])

    const { data: categoriesData = [] } = useQuery({
        queryKey: ['categories'],
        queryFn: async () => {
            const res = await api.get('/categories')
            return res.data.categories || []
        },
    })

    const categories = categoriesData.length ? categoriesData : (hiddenData?.categories || [])
    const totalCount = hiddenData?.total_count ?? allProducts.length

    const restoreMutation = useMutation({
        mutationFn: async (id) => {
            const res = await api.post(`/products/${id}/restore`)
            return { data: res.data, id }
        },
        onSuccess: ({ data, id }) => {
            setAllProducts((prev) => prev.filter((p) => p.id !== id))
            setAlert({ type: 'success', message: data.message || 'تم استعادة المنتج وإظهاره بنجاح!' })
            queryClient.invalidateQueries({ queryKey: ['hidden-products'] })
            queryClient.invalidateQueries({ queryKey: ['products'] })
            queryClient.invalidateQueries({ queryKey: ['pos'] })
            queryClient.invalidateQueries({ queryKey: ['offers'] })
            queryClient.invalidateQueries({ queryKey: ['categories'] })
            queryClient.invalidateQueries({ queryKey: ['dashboard'] })
        },
        onError: (err) => {
            setAlert({ type: 'error', message: err.response?.data?.message || 'حدث خطأ أثناء استعادة المنتج' })
        },
    })

    const deleteMutation = useMutation({
        mutationFn: async (id) => {
            const res = await api.delete(`/products/${id}`)
            return { data: res.data, id }
        },
        onSuccess: ({ data, id }) => {
            setAllProducts((prev) => prev.filter((p) => p.id !== id))
            setAlert({ type: 'success', message: data.message || 'تم حذف المنتج نهائياً!' })
            queryClient.invalidateQueries({ queryKey: ['hidden-products'] })
            queryClient.invalidateQueries({ queryKey: ['products'] })
            queryClient.invalidateQueries({ queryKey: ['pos'] })
            queryClient.invalidateQueries({ queryKey: ['offers'] })
            queryClient.invalidateQueries({ queryKey: ['categories'] })
            queryClient.invalidateQueries({ queryKey: ['dashboard'] })
        },
        onError: (err) => {
            setAlert({ type: 'error', message: err.response?.data?.message || 'تعذر حذف المنتج لارتباطه بفواتير مسجلة' })
        },
    })

    const handleRestore = async (product) => {
        const ok = await showConfirm({
            title: 'استعادة المنتج',
            message: `هل تريد استعادة المنتج «${product.name}» وإظهاره مرة أخرى في المنتجات والـ POS والموردين؟`,
            confirmLabel: 'استعادة',
            danger: false,
        })
        if (ok) {
            restoreMutation.mutate(product.id)
        }
    }

    const handleDelete = async (product) => {
        const ok = await showConfirm({
            title: 'حذف المنتج نهائياً',
            message: `هل أنت متأكد من محاولة الحذف النهائي للمنتج «${product.name}»؟`,
            confirmLabel: 'حذف',
        })
        if (ok) {
            deleteMutation.mutate(product.id)
        }
    }

    return (
        <AppLayout
            title="المنتجات المخفية"
            subtitle={`إجمالي ${totalCount} منتج مخفي (لا يظهر في المنتجات أو الـ POS أو الموردين أو التطبيق)`}
        >
            {alert && (
                <div
                    className="p-4 rounded-xl text-sm font-semibold text-center mb-6 border transition-all animate-fade-in relative flex items-center justify-between gap-4"
                    style={{
                        backgroundColor: alert.type === 'success' ? '#EBF5EF' : '#FDEEEC',
                        borderColor: alert.type === 'success' ? '#ADCBBB' : '#E8A09A',
                        color: alert.type === 'success' ? '#2E5A44' : '#922B21',
                    }}
                    dir="rtl"
                >
                    <span className="flex-1 text-right">{alert.message}</span>
                    <button onClick={() => setAlert(null)} className="opacity-70 hover:opacity-100 transition-opacity">
                        <X className="w-4 h-4" />
                    </button>
                </div>
            )}

            <div className="flex flex-col gap-4 mb-6" dir="rtl">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div className="flex-1 min-w-0">
                        <CategoryFilter
                            categories={categories}
                            selected={selectedCategory}
                            onChange={setSelectedCategory}
                        />
                    </div>
                    <Link
                        href="/products"
                        className="px-4 py-2.5 rounded-xl font-bold text-sm border border-[#2E5A44] text-[#2E5A44] bg-white hover:bg-[#EEF4F1] transition-all flex items-center justify-center gap-2 flex-shrink-0"
                    >
                        <ArrowRight className="w-4 h-4" />
                        العودة إلى المنتجات
                    </Link>
                </div>

                <div className="flex items-center justify-between gap-4">
                    <SearchInput
                        placeholder="البحث في المنتجات المخفية..."
                        value={search}
                        onChange={(e) => setSearch(e.target.value)}
                        className="w-full sm:w-72"
                    />
                    <div className="hidden sm:flex items-center gap-2 text-xs font-semibold px-3 py-2 rounded-xl bg-amber-50 border border-amber-200 text-amber-800">
                        <EyeOff className="w-4 h-4" />
                        <span>هذه المنتجات محفوظة في الفواتير القديمة فقط ومخفية من كافة شاشات النظام</span>
                    </div>
                </div>
            </div>

            {isLoading && allProducts.length === 0 ? (
                <div className="bg-white rounded-2xl border border-[#EAE8E2] p-12 flex flex-col items-center justify-center gap-3">
                    <div className="animate-spin w-7 h-7 border-2 border-[#2E5A44] border-t-transparent rounded-full" />
                    <span className="text-sm font-semibold text-[#7C7870]">جاري تحميل المنتجات المخفية...</span>
                </div>
            ) : allProducts.length === 0 ? (
                <div className="bg-white rounded-2xl border border-[#EAE8E2] p-12 text-center flex flex-col items-center gap-3" dir="rtl">
                    <div className="w-12 h-12 rounded-2xl bg-[#F4F3EF] flex items-center justify-center text-[#9A978F]">
                        <Package className="w-6 h-6" />
                    </div>
                    <p className="text-sm font-bold text-[#1A2D23]">لا توجد منتجات مخفية حالياً</p>
                    <p className="text-xs text-[#9A978F]">
                        عند إخفاء أي منتج من صفحة المنتجات (بدلاً من حذفه لارتباطه بفواتير)، سيظهر هنا ويمكنك استعادته في أي وقت.
                    </p>
                </div>
            ) : (
                <div className="bg-white rounded-2xl border border-[#EAE8E2] overflow-hidden text-right" dir="rtl">
                    <div className="overflow-x-auto">
                        <table className="w-full text-right">
                            <thead>
                                <tr className="border-b border-[#EAE8E2]" style={{ backgroundColor: '#FAF9F6' }}>
                                    <th className="text-center text-[11px] sm:text-xs font-semibold text-[#9A978F] px-1.5 sm:px-3 py-2.5 w-9 sm:w-14">#</th>
                                    <th className="text-right text-[11px] sm:text-xs font-semibold text-[#9A978F] px-2 sm:px-5 py-2.5">المنتج</th>
                                    <th className="text-right text-xs font-semibold text-[#9A978F] px-5 py-2.5 hidden sm:table-cell">القسم</th>
                                    <th className="text-right text-[11px] sm:text-xs font-semibold text-[#9A978F] px-2 sm:px-5 py-2.5 whitespace-nowrap">سعر الجملة</th>
                                    <th className="text-right text-xs font-semibold text-[#9A978F] px-5 py-2.5 hidden md:table-cell">المخزون</th>
                                    <th className="text-left text-[11px] sm:text-xs font-semibold text-[#9A978F] px-2 sm:px-5 py-2.5">الإجراءات</th>
                                </tr>
                            </thead>
                            <tbody>
                                {allProducts.map((product, i) => (
                                    <tr key={product.id} className="border-b border-[#FAF9F6] hover:bg-[#FAF9F6]/60 transition-colors">
                                        <td className="px-1.5 sm:px-3 py-2.5 text-center align-middle">
                                            <span className="text-[11px] sm:text-xs font-bold text-amber-800 bg-amber-50 border border-amber-200 px-1.5 sm:px-2 py-0.5 rounded-md font-mono" dir="ltr">
                                                #{i + 1}
                                            </span>
                                        </td>
                                        <td className="px-2 sm:px-5 py-2.5 align-middle">
                                            <div className="flex items-center gap-2 sm:gap-2.5 min-w-0">
                                                {product.image_url ? (
                                                    <img
                                                        src={product.image_url}
                                                        alt={product.name}
                                                        className="w-8 h-8 sm:w-9 sm:h-9 rounded-lg object-cover border border-[#EAE8E2] opacity-75 flex-shrink-0"
                                                    />
                                                ) : (
                                                    <img
                                                        src="/logo.jpeg"
                                                        alt={product.name}
                                                        className="w-8 h-8 sm:w-9 sm:h-9 rounded-lg object-contain bg-white border border-[#EAE8E2] flex-shrink-0"
                                                    />
                                                )}
                                                <div className="min-w-0 flex-1">
                                                    <div className="flex items-center gap-1.5 sm:gap-2 flex-wrap">
                                                        <span className="text-xs sm:text-sm font-bold text-[#1A2D23] break-words">{product.name}</span>
                                                        <span className="text-[10px] font-bold px-1.5 sm:px-2 py-0.5 rounded-full bg-amber-100 text-amber-800">
                                                            مخفي
                                                        </span>
                                                    </div>
                                                    <div className="flex items-center flex-wrap gap-1 mt-1 md:hidden text-[10px] font-semibold">
                                                        {product.category_name && (
                                                            <span className="sm:hidden px-1.5 py-0.5 rounded bg-[#FAF9F6] border border-[#EAE8E2] text-[#7C7870]">
                                                                {product.category_name}
                                                            </span>
                                                        )}
                                                        <span className="px-1.5 py-0.5 rounded bg-[#EBF5EF] text-[#2E5A44]">
                                                            {Number(product.stock).toLocaleString('en-US')} {product.unit}
                                                        </span>
                                                    </div>
                                                </div>
                                            </div>
                                        </td>
                                        <td className="px-5 py-2.5 text-sm text-[#7C7870] hidden sm:table-cell">{product.category_name}</td>
                                        <td className="px-2 sm:px-5 py-2.5 text-xs sm:text-sm font-bold text-[#1A2D23] whitespace-nowrap align-middle">
                                            {(Number(product.wholesale_price ?? product.price) || 0).toFixed(2)} ج
                                        </td>
                                        <td className="px-5 py-2.5 text-sm text-[#7C7870] hidden md:table-cell">
                                            {Number(product.stock).toLocaleString('en-US')} {product.unit}
                                        </td>
                                        <td className="px-2 sm:px-5 py-2.5 text-left align-middle">
                                            <div className="flex items-center justify-end gap-1 sm:gap-2">
                                                <button
                                                    type="button"
                                                    onClick={() => handleRestore(product)}
                                                    disabled={restoreMutation.isPending}
                                                    className="inline-flex items-center gap-1 sm:gap-1.5 px-2 sm:px-3 py-1 sm:py-1.5 rounded-xl text-[11px] sm:text-xs font-bold bg-[#EBF5EF] text-[#2E5A44] border border-[#ADCBBB] hover:bg-[#D5E6DC] transition-colors cursor-pointer disabled:opacity-50 whitespace-nowrap"
                                                    title="استعادة المنتج وإظهاره"
                                                >
                                                    <RotateCcw className="w-3.5 h-3.5" />
                                                    <Eye className="w-3.5 h-3.5 hidden sm:inline" />
                                                    <span>استعادة</span>
                                                </button>
                                                <button
                                                    type="button"
                                                    onClick={() => handleDelete(product)}
                                                    disabled={deleteMutation.isPending}
                                                    className="p-1.5 rounded-lg hover:bg-[#FDEEEC] text-[#7C7870] hover:text-[#C0392B] transition-colors cursor-pointer disabled:opacity-50"
                                                    title="حذف نهائي (لو غير مرتبط بفواتير)"
                                                >
                                                    <Trash2 className="w-4 h-4" />
                                                </button>
                                            </div>
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                </div>
            )}

            {hasMore && (
                <div ref={loadMoreRef} className="h-20 w-full flex items-center justify-center">
                    {isLoadingMore && (
                        <div className="flex flex-col items-center gap-2">
                            <div className="animate-spin w-6 h-6 border-2 border-[#2E5A44] border-t-transparent rounded-full" />
                            <span className="text-xs font-semibold text-[#7C7870]">جاري تحميل المزيد...</span>
                        </div>
                    )}
                </div>
            )}
        </AppLayout>
    )
}
