import { useState, useRef, useEffect, useCallback } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { usePage, router } from '@inertiajs/react'
import { SearchInput, showConfirm } from '../../shared/components'
import Cart from './components/Cart'
import POSProductCard from './components/POSProductCard'
import PendingCartsPanel from './components/PendingCartsPanel'
import CategoryFilter from '../products/components/CategoryFilter'
import { Minimize2, ArrowLeft, RefreshCw, ShoppingBag, Printer, X, Check, AlertCircle, RotateCcw, FileText } from 'lucide-react'
import { buildPrintHTML, silentPrint } from '../orders/components/OrderDetailsModal'
import { useBarcodeScanner, playScanBeep, normalizeBarcode } from './hooks/useBarcodeScanner'
import api, { isAdmin } from '../../shared/services/api'

const PRICE_TIERS = [
    { key: 'wholesale', label: 'جملة' },
    { key: 'super_wholesale', label: 'جملة الجملة' },
    { key: 'retail', label: 'تجزئة' },
]

function toDateTimeLocalValue(value) {
    if (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value)) {
        return value
    }
    const d = value ? new Date(value) : new Date()
    if (Number.isNaN(d.getTime())) return ''
    const pad = (n) => String(n).padStart(2, '0')
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`
}

export default function POSIndex({ 
    products: initialProducts, 
    categories: initialCategories, 
    customers: initialCustomers, 
    pendingCarts: initialPendingCarts,
    activeCart: initialActiveCart = [],
    activeCustomer: initialActiveCustomer = null,
}) {
    const { appSettings, auth } = usePage().props || {}
    const userIsAdmin = auth?.user?.role ? auth.user.role === 'admin' : isAdmin()
    const defaultPriceTier = PRICE_TIERS.some(t => t.key === appSettings?.pos_default_price_tier)
        ? appSettings.pos_default_price_tier
        : 'wholesale'
    const queryClient = useQueryClient()
    const loadMoreRef = useRef(null)
    const searchInputRef = useRef(null)
    const productButtonRefs = useRef({})
    const cartQtyRefs = useRef({})
    const cartPriceOpeners = useRef({})
    const cartActionsRef = useRef(null)
    const lastAddedProductIdRef = useRef(null)
    const lastFocusedProductIdRef = useRef(null)
    const scrollSeqRef = useRef(0)
    const [scrollCartTarget, setScrollCartTarget] = useState(null)
    const [priceTier, setPriceTier] = useState(defaultPriceTier)

    const resolveTierPrice = useCallback((product, tier) => {
        const wholesale = parseFloat(product.wholesale_price ?? product.price ?? 0)
        if (tier === 'retail' && product.retail_price != null) return parseFloat(product.retail_price)
        if (tier === 'super_wholesale' && product.super_wholesale_price != null) return parseFloat(product.super_wholesale_price)
        return wholesale
    }, [])

    const focusSearchInput = useCallback(() => {
        searchInputRef.current?.focus()
    }, [])

    useEffect(() => {
        searchInputRef.current?.focus()
    }, [])

    const [editingOrder, setEditingOrder] = useState(() => {
        if (typeof window !== 'undefined') {
            const urlParams = new URLSearchParams(window.location.search)
            return urlParams.get('editing_order') || localStorage.getItem('pos_editing_order') || null
        }
        return null
    })
    const [editingOrderId, setEditingOrderId] = useState(() => {
        if (typeof window !== 'undefined') {
            const urlParams = new URLSearchParams(window.location.search)
            return urlParams.get('original_order_id') || localStorage.getItem('pos_editing_order_id') || null
        }
        return null
    })
    const [editingOrderCreatedAt, setEditingOrderCreatedAt] = useState(() => {
        if (typeof window !== 'undefined') {
            const urlParams = new URLSearchParams(window.location.search)
            return urlParams.get('original_created_at') || localStorage.getItem('pos_editing_order_created_at') || null
        }
        return null
    })
    const [customOrderDate, setCustomOrderDate] = useState('')
    const [isOrderDateDirty, setIsOrderDateDirty] = useState(false)

    // Active cart state (persisted in database carts table)
    const [cart, setCart] = useState(() => (Array.isArray(initialActiveCart) ? initialActiveCart : []))

    const lastAddScrollAtRef = useRef(0)

    const scrollCartToItem = useCallback((itemId) => {
        if (!itemId) return
        const el = cartQtyRefs.current[itemId]
        const rowEl = el?.closest('tr') || el
        if (!rowEl) return
        const scrollContainer = rowEl.closest('.cart-items-scroll')
        if (!scrollContainer) {
            rowEl.scrollIntoView({ behavior: 'smooth', block: 'end' })
            return
        }
        // Always scroll cleanly to the real bottom (including pb-14 extra room) when targeting the last row.
        // This avoids mid-animation getBoundingClientRect() drift when adding items quickly.
        const isLastRow = !rowEl.nextElementSibling
        if (isLastRow) {
            scrollContainer.scrollTo({
                top: scrollContainer.scrollHeight,
                behavior: 'smooth',
            })
            return
        }
        const containerRect = scrollContainer.getBoundingClientRect()
        const rowRect = rowEl.getBoundingClientRect()
        const targetTop = scrollContainer.scrollTop + (rowRect.bottom - containerRect.bottom) + 44
        scrollContainer.scrollTo({
            top: Math.max(0, targetTop),
            behavior: 'smooth',
        })
    }, [])

    useEffect(() => {
        if (!scrollCartTarget?.id) return
        lastAddScrollAtRef.current = Date.now()
        let raf1 = 0
        let raf2 = 0
        raf1 = requestAnimationFrame(() => {
            raf2 = requestAnimationFrame(() => {
                scrollCartToItem(scrollCartTarget.id)
            })
        })
        return () => {
            cancelAnimationFrame(raf1)
            cancelAnimationFrame(raf2)
        }
    }, [scrollCartTarget, cart.length, scrollCartToItem])

    useEffect(() => {
        if (cart.length === 0) {
            setPriceTier(defaultPriceTier)
        }
    }, [defaultPriceTier])
    const [selectedCustomer, setSelectedCustomer] = useState(() => {
        const hasInitialItems = Array.isArray(initialActiveCart) && initialActiveCart.length > 0
        if ((hasInitialItems || editingOrder) && initialActiveCustomer) {
            return initialActiveCustomer
        }
        if (!hasInitialItems && !editingOrder && appSettings?.pos_default_customer_id && Array.isArray(initialCustomers)) {
            const defCustomer = initialCustomers.find(c => String(c.id) === String(appSettings.pos_default_customer_id))
            if (defCustomer) return defCustomer
        }
        return initialActiveCustomer || null
    })
    const [showCart, setShowCart]                 = useState(false)
    const [isCartLoaded, setIsCartLoaded]         = useState(() => (Array.isArray(initialActiveCart) && initialActiveCart.length > 0) || !!initialActiveCustomer)
    const [showFullReturnModal, setShowFullReturnModal] = useState(false)
    const hadItemsRef = useRef(false)

    useEffect(() => {
        if (typeof window !== 'undefined') {
            const urlParams = new URLSearchParams(window.location.search)
            const oId = urlParams.get('original_order_id')
            const oCreated = urlParams.get('original_created_at')
            if (oId) {
                localStorage.setItem('pos_editing_order_id', oId)
                setEditingOrderId(oId)
            }
            if (oCreated) {
                localStorage.setItem('pos_editing_order_created_at', oCreated)
                setEditingOrderCreatedAt(oCreated)
            }
        }
    }, [])

    const lastSyncedPayloadRef = useRef(null)
    const currentCartRef = useRef(cart)
    const currentCustomerRef = useRef(selectedCustomer)
    const defaultCustomerRef = useRef(null)

    useEffect(() => {
        currentCartRef.current = cart
        currentCustomerRef.current = selectedCustomer
        if (cart.length > 0) {
            hadItemsRef.current = true
        }
    }, [cart, selectedCustomer])

    // Fetch active cart and customer from database carts table on mount
    useEffect(() => {
        let isMounted = true

        // Clean up deprecated localStorage keys
        try {
            localStorage.removeItem('pos_active_cart')
            localStorage.removeItem('pos_active_customer')
        } catch (e) {}

        api.get('/pos/active-cart')
            .then(res => {
                if (!isMounted) return
                if (res.data?.success) {
                    const serverItems = Array.isArray(res.data.activeCart) ? res.data.activeCart : []
                    const serverCustomer = res.data.activeCustomer || null

                    if (serverItems.length > 0) {
                        setCart(serverItems)
                    }
                    if ((serverItems.length > 0 || editingOrder) && serverCustomer) {
                        setSelectedCustomer(serverCustomer)
                    } else if (serverItems.length === 0 && !editingOrder) {
                        if (defaultCustomerRef.current) {
                            setSelectedCustomer(defaultCustomerRef.current)
                        } else if (serverCustomer) {
                            setSelectedCustomer(serverCustomer)
                        }
                    }

                    lastSyncedPayloadRef.current = JSON.stringify({
                        customerId: serverCustomer?.id || null,
                        items: serverItems.map(item => ({
                            id: item.id,
                            quantity: item.quantity,
                            price: item.price,
                        }))
                    })
                }
                setIsCartLoaded(true)
            })
            .catch(err => {
                console.error('Failed to load active cart from database:', err)
                if (isMounted) setIsCartLoaded(true)
            })

        return () => {
            isMounted = false
        }
    }, [])

    // Debounce cart & customer sync to backend carts table
    useEffect(() => {
        if (!isCartLoaded) return

        const effectiveCustomerId = (cart.length === 0 && selectedCustomer?.id && selectedCustomer.id === defaultCustomerRef.current?.id)
            ? null
            : (selectedCustomer?.id || null)

        const currentPayload = {
            customerId: effectiveCustomerId,
            items: cart.map(item => ({
                id: item.id,
                quantity: item.quantity,
                price: item.price,
            }))
        }
        const currentPayloadStr = JSON.stringify(currentPayload)

        // Skip if already in sync with backend snapshot
        if (lastSyncedPayloadRef.current === currentPayloadStr) {
            return
        }

        const timer = setTimeout(() => {
            api.post('/pos/sync-cart', {
                customer_id: currentPayload.customerId,
                items: currentPayload.items,
            }).then(() => {
                lastSyncedPayloadRef.current = currentPayloadStr
            }).catch(err => {
                console.error('Failed to sync POS cart to database:', err)
            })
        }, 300)

        return () => clearTimeout(timer)
    }, [cart, selectedCustomer, isCartLoaded])

    // Flush any unsynced changes immediately when navigating away or closing the page
    useEffect(() => {
        const flushSync = () => {
            if (!isCartLoaded) return
            const currCart = currentCartRef.current || []
            const currCust = currentCustomerRef.current
            const effectiveCustomerId = (currCart.length === 0 && currCust?.id && currCust.id === defaultCustomerRef.current?.id)
                ? null
                : (currCust?.id || null)
            const currentPayload = {
                customerId: effectiveCustomerId,
                items: currCart.map(item => ({
                    id: item.id,
                    quantity: item.quantity,
                    price: item.price,
                }))
            }
            const currentPayloadStr = JSON.stringify(currentPayload)
            if (lastSyncedPayloadRef.current === currentPayloadStr) return

            const token = localStorage.getItem('auth_token')
            if (!token) return

            fetch('/api/pos/sync-cart', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'Accept': 'application/json',
                    'Authorization': `Bearer ${token}`
                },
                body: JSON.stringify({
                    customer_id: currentPayload.customerId,
                    items: currentPayload.items
                }),
                keepalive: true
            }).catch(() => {})
        }

        window.addEventListener('beforeunload', flushSync)
        window.addEventListener('pagehide', flushSync)

        return () => {
            window.removeEventListener('beforeunload', flushSync)
            window.removeEventListener('pagehide', flushSync)
            flushSync()
        }
    }, [isCartLoaded])

    // Receipt print preview state
    const [receipt, setReceipt]                   = useState(null)

    // Notification states
    const [notice, setNotice]                     = useState(null)
    const [scanFeedback, setScanFeedback]         = useState(null)
    const scanFeedbackTimeoutRef                  = useRef(null)
    const autoMatchTimerRef                       = useRef(null)
    const lastAutoHandledRef                      = useRef({ code: '', at: 0 })
    const inFlightBarcodeRef                      = useRef({ code: '', at: 0 })

    const showScanFeedback = useCallback((type, text, durationMs = 3500) => {
        if (scanFeedbackTimeoutRef.current) clearTimeout(scanFeedbackTimeoutRef.current)
        setScanFeedback({ type, text })
        scanFeedbackTimeoutRef.current = setTimeout(() => setScanFeedback(null), durationMs)
    }, [])

    useEffect(() => {
        return () => {
            if (scanFeedbackTimeoutRef.current) clearTimeout(scanFeedbackTimeoutRef.current)
            if (autoMatchTimerRef.current) clearTimeout(autoMatchTimerRef.current)
        }
    }, [])

    // Products filter state — typed search + selected category
    const [searchInput, setSearchInput]            = useState('')
    const [appliedSearch, setAppliedSearch]        = useState({ query: '', category_id: '' })

    // Infinite scroll page state (reset when filter changes)
    const [page, setPage]                          = useState(1)
    const [allProducts, setAllProducts]            = useState(() => {
        // Seed from SSR data
        if (initialProducts?.data) return initialProducts.data
        if (Array.isArray(initialProducts)) return initialProducts
        return []
    })
    const [hasMore, setHasMore]                    = useState(() => initialProducts?.next_page_url != null)
    const [isLoadingMore, setIsLoadingMore]        = useState(false)

    // Debounce search input → appliedSearch
    useEffect(() => {
        const t = setTimeout(() => {
            setAppliedSearch(prev => {
                if (prev.query === searchInput) return prev
                return { ...prev, query: searchInput }
            })
        }, 300)
        return () => clearTimeout(t)
    }, [searchInput])

    // When filter changes, reset product list and page
    useEffect(() => {
        setAllProducts([])
        setHasMore(true)
        setPage(1)
    }, [appliedSearch])

    // Fetch one page of products when page or filter changes
    const fetchProducts = useCallback(async (pageNum, filter) => {
        const res = await api.get('/pos', {
            params: {
                query: filter.query || undefined,
                category_id: filter.category_id || undefined,
                page: pageNum,
            }
        })
        return res.data
    }, [])

    // Load page 1 whenever filter changes (replaces initial data too when no filters)
    const { data: posData, isLoading: isPosLoading } = useQuery({
        queryKey: ['pos-meta', appliedSearch],
        queryFn: async () => fetchProducts(1, appliedSearch),
        placeholderData: (!appliedSearch.query && !appliedSearch.category_id) ? {
            products: initialProducts,
            categories: initialCategories,
            customers: initialCustomers,
            pendingCarts: initialPendingCarts,
        } : undefined,
        staleTime: 0,
    })

    // When posData page 1 arrives, seed allProducts
    useEffect(() => {
        if (!posData) return
        const data = posData.products?.data ?? (Array.isArray(posData.products) ? posData.products : [])
        setAllProducts(data)
        setHasMore(!!posData.products?.next_page_url)
        setPage(1)
    }, [posData])

    // Derived lists from posData
    const categories    = posData?.categories   || initialCategories || []
    const customers     = posData?.customers    || initialCustomers  || []
    const defaultCustomer = appSettings?.pos_default_customer_id
        ? customers.find(c => String(c.id) === String(appSettings.pos_default_customer_id)) || null
        : null
    defaultCustomerRef.current = defaultCustomer

    useEffect(() => {
        if (cart.length === 0 && selectedCustomer && defaultCustomer && selectedCustomer.id === defaultCustomer.id && selectedCustomer.balance !== defaultCustomer.balance) {
            setSelectedCustomer(defaultCustomer)
        }
    }, [defaultCustomer, cart.length, selectedCustomer])

    const cartProductIds = [...new Set(cart.map(item => Number(item.id)).filter(Boolean))].sort((a, b) => a - b)
    const cartProductIdsKey = cartProductIds.join(',')

    const { data: customerLastPrices = {} } = useQuery({
        queryKey: ['pos-customer-last-prices', selectedCustomer?.id || null, editingOrderId || null, cartProductIdsKey],
        queryFn: async () => {
            const res = await api.get('/pos/customer-last-prices', {
                params: {
                    customer_id: selectedCustomer.id,
                    product_ids: cartProductIds,
                    exclude_order_id: editingOrderId || undefined,
                }
            })
            return res.data?.prices || {}
        },
        enabled: Boolean(selectedCustomer?.id && cartProductIds.length > 0),
        staleTime: 30000,
    })

    // Re-scroll if customerLastPrices arrives right after adding an item (the "آخر بيع" badge changes row height).
    useEffect(() => {
        if (!scrollCartTarget?.id) return
        if (Date.now() - lastAddScrollAtRef.current > 1500) return
        const raf = requestAnimationFrame(() => {
            scrollCartToItem(scrollCartTarget.id)
        })
        return () => cancelAnimationFrame(raf)
    }, [customerLastPrices, scrollCartTarget, scrollCartToItem])
    const pendingCarts  = Array.isArray(posData?.pendingCarts)
        ? posData.pendingCarts
        : (posData?.pendingCarts?.data ?? (initialPendingCarts?.data ?? (Array.isArray(initialPendingCarts) ? initialPendingCarts : [])))

    // ── Infinite scroll: load next page when sentinel is visible ──
    useEffect(() => {
        if (!loadMoreRef.current) return
        const observer = new IntersectionObserver(
            (entries) => {
                if (entries[0].isIntersecting && hasMore && !isLoadingMore && !isPosLoading) {
                    const nextPage = page + 1
                    setIsLoadingMore(true)
                    fetchProducts(nextPage, appliedSearch).then(res => {
                        const more = res.products?.data ?? []
                        setAllProducts(prev => [...prev, ...more])
                        setHasMore(!!res.products?.next_page_url)
                        setPage(nextPage)
                        setIsLoadingMore(false)
                    }).catch(() => setIsLoadingMore(false))
                }
            },
            { threshold: 0.1 }
        )
        observer.observe(loadMoreRef.current)
        return () => observer.disconnect()
    }, [hasMore, isLoadingMore, isPosLoading, page, appliedSearch, fetchProducts])

    // ── Pending Carts local state — instant UI updates ──────────────────
    const [localPendingCarts, setLocalPendingCarts] = useState(() => {
        if (Array.isArray(initialPendingCarts)) return initialPendingCarts
        if (Array.isArray(initialPendingCarts?.data)) return initialPendingCarts.data
        return []
    })

    // Keep local state in sync when server data arrives (e.g. on refresh)
    useEffect(() => {
        if (!posData?.pendingCarts) return
        const fresh = Array.isArray(posData.pendingCarts)
            ? posData.pendingCarts
            : (posData.pendingCarts?.data ?? [])
        setLocalPendingCarts(fresh)
    }, [posData?.pendingCarts])

    // Save Pending Cart Mutation
    const saveCartMutation = useMutation({
        mutationFn: async (payload) => {
            const res = await api.post('/pos/pending-carts', payload)
            return res.data
        },
        onSuccess: (data) => {
            setNotice({ type: 'success', text: data.message || 'تم حفظ السلة كسلة معلقة بنجاح!' })
            setCart([])
            setSelectedCustomer(defaultCustomerRef.current)
            setPriceTier(defaultPriceTier)
            lastSyncedPayloadRef.current = JSON.stringify({ customerId: null, items: [] })
            // Optimistically add the saved cart to local list immediately
            if (data.pending_cart) {
                setLocalPendingCarts(prev => [{ ...data.pending_cart, customer: null, items: [] }, ...prev])
            }
            queryClient.invalidateQueries({ queryKey: ['pos-meta'] })
        },
        onError: (err) => {
            setNotice({ type: 'error', text: err.response?.data?.message || 'حدث خطأ أثناء حفظ السلة' })
        }
    })

    // Swap / Resume Pending Cart Mutation
    const swapCartMutation = useMutation({
        mutationFn: async (payload) => {
            const res = await api.post('/pos/pending-carts/swap', payload)
            return res.data
        },
        onSuccess: (data) => {
            if (data.resumed_cart) {
                const resumedItems = data.resumed_cart.items || []
                const resumedCustomer = data.resumed_cart.customer || null
                setCart(resumedItems)
                setSelectedCustomer(resumedCustomer || defaultCustomerRef.current)
                lastSyncedPayloadRef.current = JSON.stringify({
                    customerId: (resumedCustomer || defaultCustomerRef.current)?.id || null,
                    items: resumedItems.map(i => ({ id: i.id, quantity: i.quantity, price: i.price }))
                })
                setNotice({ type: 'success', text: 'تم استئناف السلة المعلقة!' })
            }
            queryClient.invalidateQueries({ queryKey: ['pos-meta'] })
        },
        onError: (err) => {
            setNotice({ type: 'error', text: err.response?.data?.message || 'حدث خطأ أثناء استبدال السلة' })
        }
    })

    // Complete Order Mutation
    const completeOrderMutation = useMutation({
        mutationFn: async (payload) => {
            const res = await api.post('/pos/complete-order', payload)
            return res.data
        },
        onSuccess: (data) => {
            if (data.completed_order) {
                if (appSettings?.pos_auto_print) {
                    handleDirectPrint(data.completed_order, appSettings)
                    focusSearchInput()
                } else {
                    setReceipt(data.completed_order)
                }
            }
            setCart([])
            setSelectedCustomer(defaultCustomerRef.current)
            setPriceTier(defaultPriceTier)
            lastSyncedPayloadRef.current = JSON.stringify({ customerId: null, items: [] })
            try {
                localStorage.removeItem('pos_editing_order')
                localStorage.removeItem('pos_editing_order_id')
                localStorage.removeItem('pos_editing_order_created_at')
                const url = new URL(window.location.href)
                url.searchParams.delete('editing_order')
                url.searchParams.delete('original_order_id')
                url.searchParams.delete('original_created_at')
                window.history.replaceState({}, '', url.pathname)
            } catch (e) {}
            setEditingOrder(null)
            setEditingOrderId(null)
            setEditingOrderCreatedAt(null)
            setCustomOrderDate('')
            setIsOrderDateDirty(false)
            hadItemsRef.current = false
            setNotice({ type: 'success', text: data.message || 'تم إتمام الطلب بنجاح!' })
            queryClient.invalidateQueries({ queryKey: ['pos-meta'] })
            queryClient.invalidateQueries({ queryKey: ['pos-customer-last-prices'] })
        },
        onError: (err) => {
            setNotice({ type: 'error', text: err.response?.data?.message || 'حدث خطأ أثناء إتمام الطلب' })
        }
    })

    // Delete Pending Cart Mutation
    const deletePendingCartMutation = useMutation({
        mutationFn: async (id) => {
            const res = await api.delete(`/pos/pending-carts/${id}`)
            return res.data
        },
        onMutate: (id) => {
            // Optimistically remove from local list immediately
            setLocalPendingCarts(prev => prev.filter(c => c.id !== id))
        },
        onSuccess: (data) => {
            setNotice({ type: 'success', text: data.message || 'تم حذف السلة المعلقة بنجاح!' })
            queryClient.invalidateQueries({ queryKey: ['pos-meta'] })
        },
        onError: (err, id) => {
            setNotice({ type: 'error', text: err.response?.data?.message || 'حدث خطأ أثناء حذف السلة المعلقة' })
            queryClient.invalidateQueries({ queryKey: ['pos-meta'] })
        }
    })

    // ── Cart manipulation ──────────────────────────────────────────────
    const handlePriceTierChange = (nextTier) => {
        setPriceTier(nextTier)
        let blockedItem = null
        setCart(prev => prev.map(item => {
            const candidate = resolveTierPrice(item, nextTier)
            const minPrice = item.min_price != null ? parseFloat(item.min_price) : null
            if (minPrice !== null && candidate < minPrice) {
                blockedItem = item
                return item
            }
            return { ...item, price: candidate }
        }))
        if (blockedItem) {
            setNotice({
                type: 'error',
                text: `تم الإبقاء على سعر "${blockedItem.name}" لأنه لا يمكن النزول عن الحد الأدنى (${parseFloat(blockedItem.min_price).toFixed(2)} ج)!`
            })
        }
    }

    const addToCart = (product, { fromKeyboard = false } = {}) => {
        if (product.stock <= 0) {
            setNotice({ type: 'error', text: 'المنتج نفذ من المخزون!' })
            if (!fromKeyboard) focusSearchInput()
            return
        }

        const tierPrice = resolveTierPrice(product, priceTier)
        const minPrice = product.min_price != null ? parseFloat(product.min_price) : null
        if (minPrice !== null && tierPrice < minPrice) {
            setNotice({
                type: 'error',
                text: `لا يمكن بيع "${product.name}" بسعر (${tierPrice.toFixed(2)}) أقل من الحد الأدنى (${minPrice.toFixed(2)} ج)!`
            })
            if (!fromKeyboard) focusSearchInput()
            return
        }

        lastAddedProductIdRef.current = product.id
        setCart(prev => {
            const existing = prev.find(i => i.id === product.id)
            if (existing) {
                if (existing.quantity >= product.stock) {
                    setNotice({ type: 'error', text: 'لا يمكن إضافة كمية أكبر من المخزون المتوفر!' })
                    return prev
                }
                return prev.map(i => i.id === product.id ? { ...i, quantity: i.quantity + 1 } : i)
            }
            return [...prev, { ...product, price: tierPrice, quantity: 1 }]
        })
        setScrollCartTarget({ id: product.id, seq: ++scrollSeqRef.current })

        if (fromKeyboard) {
            lastFocusedProductIdRef.current = product.id
            productButtonRefs.current[product.id]?.focus()
        } else {
            focusSearchInput()
        }
    }

    const focusProductAt = (startIndex, direction = 1) => {
        for (let i = startIndex; i >= 0 && i < allProducts.length; i += direction) {
            const candidate = allProducts[i]
            if (candidate && candidate.stock > 0) {
                const el = productButtonRefs.current[candidate.id]
                if (el) {
                    lastFocusedProductIdRef.current = candidate.id
                    el.scrollIntoView({ block: 'nearest' })
                    el.focus()
                    return true
                }
            }
        }
        return false
    }

    const focusCartItem = (targetId, field = 'price') => {
        if (!targetId) return
        if (field === 'price') {
            cartPriceOpeners.current[targetId]?.()
            return
        }
        const el = cartQtyRefs.current[targetId]
        if (el) {
            el.scrollIntoView({ behavior: 'smooth', block: 'nearest' })
            el.focus()
            el.select?.()
        }
    }

    const focusLastCartItem = () => {
        if (cart.length === 0) return
        const targetExists = cart.some(item => item.id === lastAddedProductIdRef.current)
        const targetId = targetExists ? lastAddedProductIdRef.current : cart[cart.length - 1]?.id
        focusCartItem(targetId, 'price')
    }

    const handleMoveCartItem = (currentItemId, direction, field = 'price') => {
        const currentIndex = cart.findIndex(item => item.id === currentItemId)
        if (currentIndex === -1) return
        const nextIndex = currentIndex + direction
        if (nextIndex < 0 || nextIndex >= cart.length) return
        const nextId = cart[nextIndex].id
        requestAnimationFrame(() => {
            focusCartItem(nextId, field)
        })
    }

    const handleSearchKeyDown = (e) => {
        if (e.key === 'ArrowDown') {
            e.preventDefault()
            focusProductAt(0, 1)
        } else if (e.key === 'ArrowLeft' && !searchInput && cart.length > 0) {
            e.preventDefault()
            focusLastCartItem()
        }
    }

    const handleProductKeyDown = (e, index, product) => {
        if (e.key === 'ArrowDown') {
            e.preventDefault()
            // Near the end of the loaded list: bring the infinite-scroll sentinel into view so the next page loads
            if (index >= allProducts.length - 3) {
                setTimeout(() => loadMoreRef.current?.scrollIntoView({ block: 'nearest' }), 0)
            }
            focusProductAt(index + 1, 1)
        } else if (e.key === 'ArrowUp') {
            e.preventDefault()
            if (!focusProductAt(index - 1, -1) && !e.ctrlKey) {
                focusSearchInput()
            }
        } else if (e.key === 'ArrowLeft') {
            e.preventDefault()
            lastFocusedProductIdRef.current = product.id
            focusLastCartItem()
        } else if (e.key === 'Escape') {
            e.preventDefault()
            focusSearchInput()
        }
    }

    const handleReturnToProducts = () => {
        const lastId = lastFocusedProductIdRef.current
        const product = lastId ? allProducts.find(p => p.id === lastId && p.stock > 0) : null
        const el = product ? productButtonRefs.current[product.id] : null
        if (el) {
            el.scrollIntoView({ block: 'nearest' })
            el.focus()
        } else {
            focusSearchInput()
        }
    }

    const increment = (id) => {
        setCart(prev => prev.map(i => {
            if (i.id === id) {
                if (i.quantity >= i.stock) {
                    setNotice({ type: 'error', text: 'الكمية المطلوبة تتجاوز المخزون المتوفر!' })
                    return i
                }
                return { ...i, quantity: i.quantity + 1 }
            }
            return i
        }))
        focusSearchInput()
    }

    const decrement = (id) => {
        const currentItem = cart.find(i => i.id === id)
        const willOpenFullReturn = Boolean(
            editingOrder && hadItemsRef.current && cart.length === 1 && currentItem && currentItem.quantity === 1
        )
        setCart(prev => {
            const item = prev.find(i => i.id === id)
            if (item && item.quantity === 1) {
                const nextCart = prev.filter(i => i.id !== id)
                if (editingOrder && hadItemsRef.current && nextCart.length === 0) {
                    setShowFullReturnModal(true)
                }
                return nextCart
            }
            return prev.map(i => i.id === id ? { ...i, quantity: i.quantity - 1 } : i)
        })
        if (!willOpenFullReturn) {
            focusSearchInput()
        }
    }

    const changeQuantity = (id, newQty) => {
        if (newQty <= 0) {
            setCart(prev => {
                const nextCart = prev.filter(i => i.id !== id)
                if (editingOrder && hadItemsRef.current && nextCart.length === 0) {
                    setShowFullReturnModal(true)
                }
                return nextCart
            })
            return
        }
        setCart(prev => prev.map(i => {
            if (i.id === id) {
                if (newQty > i.stock) {
                    setNotice({ type: 'error', text: `الكمية المطلوبة تتجاوز المخزون المتوفر (${i.stock})!` })
                    return { ...i, quantity: i.stock }
                }
                return { ...i, quantity: newQty }
            }
            return i
        }))
    }
    const remove = (id) => setCart(prev => {
        const nextCart = prev.filter(i => i.id !== id)
        if (editingOrder && hadItemsRef.current && nextCart.length === 0) {
            setShowFullReturnModal(true)
        }
        return nextCart
    })
    const changePrice = (id, newPrice) => {
        const target = cart.find(i => i.id === id)
        if (target && target.min_price !== null && target.min_price !== undefined) {
            const minPrice = parseFloat(target.min_price)
            if (parseFloat(newPrice) < minPrice) {
                setNotice({
                    type: 'error',
                    text: `لا يمكن بيع "${target.name}" بأقل من الحد الأدنى (${minPrice.toFixed(2)} ج)!`
                })
                return false
            }
        }
        setCart(prev => prev.map(i => i.id === id ? { ...i, price: newPrice } : i))
        return true
    }
    const clearCart = () => {
        setCart([])
        setSelectedCustomer(defaultCustomerRef.current)
        setPriceTier(defaultPriceTier)
        setCustomOrderDate('')
        setIsOrderDateDirty(false)
        lastSyncedPayloadRef.current = JSON.stringify({ customerId: null, items: [] })
        api.post('/pos/clear-cart').catch(err => {
            console.error('Failed to clear POS cart in database:', err)
        })
    }

    const handleConfirmFullReturn = () => {
        const orderNum = editingOrder
        clearCart()
        setEditingOrder(null)
        setEditingOrderId(null)
        setEditingOrderCreatedAt(null)
        hadItemsRef.current = false
        try {
            localStorage.removeItem('pos_editing_order')
            localStorage.removeItem('pos_editing_order_id')
            localStorage.removeItem('pos_editing_order_created_at')
            const url = new URL(window.location.href)
            url.searchParams.delete('editing_order')
            url.searchParams.delete('original_order_id')
            url.searchParams.delete('original_created_at')
            window.history.replaceState({}, '', url.pathname)
        } catch (e) {}
        setShowFullReturnModal(false)
        setNotice({
            type: 'success',
            text: orderNum ? `تم إرجاع الطلب (${orderNum}) بالكامل كأن لم يكن، واستعادة الكميات للمخزن بنجاح!` : 'تم إرجاع الطلب بالكامل واستعادة الكميات بنجاح!'
        })
    }

    // Save cart as pending
    const handleSaveCart = (customer) => {
        if (editingOrder) {
            setNotice({ type: 'error', text: 'لا يمكن حفظ السلة كمعلقة أثناء تعديل طلب سابق. يمكنك فقط حفظ تعديل الطلب أو إرجاعه بالكامل.' })
            return
        }
        const targetCustomer = customer || selectedCustomer
        if (!targetCustomer || !targetCustomer.id) {
            setNotice({ type: 'error', text: 'يجب اختيار عميل أولاً لحفظ السلة المعلقة' })
            return
        }
        if (cart.length === 0 || saveCartMutation.isPending) return
        const total = cart.reduce((s, i) => s + i.price * i.quantity, 0)
        const items_count = cart.reduce((s, i) => s + i.quantity, 0)

        saveCartMutation.mutate({
            customer_id: targetCustomer.id,
            items: cart.map(item => ({
                id: item.id,
                quantity: item.quantity,
                price: item.price
            })),
            total: parseFloat(total.toFixed(2)),
            items_count,
        })
    }

    // Swap / Resume pending cart
    const handleResume = (pendingCart) => {
        if (editingOrder) {
            setNotice({ type: 'error', text: `لا يمكن استئناف سلة أخرى أثناء تعديل الطلب (${editingOrder}). يرجى حفظ وتعديل الطلب أو إرجاعه أولاً.` })
            return
        }
        const total = cart.reduce((s, i) => s + i.price * i.quantity, 0)
        const items_count = cart.reduce((s, i) => s + i.quantity, 0)

        // Optimistically remove the resumed cart from the list immediately
        setLocalPendingCarts(prev => prev.filter(c => c.id !== pendingCart.id))

        if (cart.length > 0) {
            if (!selectedCustomer) {
                setNotice({ type: 'error', text: 'يرجى اختيار عميل أولاً لحفظ السلة الحالية كسلة معلقة قبل الاستبدال' })
                return
            }
            swapCartMutation.mutate({
                resume_pending_cart_id: pendingCart.id,
                customer_id: selectedCustomer.id,
                items: cart.map(item => ({
                    id: item.id,
                    quantity: item.quantity,
                    price: item.price
                })),
                total: parseFloat(total.toFixed(2)),
                items_count,
            })
        } else {
            swapCartMutation.mutate({
                resume_pending_cart_id: pendingCart.id,
            })
        }
    }

    // Complete order
    const handleCompleteOrder = (customer, paymentType = 'كاش', paidAmount = 0, orderMeta = {}) => {
        if (cart.length === 0 || completeOrderMutation.isPending) return
        const invalidMinItem = cart.find(
            i => i.min_price !== null && i.min_price !== undefined && parseFloat(i.price) < parseFloat(i.min_price)
        )
        if (invalidMinItem) {
            setNotice({
                type: 'error',
                text: `لا يمكن إتمام الطلب: سعر "${invalidMinItem.name}" أقل من الحد الأدنى (${parseFloat(invalidMinItem.min_price).toFixed(2)} ج)!`
            })
            return
        }
        const total = cart.reduce((s, i) => s + i.price * i.quantity, 0)
        const discount = parseFloat(orderMeta?.discount || 0) || 0
        const netTotal = Math.max(0, total - discount)

        completeOrderMutation.mutate({
            customer_id: customer.id,
            items: cart.map(item => ({
                id: item.id,
                quantity: item.quantity,
                price: item.price
            })),
            total_price: parseFloat(total.toFixed(2)),
            discount: parseFloat(discount.toFixed(2)),
            discount_type: orderMeta?.discount_type || 'amount',
            discount_value: orderMeta?.discount_value ?? 0,
            notes: orderMeta?.notes || '',
            payment_type: paymentType,
            paid_amount: paymentType === 'آجل' ? paidAmount : parseFloat(netTotal.toFixed(2)),
            original_order_id: editingOrderId || undefined,
            original_created_at: editingOrderCreatedAt || undefined,
            created_at: isOrderDateDirty && customOrderDate ? customOrderDate : undefined,
        })
    }

    const isSaving = saveCartMutation.isPending || swapCartMutation.isPending || completeOrderMutation.isPending
    const cartItemCount = cart.reduce((s, i) => s + i.quantity, 0)

    // ── Barcode scanner handler (global + search bar + auto exact match) ──
    const lookupAndAddBarcode = async (rawCode, meta = {}) => {
        if (isSaving || receipt) return

        const code = normalizeBarcode(rawCode)
        const fallbackCode = normalizeBarcode(meta.fallbackCode || rawCode)
        if (!code && !fallbackCode) return

        if (
            !meta.explicitSubmit &&
            inFlightBarcodeRef.current.code === code &&
            Date.now() - inFlightBarcodeRef.current.at < 500
        ) {
            return
        }
        inFlightBarcodeRef.current = { code, at: Date.now() }

        if (autoMatchTimerRef.current) {
            clearTimeout(autoMatchTimerRef.current)
            autoMatchTimerRef.current = null
        }

        if (meta.fromSearchInput && meta.isScannerBurst) {
            setSearchInput('')
            setAppliedSearch(prev => (prev.query ? { ...prev, query: '' } : prev))
        }

        try {
            const res = await api.get('/pos/barcode', {
                params: {
                    code,
                    fallback_code: fallbackCode && fallbackCode !== code ? fallbackCode : undefined,
                },
            })

            if (res.data?.found && res.data?.product) {
                lastAutoHandledRef.current = { code, at: Date.now() }
                addToCart(res.data.product)
                setSearchInput('')
                setAppliedSearch(prev => (prev.query ? { ...prev, query: '' } : prev))
                playScanBeep('success')
                const msg = `تمت إضافة "${res.data.product.name}" (${res.data.product.barcode || code})`
                setNotice({ type: 'success', text: msg })
                showScanFeedback('success', msg, 3000)
            }
        } catch (err) {
            const status = err?.response?.status
            if (meta.silentOnMiss && status === 404) return

            if (!status || (status !== 404 && status !== 422)) {
                console.error('POS barcode lookup error:', err)
                const serverErr = status
                    ? `تعذر التحقق من الباركود (${status})`
                    : 'تعذر الاتصال بالخادم للتحقق من الباركود'
                playScanBeep('error')
                setNotice({ type: 'error', text: serverErr })
                showScanFeedback('error', serverErr, 4500)
                return
            }

            const looksLikeCode = /^[A-Za-z0-9\-_.:/\[\]]{4,}$/.test(code) || /^\d{4,}$/.test(code)
            if (meta.isScannerBurst || !meta.fromSearchInput || looksLikeCode) {
                if (meta.fromSearchInput && (meta.isScannerBurst || looksLikeCode)) {
                    setSearchInput('')
                    setAppliedSearch(prev => (prev.query ? { ...prev, query: '' } : prev))
                }
                playScanBeep('error')
                const errMsg = `لا يوجد منتج بالباركود: ${code}`
                setNotice({ type: 'error', text: errMsg })
                showScanFeedback('error', errMsg, 4500)
                setTimeout(() => searchInputRef.current?.focus(), 0)
            }
        }
    }

    useBarcodeScanner({
        enabled: !isSaving && !receipt && !showFullReturnModal,
        searchInputRef,
        onScan: lookupAndAddBarcode,
    })

    // Auto-detect exact barcode entered into search input (paste, IME, or scanners without Enter)
    useEffect(() => {
        if (isSaving || receipt || showFullReturnModal) return
        const code = normalizeBarcode(searchInput)
        if (!code || !/^[A-Za-z0-9\-_.:/\[\]]{4,}$/.test(code)) return

        if (
            lastAutoHandledRef.current.code === code &&
            Date.now() - lastAutoHandledRef.current.at < 600
        ) {
            return
        }

        const localExact = allProducts.find(p => normalizeBarcode(p.barcode) === code)
        if (localExact && code.length >= 6) {
            lastAutoHandledRef.current = { code, at: Date.now() }
            addToCart(localExact)
            setSearchInput('')
            setAppliedSearch(prev => (prev.query ? { ...prev, query: '' } : prev))
            playScanBeep('success')
            const msg = `تمت إضافة "${localExact.name}" (${localExact.barcode || code})`
            setNotice({ type: 'success', text: msg })
            showScanFeedback('success', msg, 3000)
            return
        }

        if (code.length < 6) return

        if (autoMatchTimerRef.current) clearTimeout(autoMatchTimerRef.current)
        autoMatchTimerRef.current = setTimeout(() => {
            lookupAndAddBarcode(code, {
                fromSearchInput: true,
                isScannerBurst: false,
                silentOnMiss: true,
            })
        }, 200)

        return () => {
            if (autoMatchTimerRef.current) clearTimeout(autoMatchTimerRef.current)
        }
    }, [searchInput, allProducts, isSaving, receipt, showFullReturnModal])

    const handleDirectPrint = (receiptData, settings = {}) => {
        silentPrint((s) => buildPrintHTML(receiptData, s), settings)
    }

    // Print the current cart as a draft invoice: nothing is saved and stock is not deducted
    const [isPrintingDraft, setIsPrintingDraft] = useState(false)
    const handlePrintDraft = async (draftMeta = {}) => {
        if (cart.length === 0 || isPrintingDraft) return
        setIsPrintingDraft(true)
        try {
            const total = cart.reduce((s, i) => s + parseFloat(i.price || 0) * parseFloat(i.quantity || 0), 0)
            const discount = parseFloat(draftMeta?.discount || 0) || 0
            const orderLike = {
                id: 'مسودة',
                order_number: 'مسودة',
                date: new Date().toLocaleString('ar-EG'),
                customer: selectedCustomer?.name || 'عميل نقدي',
                customer_name: selectedCustomer?.name || 'عميل نقدي',
                customer_address: selectedCustomer?.address || '',
                customer_phone: selectedCustomer?.phone || '',
                products: cart,
                items: cart,
                total,
                total_price: total,
                discount,
                net_total: Math.max(0, total - discount),
                payment_type: 'مسودة',
                is_draft: true,
                paid_amount: 0,
                previous_balance: 0,
                credit_used: 0,
                notes: draftMeta?.notes || '',
            }
            await silentPrint((s) => buildPrintHTML(orderLike, s), appSettings || {})
        } catch (err) {
            setNotice({ type: 'error', text: `فشلت طباعة المسودة: ${err?.message || err}` })
        } finally {
            setIsPrintingDraft(false)
        }
    }

    const handleGoToAllOrders = async () => {
        if (editingOrder) {
            const ok = await showConfirm({
                title: 'مغادرة وضع التعديل',
                message: `أنت حالياً في وضع تعديل الطلب (${editingOrder}). هل تريد الخروج والذهاب لصفحة الطلبات؟`,
                confirmLabel: 'خروج',
                danger: false,
            })
            if (!ok) return
        }
        window.location.href = '/orders'
    }

    // Global POS shortcuts: F2 (focus search), F4 (focus first cart item price), Ctrl+Z (complete order / print receipt) & Ctrl+X (save pending cart)
    const shortcutStateRef = useRef({})
    shortcutStateRef.current = {
        receipt,
        showFullReturnModal,
        cartLength: cart.length,
        firstCartItemId: cart[0]?.id || null,
        isSaving,
        editingOrder,
        appSettings,
    }

    useEffect(() => {
        const handleGlobalKeyDown = (e) => {
            const state = shortcutStateRef.current
            if (e.key === 'Escape' && state.receipt) {
                e.preventDefault()
                setReceipt(null)
                focusSearchInput()
                return
            }

            if ((e.key === 'F2' || e.code === 'F2') && !e.ctrlKey && !e.metaKey && !e.altKey && !e.shiftKey) {
                if (state.receipt || state.showFullReturnModal) return
                e.preventDefault()
                e.stopPropagation()
                const active = document.activeElement
                if (active && active !== searchInputRef.current && typeof active.blur === 'function') {
                    active.blur()
                }
                setShowCart(false)
                focusSearchInput()
                setTimeout(() => {
                    searchInputRef.current?.focus()
                    searchInputRef.current?.select?.()
                }, 0)
                requestAnimationFrame(() => {
                    searchInputRef.current?.focus()
                    searchInputRef.current?.select?.()
                })
                return
            }

            if ((e.key === 'F4' || e.code === 'F4') && !e.ctrlKey && !e.metaKey && !e.altKey && !e.shiftKey) {
                if (state.receipt || state.showFullReturnModal || !state.firstCartItemId) return
                e.preventDefault()
                e.stopPropagation()
                const active = document.activeElement
                if (active && typeof active.blur === 'function') {
                    active.blur()
                }
                setShowCart(true)
                requestAnimationFrame(() => {
                    cartPriceOpeners.current[state.firstCartItemId]?.()
                })
                return
            }

            if (!(e.ctrlKey || e.metaKey) || e.shiftKey || e.altKey) return

            const keyLower = (e.key || '').toLowerCase()
            const isZ = e.code === 'KeyZ' || keyLower === 'z'
            const isX = e.code === 'KeyX' || keyLower === 'x'
            if (!isZ && !isX) return

            if (isZ && state.receipt) {
                e.preventDefault()
                handleDirectPrint(state.receipt, state.appSettings)
                return
            }

            if (state.receipt || state.showFullReturnModal || state.isSaving) return

            if (isZ && state.cartLength > 0) {
                e.preventDefault()
                const active = document.activeElement
                if (active && active.tagName === 'INPUT' && active !== searchInputRef.current) {
                    active.blur()
                    requestAnimationFrame(() => cartActionsRef.current?.completeOrder?.())
                } else {
                    cartActionsRef.current?.completeOrder?.()
                }
            } else if (isX && !state.editingOrder && state.cartLength > 0) {
                e.preventDefault()
                const active = document.activeElement
                if (active && active.tagName === 'INPUT' && active !== searchInputRef.current) {
                    active.blur()
                    requestAnimationFrame(() => cartActionsRef.current?.saveCart?.())
                } else {
                    cartActionsRef.current?.saveCart?.()
                }
            }
        }

        document.addEventListener('keydown', handleGlobalKeyDown, true)
        return () => document.removeEventListener('keydown', handleGlobalKeyDown, true)
    }, [focusSearchInput])

    return (
        <div className="h-screen flex flex-col overflow-hidden text-right" style={{ backgroundColor: '#FAF9F6' }} dir="rtl">
            <style dangerouslySetInnerHTML={{__html: `
                @media print {
                    body * {
                        visibility: hidden;
                    }
                    #print-receipt-area, #print-receipt-area * {
                        visibility: visible;
                    }
                    #print-receipt-area {
                        position: absolute;
                        left: 0;
                        top: 0;
                        width: 100%;
                        background: white !important;
                        box-shadow: none !important;
                        border: none !important;
                        padding: 0 !important;
                    }
                    .no-print {
                        display: none !important;
                    }
                }
            `}} />

            {/* ── Header ── */}
            <header className="flex items-center gap-3 px-4 sm:px-5 py-2.5 bg-white border-b border-[#EAE8E2] flex-shrink-0">
                {/* Back button + title */}
                <div className="flex items-center gap-2 flex-shrink-0">
                    <button
                        type="button"
                        onClick={async () => {
                            if (editingOrder) {
                                const ok = await showConfirm({
                                    title: 'مغادرة وضع التعديل',
                                    message: `أنت حالياً في وضع تعديل الطلب (${editingOrder}). هل تريد الخروج والعودة لصفحة الطلبات؟`,
                                    confirmLabel: 'خروج',
                                    danger: false,
                                })
                                if (ok) {
                                    window.location.href = '/orders'
                                }
                                return
                            }
                            window.location.href = '/orders'
                        }}
                        className="p-1.5 rounded-lg hover:bg-[#FAF9F6] transition-colors border border-[#EAE8E2] cursor-pointer"
                        title="العودة لصفحة الطلبات"
                    >
                        <ArrowLeft className="w-4 h-4 text-[#5C5950]" />
                    </button>
                    <h1 className="text-sm font-bold text-[#1A2D23] font-serif whitespace-nowrap">شاشة المبيعات</h1>
                    {editingOrder && (
                        <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#FFF8F7] border border-[#F5C2C0] text-[#C0392B] text-xs font-bold flex-shrink-0">
                            <RotateCcw className="w-3.5 h-3.5" />
                            <span>تعديل الطلب: {editingOrder}</span>
                            <button
                                type="button"
                                onClick={() => setShowFullReturnModal(true)}
                                className="text-[10px] underline hover:text-[#962D22] mr-1 cursor-pointer font-bold"
                                title="إرجاع الطلب بالكامل كأن لم يكن"
                            >
                                (إرجاع بالكامل)
                            </button>
                        </div>
                    )}
                </div>

                {/* Pending carts horizontal strip */}
                <div className="flex-1 min-w-0 flex items-center gap-2 overflow-hidden">
                    {!editingOrder ? (
                        <>
                            <span className="text-[10px] font-semibold text-[#9A978F] whitespace-nowrap flex-shrink-0">معلقة:</span>
                            <PendingCartsPanel pendingCarts={localPendingCarts} onResume={handleResume} onDelete={(id) => deletePendingCartMutation.mutate(id)} />
                        </>
                    ) : (
                        <div className="flex items-center gap-2 px-3 py-1 rounded-lg bg-[#FFF8F7] border border-[#F5C2C0] text-[#C0392B] text-xs font-semibold">
                            <span>وضع تعديل الطلب ({editingOrder}) — المتاح فقط: حفظ وتعديل الطلب أو إرجاعه بالكامل</span>
                        </div>
                    )}
                </div>

                {/* View All Orders Button */}
                <button
                    type="button"
                    onClick={handleGoToAllOrders}
                    className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#EAE8E2] bg-white hover:bg-[#FAF9F6] text-xs font-bold text-[#1A2D23] transition-colors shadow-sm flex-shrink-0 cursor-pointer"
                    title="فتح صفحة جميع الطلبات"
                >
                    <FileText className="w-3.5 h-3.5 text-[#2E5A44]" />
                    <span>كل الطلبات</span>
                </button>

                {/* Toast Notification */}
                {notice && (
                    <div className={`hidden md:flex flex-shrink-0 items-center gap-2 px-3 py-1.5 rounded-lg border text-xs font-semibold shadow-sm ${
                        notice.type === 'success'
                            ? 'bg-[#EAF6EE] border-[#B7E1C5] text-[#2E5A44]'
                            : 'bg-[#FDEEEC] border-[#F5C2C0] text-[#C0392B]'
                    }`}>
                        {notice.type === 'success' ? <Check className="w-3.5 h-3.5" /> : <AlertCircle className="w-3.5 h-3.5" />}
                        {notice.text}
                    </div>
                )}

                {/* Mobile cart toggle */}
                <button
                    onClick={() => setShowCart(!showCart)}
                    className="lg:hidden flex-shrink-0 relative p-2 rounded-lg bg-[#D5E6DC] text-[#2E5A44] border border-[#ADCBBB]"
                >
                    <ShoppingBag className="w-4 h-4" />
                    {cartItemCount > 0 && (
                        <span className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-[#2E5A44] text-white text-[9px] font-bold flex items-center justify-center">
                            {cartItemCount}
                        </span>
                    )}
                </button>
            </header>

            {/* Mobile notification fallback */}
            {notice && (
                <div className={`md:hidden flex items-center gap-2 p-3 border-b text-xs font-bold ${
                    notice.type === 'success'
                        ? 'bg-[#EAF6EE] border-[#B7E1C5] text-[#2E5A44]'
                        : 'bg-[#FDEEEC] border-[#F5C2C0] text-[#C0392B]'
                }`}>
                    {notice.text}
                </div>
            )}

            {/* ── Main Workspace ── */}
            <div className="flex-1 flex overflow-hidden">

                {/* COLUMN 1: Products Catalogue — 1/3 width */}
                <div className={`flex flex-col overflow-hidden border-l border-[#EAE8E2] bg-[#FAF9F6] ${showCart ? 'hidden lg:flex' : 'flex'}`}
                    style={{ width: '33%', minWidth: '240px', flexShrink: 0 }}>

                    {/* Search + Category Filter */}
                    <div className="px-3 py-2.5 space-y-2 bg-white border-b border-[#EAE8E2] flex-shrink-0">
                        <SearchInput
                            inputRef={searchInputRef}
                            autoFocus
                            placeholder="ابحث بالاسم أو امسح الباركود... (F2)"
                            value={searchInput}
                            onChange={(e) => setSearchInput(e.target.value)}
                            onKeyDown={handleSearchKeyDown}
                        />
                        {scanFeedback && (
                            <div
                                className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border text-[11px] font-bold ${
                                    scanFeedback.type === 'success'
                                        ? 'bg-[#EAF6EE] border-[#B7E1C5] text-[#2E5A44]'
                                        : 'bg-[#FDEEEC] border-[#F5C2C0] text-[#C0392B]'
                                }`}
                            >
                                {scanFeedback.type === 'success'
                                    ? <Check className="w-3.5 h-3.5 flex-shrink-0" />
                                    : <AlertCircle className="w-3.5 h-3.5 flex-shrink-0" />
                                }
                                <span className="truncate">{scanFeedback.text}</span>
                            </div>
                        )}
                        <CategoryFilter
                            categories={categories}
                            selected={appliedSearch.category_id || 'all'}
                            onChange={(categoryId) => setAppliedSearch(prev => ({ ...prev, category_id: categoryId === 'all' ? '' : categoryId }))}
                        />
                    </div>

                    {/* Products List — ultra-compact vertical spacing */}
                    <div className="flex-1 overflow-y-auto p-1">
                        {isPosLoading && allProducts.length === 0 ? (
                            <div className="h-full flex items-center justify-center">
                                <RefreshCw className="w-5 h-5 text-[#9A978F] animate-spin" />
                            </div>
                        ) : allProducts.length === 0 ? (
                            <div className="h-full flex items-center justify-center">
                                <p className="text-xs text-[#9A978F] font-semibold text-center">لا توجد منتجات</p>
                            </div>
                        ) : (
                            <>
                                <div className="flex flex-col gap-px">
                                    {allProducts.map((product, index) => (
                                        <POSProductCard
                                            key={product.id}
                                            product={product}
                                            displayPrice={resolveTierPrice(product, priceTier)}
                                            onAdd={addToCart}
                                            buttonRef={(el) => {
                                                if (el) productButtonRefs.current[product.id] = el
                                                else delete productButtonRefs.current[product.id]
                                            }}
                                            onKeyDown={(e) => handleProductKeyDown(e, index, product)}
                                        />
                                    ))}
                                </div>
                                <div ref={loadMoreRef} className="py-4 flex justify-center">
                                    {(isLoadingMore || (isPosLoading && allProducts.length > 0)) && (
                                        <span className="flex items-center gap-1.5 text-[10px] text-[#9A978F] animate-pulse">
                                            <RefreshCw className="w-3 h-3 animate-spin" />
                                            تحميل المزيد...
                                        </span>
                                    )}
                                    {!hasMore && allProducts.length > 0 && (
                                        <span className="text-[10px] text-[#C8C5BE]">تم تحميل جميع المنتجات</span>
                                    )}
                                </div>
                            </>
                        )}
                    </div>
                </div>

                {/* COLUMN 2: Active Cart — 2/3 width */}
                <div className={`flex-1 flex-col border-r border-[#EAE8E2] bg-white ${showCart ? 'flex' : 'hidden lg:flex'} overflow-hidden`}>
                    <div className="lg:hidden p-2 border-b border-[#EAE8E2] bg-[#FAF9F6]">
                        <button
                            onClick={() => setShowCart(false)}
                            className="flex items-center gap-1.5 text-xs font-bold text-[#5C5950] hover:text-[#1A2D23]"
                        >
                            <Minimize2 className="w-3.5 h-3.5" />
                            العودة للمنتجات
                        </button>
                    </div>
                    <div className="flex-1 overflow-hidden">
                        <Cart
                            items={cart}
                            onIncrement={increment}
                            onDecrement={decrement}
                            onQuantityChange={changeQuantity}
                            onRemove={remove}
                            onPriceChange={changePrice}
                            onClear={clearCart}
                            onSaveCart={handleSaveCart}
                            onCompleteOrder={handleCompleteOrder}
                            customers={customers}
                            selectedCustomer={selectedCustomer}
                            setSelectedCustomer={setSelectedCustomer}
                            customerLastPrices={selectedCustomer?.id ? customerLastPrices : {}}
                            isSaving={isSaving}
                            isLoadingCart={!isCartLoaded}
                            editingOrder={editingOrder}
                            orderDateValue={isOrderDateDirty ? customOrderDate : (editingOrderCreatedAt ? toDateTimeLocalValue(editingOrderCreatedAt) : '')}
                            isOrderDateCustom={isOrderDateDirty || Boolean(editingOrderCreatedAt)}
                            onOrderDateChange={(val) => {
                                if (!val) {
                                    setCustomOrderDate('')
                                    setIsOrderDateDirty(false)
                                } else {
                                    setCustomOrderDate(val)
                                    setIsOrderDateDirty(true)
                                }
                            }}
                            onResetOrderDate={() => {
                                setCustomOrderDate('')
                                setIsOrderDateDirty(false)
                                if (editingOrderCreatedAt) {
                                    setEditingOrderCreatedAt(null)
                                }
                            }}
                            onFullReturnPrompt={() => setShowFullReturnModal(true)}
                            defaultPaymentType={appSettings?.pos_default_payment_type || 'آجل'}
                            allowShowProfit={userIsAdmin && Boolean(appSettings?.pos_show_profit)}
                            onQtyEnter={focusSearchInput}
                            onReturnToProducts={handleReturnToProducts}
                            qtyInputRefs={cartQtyRefs}
                            priceOpeners={cartPriceOpeners}
                            onMoveCartItem={handleMoveCartItem}
                            actionsRef={cartActionsRef}
                            priceTier={priceTier}
                            onPriceTierChange={handlePriceTierChange}
                            priceTiers={PRICE_TIERS}
                            onPrintDraft={handlePrintDraft}
                            isPrinting={isPrintingDraft}
                        />
                    </div>
                </div>
            </div>

            {/* ── Receipt Print Modal with Blurred Background ── */}
            {receipt && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#1A2D23]/40 backdrop-blur-md p-4 overflow-y-auto">
                    <div className="bg-white rounded-3xl shadow-2xl max-w-md w-full overflow-hidden flex flex-col animate-[zoomIn_0.2s_ease-out]">

                        {/* Header controls (No print) */}
                        <div className="no-print flex items-center justify-between px-6 py-4 bg-[#FAF9F6] border-b border-[#EAE8E2]">
                            <h3 className="text-base font-bold text-[#1A2D23]">معاينة وتفاصيل الفاتورة</h3>
                            <button
                                onClick={() => setReceipt(null)}
                                className="p-1.5 rounded-lg hover:bg-[#EAE8E2] text-[#9A978F] transition-colors"
                            >
                                <X className="w-5 h-5" />
                            </button>
                        </div>

                        {/* Printable Area */}
                        <div className="p-8 overflow-y-auto max-h-[70vh] flex-1 text-[#111]" id="print-receipt-area" style={{ fontFamily: "Arial, sans-serif" }}>

                            {/* Header Section */}
                            <div className="flex justify-between items-start pb-4 mb-4 border-b-2 border-[#1A2D23] text-right gap-4">
                                <div className="flex-1">
                                    <h2 className="text-2xl font-bold text-[#1A2D23] mb-4">
                                        {appSettings?.receipt_name || 'فاتورة طلب'}
                                    </h2>
                                    <table className="w-full border-collapse border-[1.5px] border-black text-[12px] sm:text-[13px] text-right">
                                        <tbody>
                                            <tr>
                                                <th className="bg-[#f5f5f5] p-2 border border-black font-bold w-[25%]">العميل</th>
                                                <td className="p-2 border border-black font-bold">
                                                    {receipt.customer_name || 'عميل نقدي'}
                                                </td>
                                            </tr>
                                            <tr>
                                                <th className="bg-[#f5f5f5] p-2 border border-black font-bold">التليفون</th>
                                                <td className="p-2 border border-black font-bold" dir="ltr">
                                                    {receipt.customer_phone || receipt.customer_phone_number || receipt.phone || ''}
                                                </td>
                                            </tr>
                                            <tr>
                                                <th className="bg-[#f5f5f5] p-2 border border-black font-bold">العنوان</th>
                                                <td className="p-2 border border-black">
                                                    {receipt.customer_address && receipt.customer_address !== '—' ? receipt.customer_address : ''}
                                                </td>
                                            </tr>
                                            <tr>
                                                <th className="bg-[#f5f5f5] p-2 border border-black font-bold">التاريخ</th>
                                                <td className="p-2 border border-black font-bold">{receipt.date}</td>
                                            </tr>
                                        </tbody>
                                    </table>
                                </div>
                                <div className="flex flex-col items-end text-left w-[120px] shrink-0">
                                    {appSettings?.receipt_logo_url ? (
                                        <img
                                            src={appSettings.receipt_logo_url}
                                            alt="logo"
                                            className="max-h-[90px] max-w-full object-contain mb-1"
                                        />
                                    ) : (
                                        <div className="w-14 h-14 rounded-full flex items-center justify-center text-white font-black text-xl mb-1 shadow"
                                            style={{ background: 'linear-gradient(135deg, #559476, #2E5A44)' }}>
                                            {(appSettings?.receipt_name || 'م').charAt(0).toUpperCase()}
                                        </div>
                                    )}
                                    {(appSettings?.phone1 || appSettings?.phone2) && (
                                        <div className="text-[11px] text-[#333] font-bold text-left leading-relaxed whitespace-pre-line mt-1">
                                            📞 {[appSettings.phone1, appSettings.phone2].filter(Boolean).join('\n📞 ')}
                                        </div>
                                    )}
                                </div>
                            </div>

                            {/* Items Table */}
                            <table className="w-full text-sm border-collapse mb-4 border-[1.5px] border-black">
                                <thead>
                                    <tr className="bg-[#f5f5f5]">
                                        <th className="py-2 px-1 text-right font-bold text-[#333] border border-black">المنتج</th>
                                        <th className="py-2 px-1 text-center font-bold text-[#333] border border-black">الكمية</th>
                                        <th className="py-2 px-1 text-center font-bold text-[#333] border border-black">السعر</th>
                                        <th className="py-2 px-1 text-center font-bold text-[#333] border border-black">الإجمالي</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {receipt.items.map((item, idx) => (
                                        <tr key={idx}>
                                            <td className="py-2 px-1 text-right text-[#111] border border-black">{idx + 1} - {item.name}</td>
                                            <td className="py-2 px-1 text-center text-[#111] border border-black">
                                                {item.quantity}{item.unit ? ' ' + item.unit : ''}
                                            </td>
                                            <td className="py-2 px-1 text-center text-[#111] border border-black">
                                                {parseFloat(item.price).toFixed(2)}
                                            </td>
                                            <td className="py-2 px-1 text-center text-[#111] font-semibold border border-black">
                                                {parseFloat(item.total_price).toFixed(2)}
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>

                            {/* Total Units Count */}
                            <div className="py-2 text-xs text-[#333] text-right mb-2 font-bold">
                                إجمالي الوحدات: <strong>{receipt.items.reduce((sum, item) => sum + parseFloat(item.quantity || 0), 0)}</strong>
                            </div>

                            {/* Summary / Totals */}
                            <div className="border-t-2 border-[#111] pt-3 text-sm space-y-2">
                                <div className="flex justify-between font-bold text-base sm:text-lg">
                                    <span className="text-[#333] font-bold">الإجمالي</span>
                                    <span className="font-extrabold text-[#111] text-lg sm:text-xl">{parseFloat(receipt.total_price || 0).toFixed(2)} ج.م</span>
                                </div>
                                {receipt.discount > 0 && (
                                    <div className="flex justify-between text-orange-600 font-semibold">
                                        <span>الخصم</span>
                                        <span>- {parseFloat(receipt.discount).toFixed(2)} ج.م</span>
                                    </div>
                                )}
                                <div className="flex justify-between border-t border-[#ccc] pt-2 font-black text-xl sm:text-2xl">
                                    <span className="text-[#1A2D23] font-black">صافي الطلب</span>
                                    <span className="text-[#2E5A44] font-black text-xl sm:text-2xl">{parseFloat(receipt.net_total || receipt.total_price || 0).toFixed(2)} ج.م</span>
                                </div>

                                {/* Customer balance details */}
                                {(parseFloat(receipt.previous_balance || 0) !== 0 || parseFloat(receipt.credit_used || 0) > 0) && (
                                    <>
                                        <div className="flex justify-between text-sm pt-1 border-t border-dashed border-[#ccc]">
                                            <span className="text-[#555]">رصيد الحساب السابق</span>
                                            {parseFloat(receipt.previous_balance || 0) > 0 ? (
                                                <span className="font-semibold text-[#C0392B]">
                                                    {parseFloat(receipt.previous_balance).toFixed(2)} ج.م (دين)
                                                </span>
                                            ) : parseFloat(receipt.previous_balance || 0) < 0 ? (
                                                <span className="font-semibold text-[#2E5A44]">
                                                    {Math.abs(parseFloat(receipt.previous_balance)).toFixed(2)} - ج.م (دائن)
                                                </span>
                                            ) : (
                                                <span className="font-semibold text-[#555]">0.00 ج.م</span>
                                            )}
                                        </div>
                                        {parseFloat(receipt.credit_used || 0) > 0 && (
                                            <div className="flex justify-between text-sm">
                                                <span className="text-[#555]">رصيد دائن مستخدم للخصم</span>
                                                <span className="font-bold text-[#2E5A44]">
                                                    {parseFloat(receipt.credit_used).toFixed(2)} - ج.م
                                                </span>
                                            </div>
                                        )}
                                    </>
                                )}

                                <div className="flex justify-between text-sm pt-1 border-t border-[#eee]">
                                    <span className="text-[#555]">المبلغ المدفوع</span>
                                    <span className="font-bold text-[#2E5A44]">{parseFloat(receipt.paid_amount || 0).toFixed(2)} ج.م</span>
                                </div>

                                {/* Final balance after this order */}
                                <div className="flex justify-between text-sm border-t border-dashed border-[#ccc] pt-2 mt-1">
                                    <span className="text-[#1A2D23] font-bold">رصيد الحساب بعد الطلب</span>
                                    {(() => {
                                        const prevBal = parseFloat(receipt.previous_balance || 0);
                                        const netTotal = parseFloat(receipt.net_total || receipt.total_price || 0);
                                        const paidAmt = parseFloat(receipt.paid_amount || 0);
                                        const finalBal = prevBal + netTotal - paidAmt;

                                        if (finalBal > 0) {
                                            return (
                                                <span className="font-bold text-[#C0392B] text-base">
                                                    {finalBal.toFixed(2)} ج.م (دين متبقي)
                                                </span>
                                            );
                                        } else if (finalBal < 0) {
                                            return (
                                                <span className="font-bold text-[#2E5A44] text-base">
                                                    {Math.abs(finalBal).toFixed(2)} - ج.م (رصيد دائن)
                                                </span>
                                            );
                                        } else {
                                            return <span className="font-bold text-[#555]">0.00 ج.م</span>;
                                        }
                                    })()}
                                </div>
                            </div>

                            {/* Footer Note */}
                            <div className="mt-8 text-center text-xs text-[#777] border-t border-dashed border-[#ccc] pt-4">
                                شكراً لتعاملكم معنا
                            </div>
                        </div>

                        {/* Actions (No print) */}
                        <div className="no-print px-6 py-4 bg-[#FAF9F6] border-t border-[#EAE8E2] flex gap-3">
                            <button
                                onClick={() => handleDirectPrint(receipt, appSettings)}
                                className="flex-1 flex items-center justify-center gap-2 py-3 rounded-xl font-bold text-sm bg-[#2E5A44] hover:bg-[#234533] text-white transition-all shadow-md active:scale-95"
                            >
                                <Printer className="w-4 h-4" />
                                <span>طباعة الفاتورة</span>
                                <span className="text-[10px] font-mono bg-white/20 px-1.5 py-0.5 rounded" dir="ltr">Ctrl+Z</span>
                            </button>
                            <button
                                onClick={() => {
                                    setReceipt(null)
                                    focusSearchInput()
                                }}
                                className="flex-1 py-3 rounded-xl font-bold text-sm bg-white border border-[#D6D4CE] text-[#5C5950] hover:bg-[#EAE8E2] transition-all active:scale-95"
                            >
                                إغلاق
                            </button>
                        </div>

                    </div>
                </div>
            )}

            {/* ── Full Return Confirmation Small Modal ── */}
            {showFullReturnModal && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#1A2D23]/40 backdrop-blur-sm p-4">
                    <div className="bg-white rounded-3xl p-6 max-w-sm w-full shadow-2xl border border-[#EAE8E2] text-right animate-[zoomIn_0.2s_ease-out]" dir="rtl">
                        <div className="w-12 h-12 rounded-2xl bg-[#FDEEEC] flex items-center justify-center mb-4 text-[#C0392B]">
                            <RotateCcw className="w-6 h-6" />
                        </div>
                        <h3 className="text-base font-bold text-[#1A2D23] mb-2">إرجاع الطلب بالكامل</h3>
                        <p className="text-xs text-[#5C5950] leading-relaxed mb-6">
                            تم حذف منتجات الطلب <span className="font-bold text-[#1A2D23]">({editingOrder})</span>. هل تريد إرجاع الطلب بالكامل؟
                            <br />
                            سيتم إلغاء الطلب نهائياً كأن لم يكن، مع الحفاظ على استرجاع الكميات للمخزن وضبط رصيد العميل.
                        </p>
                        <div className="flex items-center gap-2">
                            <button
                                onClick={handleConfirmFullReturn}
                                className="flex-1 py-2.5 px-4 rounded-xl bg-[#C0392B] hover:bg-[#A93226] text-white text-xs font-bold transition-all shadow-md flex items-center justify-center gap-1.5 cursor-pointer"
                            >
                                <RotateCcw className="w-4 h-4" />
                                إرجاع الطلب بالكامل
                            </button>
                            <button
                                onClick={() => setShowFullReturnModal(false)}
                                className="py-2.5 px-4 rounded-xl border border-[#EAE8E2] hover:bg-[#FAF9F6] text-[#5C5950] text-xs font-bold transition-colors cursor-pointer"
                            >
                                إلغاء
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    )
}