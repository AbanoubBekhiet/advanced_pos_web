import { useState, useRef, useEffect } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { router } from '@inertiajs/react'
import AppLayout from '../../shared/layouts/AppLayout'
import {
    Store, Save, UploadCloud, X, CheckCircle, AlertCircle,
    Image as ImageIcon, Phone, ShoppingBag, Banknote, CreditCard,
    TrendingUp, User, Search, ChevronDown, Printer, FileText, RefreshCw,
    Download, Wifi, WifiOff, Barcode
} from 'lucide-react'
import api from '../../shared/services/api'
import { discoverQzPrinters, printHtmlWithQz, printBarcodeWithQz, resolvePrintTarget, QZ_CERTIFICATE_DOWNLOAD_URL } from '../../shared/services/qzTray'
import { buildBarcodeLabelsHTML } from '../products/components/BarcodeModal'

function buildTestReceiptHTML(size, storeName) {
    const width = size === '80mm' ? '76mm' : '100%'
    const font = size === '80mm' ? '12px' : '15px'
    return `<!DOCTYPE html><html dir="rtl" lang="ar"><head><meta charset="UTF-8"><style>
        body { font-family: Tahoma, Arial, sans-serif; margin: 0; padding: 0; width: ${width}; font-size: ${font}; color: #000; }
        .c { text-align: center; } h2 { margin: 4px 0; } hr { border: 0; border-top: 1px dashed #000; margin: 6px 0; }
    </style></head><body>
        <div class="c"><h2>${storeName || 'أبو الدهب'}</h2><div>طباعة تجريبية عبر QZ Tray</div></div>
        <hr/><div>حجم الورقة: ${size}</div><div>التاريخ: ${new Date().toLocaleString('ar-EG')}</div><hr/>
        <div class="c">✓ الطابعة تعمل بنجاح</div>
    </body></html>`
}

export default function SettingsIndex({
    settings: initialSettings = {},
    customers: initialCustomers = [],
    printers: initialPrinters = [],
}) {
    const queryClient = useQueryClient()
    const [alert, setAlert] = useState(null)

    // React Query: Fetch Settings
    const { data: settingsData = {} } = useQuery({
        queryKey: ['settings'],
        queryFn: async () => {
            const res = await api.get('/settings')
            return res.data.settings || {}
        },
        initialData: initialSettings,
    })

    // React Query: Fetch Customers for default POS customer selector
    const { data: customers = initialCustomers } = useQuery({
        queryKey: ['settings-customers'],
        queryFn: async () => {
            const res = await api.get('/settings/customers')
            return res.data.customers || []
        },
        initialData: initialCustomers,
    })

    // QZ Tray: discover printers on THIS cashier PC (client-side only)
    const {
        data: qzState = { connected: false, printers: initialPrinters, defaultPrinter: '' },
        isFetching: isRefreshingPrinters,
        refetch: refetchPrinters,
    } = useQuery({
        queryKey: ['qz-printers'],
        queryFn: discoverQzPrinters,
        enabled: typeof window !== 'undefined',
        staleTime: 0,
        refetchOnWindowFocus: false,
    })
    const printers = qzState?.printers || []
    const qzConnected = !!qzState?.connected
    const [isTestPrinting, setIsTestPrinting] = useState(false)
    const [isTestBarcodePrinting, setIsTestBarcodePrinting] = useState(false)

    const settings = settingsData

    const [receiptName, setReceiptName]       = useState(settings.receipt_name || 'أبو الدهب')
    const [phone1, setPhone1]                 = useState(settings.phone1 || '')
    const [phone2, setPhone2]                 = useState(settings.phone2 || '')
    const [receiptSize, setReceiptSize]       = useState(settings.receipt_size || 'A4')
    const [defaultPrinter, setDefaultPrinter] = useState(settings.default_printer || '')
    const [printerA4, setPrinterA4]           = useState(settings.printer_a4 || '')
    const [printerA5, setPrinterA5]           = useState(settings.printer_a5 || '')
    const [printer80mm, setPrinter80mm]       = useState(settings.printer_80mm || '')
    const [defaultBarcodePrinter, setDefaultBarcodePrinter] = useState(settings.default_barcode_printer || '')
    const [barcodePaperSize, setBarcodePaperSize]           = useState(settings.barcode_paper_size || '80mm')
    const [logoFile, setLogoFile]       = useState(null)
    const [logoPreview, setLogoPreview] = useState(settings.receipt_logo_url || null)
    const [logoRemoved, setLogoRemoved] = useState(false)

    // POS settings
    const [defaultPaymentType, setDefaultPaymentType] = useState(settings.pos_default_payment_type || 'آجل')
    const [defaultPriceTier, setDefaultPriceTier]     = useState(settings.pos_default_price_tier || 'wholesale')
    const [showProfit, setShowProfit]                 = useState(Boolean(settings.pos_show_profit))
    const [autoPrint, setAutoPrint]                   = useState(Boolean(settings.pos_auto_print))
    const [defaultCustomerId, setDefaultCustomerId]   = useState(
        settings.pos_default_customer_id ? String(settings.pos_default_customer_id) : ''
    )
    const [customerSearch, setCustomerSearch]         = useState('')
    const [showCustomerDropdown, setShowCustomerDropdown] = useState(false)

    const [isInitialized, setIsInitialized] = useState(false)
    const fileRef = useRef(null)
    const customerDropdownRef = useRef(null)

    useEffect(() => {
        if (!isInitialized && settingsData && Object.keys(settingsData).length > 0) {
            setReceiptName(settingsData.receipt_name || 'أبو الدهب')
            setPhone1(settingsData.phone1 || '')
            setPhone2(settingsData.phone2 || '')
            setReceiptSize(settingsData.receipt_size || 'A4')
            setDefaultPrinter(settingsData.default_printer || '')
            setPrinterA4(settingsData.printer_a4 || '')
            setPrinterA5(settingsData.printer_a5 || '')
            setPrinter80mm(settingsData.printer_80mm || '')
            setDefaultBarcodePrinter(settingsData.default_barcode_printer || '')
            setBarcodePaperSize(settingsData.barcode_paper_size || '80mm')
            setDefaultPaymentType(settingsData.pos_default_payment_type || 'آجل')
            setDefaultPriceTier(settingsData.pos_default_price_tier || 'wholesale')
            setShowProfit(Boolean(settingsData.pos_show_profit))
            setAutoPrint(Boolean(settingsData.pos_auto_print))
            setDefaultCustomerId(settingsData.pos_default_customer_id ? String(settingsData.pos_default_customer_id) : '')
            if (settingsData.receipt_logo_url) {
                setLogoPreview(settingsData.receipt_logo_url)
            }
            setIsInitialized(true)
        }
    }, [settingsData, isInitialized])

    useEffect(() => {
        const handleOutside = (e) => {
            if (customerDropdownRef.current && !customerDropdownRef.current.contains(e.target)) {
                setShowCustomerDropdown(false)
            }
        }
        document.addEventListener('mousedown', handleOutside)
        return () => document.removeEventListener('mousedown', handleOutside)
    }, [])

    // Update Settings Mutation
    const updateMutation = useMutation({
        mutationFn: async (formData) => {
            const res = await api.post('/settings', formData)
            return res.data
        },
        onSuccess: (data) => {
            setAlert({ type: 'success', message: data.message || 'تم حفظ الإعدادات بنجاح!' })
            if (data.settings) {
                queryClient.setQueryData(['settings'], data.settings)
                setReceiptName(data.settings.receipt_name || 'أبو الدهب')
                setPhone1(data.settings.phone1 || '')
                setPhone2(data.settings.phone2 || '')
                setReceiptSize(data.settings.receipt_size || 'A4')
                setDefaultPrinter(data.settings.default_printer || '')
                setPrinterA4(data.settings.printer_a4 || '')
                setPrinterA5(data.settings.printer_a5 || '')
                setPrinter80mm(data.settings.printer_80mm || '')
                setDefaultBarcodePrinter(data.settings.default_barcode_printer || '')
                setBarcodePaperSize(data.settings.barcode_paper_size || '80mm')
                setLogoPreview(data.settings.receipt_logo_url || null)
                setDefaultPaymentType(data.settings.pos_default_payment_type || 'آجل')
                setDefaultPriceTier(data.settings.pos_default_price_tier || 'wholesale')
                setShowProfit(Boolean(data.settings.pos_show_profit))
                setAutoPrint(Boolean(data.settings.pos_auto_print))
                setDefaultCustomerId(data.settings.pos_default_customer_id ? String(data.settings.pos_default_customer_id) : '')
                setLogoFile(null)
                setLogoRemoved(false)
            }
            queryClient.invalidateQueries({ queryKey: ['settings'] })

            router.reload({ only: ['appSettings'] })
        },
        onError: (err) => {
            setAlert({ type: 'error', message: err.response?.data?.message || 'حدث خطأ أثناء حفظ الإعدادات' })
        }
    })

    const handleLogoChange = (e) => {
        const file = e.target.files[0]
        if (!file) return
        setLogoFile(file)
        const reader = new FileReader()
        reader.onloadend = () => setLogoPreview(reader.result)
        reader.readAsDataURL(file)
    }

    const removeLogo = () => {
        setLogoFile(null)
        setLogoPreview(null)
        setLogoRemoved(true)
        if (fileRef.current) fileRef.current.value = ''
    }

    const handleSubmit = (e) => {
        e.preventDefault()
        const formData = new FormData()
        const activeMappedPrinter =
            receiptSize === '80mm' ? printer80mm : receiptSize === 'A5' ? printerA5 : printerA4
        formData.append('receipt_name', receiptName)
        formData.append('receipt_size', receiptSize)
        formData.append('printer_a4', printerA4 || '')
        formData.append('printer_a5', printerA5 || '')
        formData.append('printer_80mm', printer80mm || '')
        formData.append('default_barcode_printer', defaultBarcodePrinter || '')
        formData.append('barcode_paper_size', barcodePaperSize || '80mm')
        formData.append('default_printer', activeMappedPrinter || '')
        formData.append('phone1', phone1)
        formData.append('phone2', phone2)
        formData.append('pos_default_payment_type', defaultPaymentType)
        formData.append('pos_default_price_tier', defaultPriceTier)
        formData.append('pos_show_profit', showProfit ? '1' : '0')
        formData.append('pos_auto_print', autoPrint ? '1' : '0')
        formData.append('pos_default_customer_id', defaultCustomerId || '')
        if (logoFile) formData.append('receipt_logo', logoFile)
        if (logoRemoved && !logoFile) formData.append('remove_logo', '1')

        updateMutation.mutate(formData)
    }

    const selectedDefaultCustomer = customers.find(c => String(c.id) === String(defaultCustomerId)) || null
    const filteredCustomers = customers.filter(c =>
        c.name.toLowerCase().includes(customerSearch.toLowerCase())
    )

    const processing = updateMutation.isPending

    const inputClass = "w-full px-4 py-3 rounded-xl text-sm font-medium focus:outline-none transition-all"
    const inputStyle = { backgroundColor: '#F4F3EF', border: '1.5px solid #E2E0DA', color: '#1A2D23' }
    const focusStyle = { borderColor: '#3A7259', boxShadow: '0 0 0 3px rgba(58,114,89,0.1)' }
    const blurStyle  = { borderColor: '#E2E0DA', boxShadow: 'none' }

    return (
        <AppLayout title="الإعدادات" subtitle="إعدادات الفاتورة وبيانات المحل">
            <div className="max-w-2xl mx-auto" dir="rtl">

                {/* Flash/Alert messages */}
                {alert && (
                    <div className="mb-6 flex items-center justify-between gap-3 px-4 py-3 rounded-2xl text-sm font-semibold animate-fade-in"
                        style={{
                            backgroundColor: alert.type === 'success' ? '#EBF5EF' : '#FDEEEC',
                            border: `1px solid ${alert.type === 'success' ? '#ADCBBB' : '#E8A09A'}`,
                            color: alert.type === 'success' ? '#2E5A44' : '#922B21'
                        }}>
                        <div className="flex items-center gap-2">
                            {alert.type === 'success' ? <CheckCircle className="w-4 h-4 flex-shrink-0" /> : <AlertCircle className="w-4 h-4 flex-shrink-0" />}
                            <span>{alert.message}</span>
                        </div>
                        <button onClick={() => setAlert(null)} className="opacity-70 hover:opacity-100"><X className="w-4 h-4" /></button>
                    </div>
                )}

                <form onSubmit={handleSubmit} className="space-y-6">

                    {/* Section header */}
                    <div className="flex items-center gap-3 mb-2">
                        <div className="w-10 h-10 rounded-xl flex items-center justify-center flex-shrink-0"
                            style={{ backgroundColor: '#EEF4F1' }}>
                            <Store className="w-5 h-5" style={{ color: '#2E5A44' }} />
                        </div>
                        <div>
                            <h2 className="text-base font-bold" style={{ color: '#1A2D23' }}>إعدادات الفاتورة</h2>
                            <p className="text-xs" style={{ color: '#9A978F' }}>هذه البيانات ستظهر على الفاتورة المطبوعة</p>
                        </div>
                    </div>

                    {/* Card */}
                    <div className="rounded-2xl p-6 space-y-6" style={{ backgroundColor: '#FFFFFF', border: '1px solid #EAE8E2' }}>

                        {/* Receipt Name */}
                        <div>
                            <label className="block text-sm font-bold mb-2" style={{ color: '#1A2D23' }}>
                                اسم البرنامج / المحل
                            </label>
                            <p className="text-xs mb-3" style={{ color: '#9A978F' }}>
                                هذا الاسم سيُطبع في أعلى الفاتورة
                            </p>
                            <input
                                type="text"
                                value={receiptName}
                                onChange={e => setReceiptName(e.target.value)}
                                placeholder="مثال: أبو الدهب للتجارة"
                                required
                                className={inputClass}
                                style={inputStyle}
                                onFocus={e => Object.assign(e.target.style, focusStyle)}
                                onBlur={e => Object.assign(e.target.style, blurStyle)}
                            />
                        </div>

                        {/* Divider */}
                        <div style={{ borderTop: '1px solid #EAE8E2' }} />

                        {/* Phone Numbers */}
                        <div>
                            <label className="flex items-center gap-2 text-sm font-bold mb-2" style={{ color: '#1A2D23' }}>
                                <Phone className="w-4 h-4" style={{ color: '#2E5A44' }} />
                                أرقام التواصل
                            </label>
                            <p className="text-xs mb-3" style={{ color: '#9A978F' }}>
                                ستظهر أرقام الهاتف أسفل الفاتورة المطبوعة
                            </p>
                            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                                <div>
                                    <label className="block text-xs font-semibold mb-1" style={{ color: '#5C5950' }}>رقم الهاتف الأول</label>
                                    <input
                                        type="text"
                                        value={phone1}
                                        onChange={e => setPhone1(e.target.value)}
                                        placeholder="مثال: 01012345678"
                                        className={inputClass}
                                        style={inputStyle}
                                        onFocus={e => Object.assign(e.target.style, focusStyle)}
                                        onBlur={e => Object.assign(e.target.style, blurStyle)}
                                    />
                                </div>
                                <div>
                                    <label className="block text-xs font-semibold mb-1" style={{ color: '#5C5950' }}>رقم الهاتف الثاني</label>
                                    <input
                                        type="text"
                                        value={phone2}
                                        onChange={e => setPhone2(e.target.value)}
                                        placeholder="مثال: 01198765432"
                                        className={inputClass}
                                        style={inputStyle}
                                        onFocus={e => Object.assign(e.target.style, focusStyle)}
                                        onBlur={e => Object.assign(e.target.style, blurStyle)}
                                    />
                                </div>
                            </div>
                        </div>



                        {/* Divider */}
                        <div style={{ borderTop: '1px solid #EAE8E2' }} />

                        {/* Logo Upload */}
                        <div>
                            <label className="block text-sm font-bold mb-2" style={{ color: '#1A2D23' }}>
                                شعار المحل (اختياري)
                            </label>
                            <p className="text-xs mb-3" style={{ color: '#9A978F' }}>
                                سيظهر الشعار في أعلى الفاتورة المطبوعة — PNG أو JPG بحد أقصى 2 ميجابايت
                            </p>

                            {logoPreview ? (
                                <div className="relative inline-block">
                                    <img
                                        src={logoPreview}
                                        alt="شعار المحل"
                                        className="w-40 h-40 object-contain rounded-2xl border"
                                        style={{ borderColor: '#E2E0DA', backgroundColor: '#F4F3EF' }}
                                    />
                                    <button
                                        type="button"
                                        onClick={removeLogo}
                                        className="absolute -top-2 -left-2 w-7 h-7 rounded-full flex items-center justify-center text-white shadow-md transition-opacity hover:opacity-90"
                                        style={{ backgroundColor: '#C0392B' }}
                                    >
                                        <X className="w-3.5 h-3.5" />
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => fileRef.current?.click()}
                                        className="mt-3 flex items-center gap-2 text-xs font-bold px-3 py-1.5 rounded-xl transition-colors"
                                        style={{ color: '#2E5A44', backgroundColor: '#EEF4F1', border: '1px solid #ADCBBB' }}
                                    >
                                        <UploadCloud className="w-3.5 h-3.5" />
                                        تغيير الشعار
                                    </button>
                                </div>
                            ) : (
                                <label
                                    className="flex flex-col items-center justify-center w-full h-44 rounded-2xl cursor-pointer transition-colors hover:opacity-80"
                                    style={{ border: '2px dashed #E2E0DA', backgroundColor: '#FAF9F6' }}
                                >
                                    <ImageIcon className="w-10 h-10 mb-3" style={{ color: '#B8B5AE' }} />
                                    <p className="text-sm font-semibold" style={{ color: '#5C5950' }}>اضغط لرفع الشعار</p>
                                    <p className="text-xs mt-1" style={{ color: '#B8B5AE' }}>PNG, JPG — حتى 2 ميجابايت</p>
                                    <input ref={fileRef} type="file" accept="image/*" onChange={handleLogoChange} className="hidden" />
                                </label>
                            )}

                            {/* Hidden file input for change button */}
                            {logoPreview && (
                                <input ref={fileRef} type="file" accept="image/*" onChange={handleLogoChange} className="hidden" />
                            )}
                        </div>

                        {/* Divider */}
                        <div style={{ borderTop: '1px solid #EAE8E2' }} />

                        {/* Receipt Paper Size */}
                        <div>
                            <label className="flex items-center gap-2 text-sm font-bold mb-1" style={{ color: '#1A2D23' }}>
                                <FileText className="w-4 h-4" style={{ color: '#2E5A44' }} />
                                حجم ورق الفاتورة
                            </label>
                            <p className="text-xs mb-3" style={{ color: '#9A978F' }}>
                                اختر مقاس الورق المستخدم لطباعة الفواتير تلقائياً
                            </p>
                            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                                {[
                                    { key: 'A4', title: 'A4', desc: 'ورقة كاملة (210 × 297 مم)', printer: printerA4 },
                                    { key: 'A5', title: 'A5', desc: 'نصف ورقة (148 × 210 مم)', printer: printerA5 },
                                    { key: '80mm', title: '80 مللي', desc: 'رول كاشير حراري (80mm)', printer: printer80mm },
                                ].map((size) => {
                                    const active = receiptSize === size.key
                                    return (
                                        <button
                                            key={size.key}
                                            type="button"
                                            onClick={() => setReceiptSize(size.key)}
                                            className="flex flex-col items-start p-3.5 rounded-xl text-right transition-all cursor-pointer"
                                            style={active
                                                ? { backgroundColor: '#EEF4F1', border: '1.5px solid #2E5A44', color: '#1A2D23' }
                                                : { backgroundColor: '#F4F3EF', border: '1.5px solid #E2E0DA', color: '#5C5950' }
                                            }
                                        >
                                            <span className="text-sm font-bold" style={{ color: active ? '#2E5A44' : '#1A2D23' }}>
                                                {size.title}
                                            </span>
                                            <span className="text-[11px] mt-0.5" style={{ color: '#7C7870' }}>
                                                {size.desc}
                                            </span>
                                            <span className="text-[10px] mt-1.5 font-semibold truncate max-w-full" style={{ color: active ? '#2E5A44' : '#8E8A80' }} dir="auto">
                                                🖨️ {size.printer || 'تلقائي (افتراضي النظام)'}
                                            </span>
                                        </button>
                                    )
                                })}
                            </div>
                        </div>

                        {/* Divider */}
                        <div style={{ borderTop: '1px solid #EAE8E2' }} />

                        {/* Per-Size Printer Mapping */}
                        <div>
                            <div className="flex items-center justify-between gap-2 mb-1">
                                <label className="flex items-center gap-2 text-sm font-bold" style={{ color: '#1A2D23' }}>
                                    <Printer className="w-4 h-4" style={{ color: '#2E5A44' }} />
                                    ربط كل مقاس ورق بطابعته
                                </label>
                                <button
                                    type="button"
                                    onClick={() => refetchPrinters()}
                                    disabled={isRefreshingPrinters}
                                    className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-bold transition-colors cursor-pointer disabled:opacity-50"
                                    style={{ backgroundColor: '#EEF4F1', color: '#2E5A44', border: '1px solid #ADCBBB' }}
                                >
                                    <RefreshCw className={`w-3.5 h-3.5 ${isRefreshingPrinters ? 'animate-spin' : ''}`} />
                                    تحديث الطابعات
                                </button>
                            </div>
                            <p className="text-xs mb-3" style={{ color: '#9A978F' }}>
                                حدّد الطابعة المخصصة لكل مقاس مرة واحدة — عند اختيار المقاس بالأعلى سيتم الطباعة على طابعته تلقائياً، ولو الطابعة غير متصلة حالياً سيتم التحويل تلقائياً للطابعة المتاحة.
                            </p>

                            {/* QZ Tray status */}
                            <div
                                className="flex flex-wrap items-center justify-between gap-2 px-3 py-2.5 rounded-xl mb-3 text-xs font-bold"
                                style={qzConnected
                                    ? { backgroundColor: '#EEF4F1', border: '1px solid #ADCBBB', color: '#2E5A44' }
                                    : { backgroundColor: '#FFF7E6', border: '1px solid #F2D49B', color: '#8A5A00' }
                                }
                            >
                                <div className="flex items-center gap-2">
                                    {qzConnected ? <Wifi className="w-4 h-4" /> : <WifiOff className="w-4 h-4" />}
                                    {qzConnected ? (
                                        <span>متصل بـ QZ Tray — الطباعة الصامتة مفعّلة</span>
                                    ) : (
                                        <span>
                                            غير متصل بـ QZ Tray — تأكد من تثبيت وتشغيل البرنامج على جهاز الكاشير{' '}
                                            <a href="https://qz.io/download/" target="_blank" rel="noreferrer" className="underline">(تحميل QZ Tray)</a>
                                        </span>
                                    )}
                                </div>
                                <div className="flex items-center gap-2">
                                    <a
                                        href={QZ_CERTIFICATE_DOWNLOAD_URL}
                                        className="flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white border border-[#E2E0DA] text-[#2E5A44]"
                                    >
                                        <Download className="w-3.5 h-3.5" />
                                        شهادة الثقة
                                    </a>
                                    <button
                                        type="button"
                                        disabled={!qzConnected || isTestPrinting}
                                        onClick={async () => {
                                            setIsTestPrinting(true)
                                            try {
                                                const target = await resolvePrintTarget({
                                                    receipt_size: receiptSize,
                                                    printer_80mm: printer80mm,
                                                    printer_a5: printerA5,
                                                    printer_a4: printerA4,
                                                    default_printer: defaultPrinter,
                                                })
                                                const used = await printHtmlWithQz(
                                                    buildTestReceiptHTML(target.paperSize, receiptName),
                                                    { paperSize: target.paperSize, printerName: target.printerName }
                                                )
                                                setAlert({
                                                    type: 'success',
                                                    message: target.fellBack
                                                        ? `طابعة (${receiptSize}) غير متصلة — تم التحويل تلقائياً إلى (${target.paperSize}) والطباعة على: ${used}`
                                                        : `تم إرسال الطباعة التجريبية (${target.paperSize}) إلى: ${used}`,
                                                })
                                            } catch (e) {
                                                setAlert({ type: 'error', message: `فشلت الطباعة التجريبية: ${e?.message || e}` })
                                            } finally {
                                                setIsTestPrinting(false)
                                            }
                                        }}
                                        className="flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#2E5A44] text-white disabled:opacity-50 cursor-pointer"
                                    >
                                        <Printer className="w-3.5 h-3.5" />
                                        {isTestPrinting ? 'جاري الطباعة...' : 'طباعة تجريبية'}
                                    </button>
                                </div>
                            </div>
                            <p className="text-[11px] mb-3" style={{ color: '#9A978F' }}>
                                لإلغاء رسالة «السماح» نهائياً: حمّل «شهادة الثقة» وضَعها باسم override.crt في مجلد QZ Tray مرة واحدة على كل جهاز كاشير.
                            </p>

                            <div className="space-y-3">
                                {[
                                    { key: '80mm', label: 'طابعة الـ 80 مللي (رول كاشير حراري)', value: printer80mm, setValue: setPrinter80mm },
                                    { key: 'A5', label: 'طابعة الـ A5 (نصف ورقة)', value: printerA5, setValue: setPrinterA5 },
                                    { key: 'A4', label: 'طابعة الـ A4 (ورقة كاملة)', value: printerA4, setValue: setPrinterA4 },
                                ].map((row) => {
                                    const isActiveSize = receiptSize === row.key
                                    const isSavedMissing = Boolean(row.value) && qzConnected && !printers.some((p) => p.name === row.value)
                                    return (
                                        <div
                                            key={row.key}
                                            className="p-3.5 rounded-xl transition-all"
                                            style={isActiveSize
                                                ? { backgroundColor: '#EEF4F1', border: '1.5px solid #2E5A44' }
                                                : { backgroundColor: '#F8F7F4', border: '1.5px solid #E2E0DA' }
                                            }
                                        >
                                            <div className="flex items-center justify-between gap-2 mb-2">
                                                <div className="flex items-center gap-2">
                                                    <Printer className="w-4 h-4 flex-shrink-0" style={{ color: isActiveSize ? '#2E5A44' : '#7C7870' }} />
                                                    <span className="text-xs sm:text-sm font-bold" style={{ color: '#1A2D23' }}>
                                                        {row.label}
                                                    </span>
                                                </div>
                                                {isActiveSize && (
                                                    <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-[#2E5A44] text-white">
                                                        المقاس المفعّل حالياً
                                                    </span>
                                                )}
                                            </div>
                                            <select
                                                value={row.value}
                                                onChange={(e) => row.setValue(e.target.value)}
                                                className="w-full px-3 py-2.5 rounded-xl text-sm font-semibold bg-white outline-none cursor-pointer"
                                                style={{ border: '1px solid #DCDAD3', color: '#1A2D23' }}
                                            >
                                                <option value="">تلقائي (الطابعة الافتراضية للنظام / الطابعة المتاحة)</option>
                                                {row.value && !printers.some((p) => p.name === row.value) && (
                                                    <option value={row.value}>
                                                        {row.value} (غير متصلة حالياً — سيتحول تلقائياً للمتاح)
                                                    </option>
                                                )}
                                                {printers.map((p) => (
                                                    <option key={p.name} value={p.name}>
                                                        {p.name}{p.is_system_default ? ' (افتراضي النظام)' : ''}
                                                    </option>
                                                ))}
                                            </select>
                                            {isSavedMissing && (
                                                <p className="text-[11px] font-semibold mt-1.5" style={{ color: '#8A5A00' }}>
                                                    الطابعة «{row.value}» غير متصلة حالياً بهذا الجهاز — سيتم التحويل تلقائياً للطابعة المتاحة عند الطباعة.
                                                </p>
                                            )}
                                        </div>
                                    )
                                })}

                                {!qzConnected && (
                                    <div className="px-4 py-3 rounded-xl text-xs text-[#7C7870] bg-[#FAF9F6] border border-[#EAE8E2]">
                                        شغّل برنامج QZ Tray على هذا الجهاز ثم اضغط «تحديث الطابعات» لعرض الطابعات المتصلة واختيارها لكل مقاس.
                                    </div>
                                )}
                            </div>
                        </div>

                        {/* Divider */}
                        <div style={{ borderTop: '1px solid #EAE8E2' }} />

                        {/* Barcode Printer & Paper Size */}
                        <div className="rounded-xl p-4 border border-[#EAE8E2] bg-[#FAF9F6] space-y-4">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                                <div>
                                    <label className="flex items-center gap-2 text-sm font-bold" style={{ color: '#1A2D23' }}>
                                        <Barcode className="w-4 h-4" style={{ color: '#2E5A44' }} />
                                        طابعة الباركود الافتراضية ومقاس الورق
                                    </label>
                                    <p className="text-xs mt-1" style={{ color: '#9A978F' }}>
                                        تُستخدم لطباعة ملصقات الباركود للمنتجات عبر QZ Tray
                                    </p>
                                </div>
                                <button
                                    type="button"
                                    disabled={!qzConnected || isTestBarcodePrinting}
                                    onClick={async () => {
                                        setIsTestBarcodePrinting(true)
                                        try {
                                            const html = buildBarcodeLabelsHTML(
                                                {
                                                    name: receiptName ? `منتج تجريبي - ${receiptName}` : 'منتج تجريبي',
                                                    barcode: '2000000000018',
                                                    price: 100,
                                                    unit: 'قطعة',
                                                },
                                                1,
                                                barcodePaperSize
                                            )
                                            const used = await printBarcodeWithQz(html, {
                                                paperSize: barcodePaperSize,
                                                printerName: defaultBarcodePrinter,
                                                copies: 1,
                                            })
                                            setAlert({
                                                type: 'success',
                                                message: `تم إرسال طباعة باركود تجريبي (${barcodePaperSize}) إلى: ${used}`,
                                            })
                                        } catch (e) {
                                            setAlert({ type: 'error', message: `فشلت طباعة الباركود التجريبي: ${e?.message || e}` })
                                        } finally {
                                            setIsTestBarcodePrinting(false)
                                        }
                                    }}
                                    className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold bg-[#2E5A44] text-white disabled:opacity-50 cursor-pointer"
                                >
                                    <Barcode className="w-3.5 h-3.5" />
                                    {isTestBarcodePrinting ? 'جاري الطباعة...' : 'طباعة باركود تجريبي'}
                                </button>
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                <div>
                                    <label className="block text-xs font-bold mb-1.5" style={{ color: '#1A2D23' }}>
                                        طابعة الباركود الافتراضية
                                    </label>
                                    <select
                                        value={defaultBarcodePrinter}
                                        onChange={(e) => setDefaultBarcodePrinter(e.target.value)}
                                        className="w-full px-3 py-2.5 rounded-xl text-sm font-semibold bg-white outline-none cursor-pointer"
                                        style={{ border: '1px solid #DCDAD3', color: '#1A2D23' }}
                                    >
                                        <option value="">طابعة النظام الافتراضية (تلقائي)</option>
                                        {defaultBarcodePrinter && !printers.some((p) => p.name === defaultBarcodePrinter) && (
                                            <option value={defaultBarcodePrinter}>
                                                {defaultBarcodePrinter} (غير متصلة حالياً)
                                            </option>
                                        )}
                                        {printers.map((p) => (
                                            <option key={p.name} value={p.name}>
                                                {p.name}{p.is_system_default ? ' (افتراضي النظام)' : ''}
                                            </option>
                                        ))}
                                    </select>
                                    {defaultBarcodePrinter && qzConnected && !printers.some((p) => p.name === defaultBarcodePrinter) && (
                                        <p className="text-[11px] font-semibold mt-1.5" style={{ color: '#8A5A00' }}>
                                            الطابعة «{defaultBarcodePrinter}» غير متصلة حالياً بهذا الجهاز.
                                        </p>
                                    )}
                                </div>

                                <div>
                                    <label className="block text-xs font-bold mb-1.5" style={{ color: '#1A2D23' }}>
                                        مقاس ورق طابعة الباركود
                                    </label>
                                    <select
                                        value={barcodePaperSize}
                                        onChange={(e) => setBarcodePaperSize(e.target.value)}
                                        className="w-full px-3 py-2.5 rounded-xl text-sm font-semibold bg-white outline-none cursor-pointer"
                                        style={{ border: '1px solid #DCDAD3', color: '#1A2D23' }}
                                    >
                                        <option value="80mm">رول حراري 80 مللي (الافتراضي)</option>
                                        <option value="50x30mm">ملصق 50 × 30 مللي</option>
                                        <option value="40x30mm">ملصق 40 × 30 مللي</option>
                                        <option value="A5">ورق A5 (148 × 210 مم)</option>
                                        <option value="A4">ورق A4 (210 × 297 مم)</option>
                                    </select>
                                    <p className="text-[11px] mt-1.5" style={{ color: '#9A978F' }}>
                                        المقاس الافتراضي لطابعة الباركود مضبوط على 80 مللي
                                    </p>
                                </div>
                            </div>
                        </div>
                    </div>

                    {/* POS Settings Section Header */}
                    <div className="flex items-center gap-3 pt-2 mb-2">
                        <div className="w-10 h-10 rounded-xl flex items-center justify-center flex-shrink-0"
                            style={{ backgroundColor: '#EEF4F1' }}>
                            <ShoppingBag className="w-5 h-5" style={{ color: '#2E5A44' }} />
                        </div>
                        <div>
                            <h2 className="text-base font-bold" style={{ color: '#1A2D23' }}>إعدادات شاشة المبيعات (POS)</h2>
                            <p className="text-xs" style={{ color: '#9A978F' }}>تخصيص الخيارات الافتراضية عند البيع في شاشة المبيعات</p>
                        </div>
                    </div>

                    {/* POS Settings Card */}
                    <div className="rounded-2xl p-6 space-y-6" style={{ backgroundColor: '#FFFFFF', border: '1px solid #EAE8E2' }}>

                        {/* Default Payment Type */}
                        <div>
                            <label className="block text-sm font-bold mb-1" style={{ color: '#1A2D23' }}>
                                نوع البيع الافتراضي للفاتورة
                            </label>
                            <p className="text-xs mb-3" style={{ color: '#9A978F' }}>
                                يتم تحديده تلقائياً عند فتح شاشة المبيعات أو بدء فاتورة جديدة
                            </p>
                            <div className="grid grid-cols-2 gap-3">
                                <button
                                    type="button"
                                    onClick={() => setDefaultPaymentType('كاش')}
                                    className="flex items-center justify-center gap-2 py-3 px-4 rounded-xl text-sm font-bold transition-all cursor-pointer"
                                    style={defaultPaymentType === 'كاش'
                                        ? { backgroundColor: '#2E5A44', color: '#FFFFFF', border: '1.5px solid #2E5A44' }
                                        : { backgroundColor: '#F4F3EF', color: '#5C5950', border: '1.5px solid #E2E0DA' }
                                    }
                                >
                                    <Banknote className="w-4 h-4" />
                                    كاش
                                </button>
                                <button
                                    type="button"
                                    onClick={() => setDefaultPaymentType('آجل')}
                                    className="flex items-center justify-center gap-2 py-3 px-4 rounded-xl text-sm font-bold transition-all cursor-pointer"
                                    style={defaultPaymentType === 'آجل'
                                        ? { backgroundColor: '#C0392B', color: '#FFFFFF', border: '1.5px solid #C0392B' }
                                        : { backgroundColor: '#F4F3EF', color: '#5C5950', border: '1.5px solid #E2E0DA' }
                                    }
                                >
                                    <CreditCard className="w-4 h-4" />
                                    آجل
                                </button>
                            </div>
                        </div>

                        {/* Divider */}
                        <div style={{ borderTop: '1px solid #EAE8E2' }} />

                        {/* Default Price Tier */}
                        <div>
                            <label className="block text-sm font-bold mb-1" style={{ color: '#1A2D23' }}>
                                السعر الافتراضي في الـ POS
                            </label>
                            <p className="text-xs mb-3" style={{ color: '#9A978F' }}>
                                يتم تحديد هذه الفئة السعرية تلقائياً عند فتح شاشة المبيعات أو بدء فاتورة جديدة
                            </p>
                            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                                {[
                                    { key: 'wholesale', label: 'جملة' },
                                    { key: 'super_wholesale', label: 'جملة الجملة' },
                                    { key: 'retail', label: 'تجزئة' },
                                    { key: 'app', label: 'سعر التطبيق' },
                                ].map((tier) => (
                                    <button
                                        key={tier.key}
                                        type="button"
                                        onClick={() => setDefaultPriceTier(tier.key)}
                                        className="py-2.5 px-3 rounded-xl text-xs sm:text-sm font-bold transition-all cursor-pointer"
                                        style={defaultPriceTier === tier.key
                                            ? { backgroundColor: '#2E5A44', color: '#FFFFFF', border: '1.5px solid #2E5A44' }
                                            : { backgroundColor: '#F4F3EF', color: '#5C5950', border: '1.5px solid #E2E0DA' }
                                        }
                                    >
                                        {tier.label}
                                    </button>
                                ))}
                            </div>
                        </div>

                        {/* Divider */}
                        <div style={{ borderTop: '1px solid #EAE8E2' }} />

                        {/* Show Invoice Profit in POS */}
                        <div className="flex items-center justify-between gap-4">
                            <div className="flex items-start gap-3">
                                <div className="w-9 h-9 rounded-xl flex items-center justify-center flex-shrink-0 mt-0.5"
                                    style={{ backgroundColor: '#EEF4F1' }}>
                                    <TrendingUp className="w-4 h-4" style={{ color: '#2E5A44' }} />
                                </div>
                                <div>
                                    <label className="block text-sm font-bold" style={{ color: '#1A2D23' }}>
                                        إظهار مكسب الفاتورة في الـ POS
                                    </label>
                                    <p className="text-xs mt-0.5" style={{ color: '#9A978F' }}>
                                        عرض صافي أرباح الطلب الحالي أسفل السلة في شاشة المبيعات
                                    </p>
                                </div>
                            </div>
                            <button
                                type="button"
                                role="switch"
                                aria-checked={showProfit}
                                onClick={() => setShowProfit(prev => !prev)}
                                className="relative inline-flex h-7 w-12 flex-shrink-0 items-center rounded-full transition-colors duration-200 cursor-pointer focus:outline-none"
                                style={{ backgroundColor: showProfit ? '#2E5A44' : '#D6D4CE' }}
                            >
                                <span
                                    className={`inline-block h-5 w-5 transform rounded-full bg-white shadow transition-transform duration-200 ${
                                        showProfit ? '-translate-x-6' : '-translate-x-1'
                                    }`}
                                />
                            </button>
                        </div>

                        {/* Divider */}
                        <div style={{ borderTop: '1px solid #EAE8E2' }} />

                        {/* Auto Print Receipt in POS */}
                        <div className="flex items-center justify-between gap-4">
                            <div className="flex items-start gap-3">
                                <div className="w-9 h-9 rounded-xl flex items-center justify-center flex-shrink-0 mt-0.5"
                                    style={{ backgroundColor: '#EEF4F1' }}>
                                    <Printer className="w-4 h-4" style={{ color: '#2E5A44' }} />
                                </div>
                                <div>
                                    <label className="block text-sm font-bold" style={{ color: '#1A2D23' }}>
                                        طباعة الفاتورة تلقائياً بعد إتمام الطلب
                                    </label>
                                    <p className="text-xs mt-0.5" style={{ color: '#9A978F' }}>
                                        عند التفعيل تُطبع الفاتورة مباشرة فور إتمام الطلب، وعند الإيقاف تظهر نافذة معاينة وطباعة الفاتورة
                                    </p>
                                </div>
                            </div>
                            <button
                                type="button"
                                role="switch"
                                aria-checked={autoPrint}
                                onClick={() => setAutoPrint(prev => !prev)}
                                className="relative inline-flex h-7 w-12 flex-shrink-0 items-center rounded-full transition-colors duration-200 cursor-pointer focus:outline-none"
                                style={{ backgroundColor: autoPrint ? '#2E5A44' : '#D6D4CE' }}
                            >
                                <span
                                    className={`inline-block h-5 w-5 transform rounded-full bg-white shadow transition-transform duration-200 ${
                                        autoPrint ? '-translate-x-6' : '-translate-x-1'
                                    }`}
                                />
                            </button>
                        </div>

                        {/* Divider */}
                        <div style={{ borderTop: '1px solid #EAE8E2' }} />

                        {/* Default Customer in POS */}
                        <div>
                            <label className="flex items-center gap-2 text-sm font-bold mb-1" style={{ color: '#1A2D23' }}>
                                <User className="w-4 h-4" style={{ color: '#2E5A44' }} />
                                العميل الافتراضي في الـ POS
                            </label>
                            <p className="text-xs mb-3" style={{ color: '#9A978F' }}>
                                يتم اختياره تلقائياً عند فتح شاشة المبيعات أو بعد إتمام كل فاتورة (اختياري)
                            </p>

                            <div className="relative" ref={customerDropdownRef}>
                                <div
                                    className="w-full flex items-center justify-between gap-2 rounded-xl text-sm font-medium transition-all"
                                    style={{
                                        backgroundColor: '#F4F3EF',
                                        border: showCustomerDropdown ? '1.5px solid #3A7259' : '1.5px solid #E2E0DA',
                                        color: selectedDefaultCustomer ? '#1A2D23' : '#9A978F',
                                    }}
                                >
                                    <button
                                        type="button"
                                        onClick={() => setShowCustomerDropdown(v => !v)}
                                        className="flex-1 flex items-center justify-between gap-2 px-4 py-3 text-right min-w-0 cursor-pointer focus:outline-none"
                                    >
                                        <div className="flex items-center gap-2 min-w-0">
                                            <User className="w-4 h-4 flex-shrink-0" style={{ color: selectedDefaultCustomer ? '#2E5A44' : '#9A978F' }} />
                                            <span className="truncate font-semibold">
                                                {selectedDefaultCustomer ? selectedDefaultCustomer.name : 'بدون عميل افتراضي (اختيار يدوي)'}
                                            </span>
                                        </div>
                                        <ChevronDown className={`w-4 h-4 text-[#9A978F] flex-shrink-0 transition-transform duration-200 ${showCustomerDropdown ? 'rotate-180' : ''}`} />
                                    </button>
                                    {selectedDefaultCustomer && (
                                        <button
                                            type="button"
                                            onClick={() => {
                                                setDefaultCustomerId('')
                                                setCustomerSearch('')
                                            }}
                                            className="p-1.5 ml-2 rounded-lg hover:bg-[#E2E0DA] text-[#7C7870] flex-shrink-0 cursor-pointer"
                                            title="إزالة العميل الافتراضي"
                                        >
                                            <X className="w-3.5 h-3.5" />
                                        </button>
                                    )}
                                </div>

                                {showCustomerDropdown && (
                                    <div className="absolute top-full right-0 left-0 mt-1.5 bg-white border border-[#EAE8E2] rounded-xl shadow-xl z-50 overflow-hidden">
                                        <div className="p-2 border-b border-[#F0EDE8]">
                                            <div className="relative">
                                                <Search className="absolute right-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-[#9A978F]" />
                                                <input
                                                    type="text"
                                                    value={customerSearch}
                                                    onChange={(e) => setCustomerSearch(e.target.value)}
                                                    placeholder="ابحث عن عميل..."
                                                    autoFocus
                                                    className="w-full pr-8 pl-3 py-1.5 text-sm rounded-lg border border-[#E2E0DA] focus:outline-none focus:border-[#3A7259] text-right"
                                                />
                                            </div>
                                        </div>

                                        <div className="max-h-52 overflow-y-auto">
                                            <button
                                                type="button"
                                                onClick={() => {
                                                    setDefaultCustomerId('')
                                                    setCustomerSearch('')
                                                    setShowCustomerDropdown(false)
                                                }}
                                                className={`w-full text-right px-3 py-2.5 text-sm hover:bg-[#FAF9F6] transition-colors flex items-center justify-between border-b border-[#F5F3EE] ${
                                                    !defaultCustomerId ? 'bg-[#EEF4F1] font-bold text-[#2E5A44]' : 'text-[#7C7870]'
                                                }`}
                                            >
                                                <span>بدون عميل افتراضي (اختيار يدوي)</span>
                                            </button>

                                            {filteredCustomers.length === 0 ? (
                                                <div className="py-5 text-center text-xs text-[#9A978F]">لا يوجد عملاء مطابقون</div>
                                            ) : (
                                                filteredCustomers.map(c => (
                                                    <button
                                                        key={c.id}
                                                        type="button"
                                                        onClick={() => {
                                                            setDefaultCustomerId(String(c.id))
                                                            setCustomerSearch('')
                                                            setShowCustomerDropdown(false)
                                                        }}
                                                        className={`w-full text-right px-3 py-2.5 text-sm hover:bg-[#FAF9F6] transition-colors flex items-center gap-2 border-b border-[#F9F7F4] last:border-0 ${
                                                            String(defaultCustomerId) === String(c.id) ? 'bg-[#EEF4F1] font-bold text-[#2E5A44]' : 'text-[#1A2D23]'
                                                        }`}
                                                    >
                                                        <div className="w-6 h-6 rounded-full bg-[#D5E6DC] flex items-center justify-center flex-shrink-0">
                                                            <User className="w-3 h-3 text-[#2E5A44]" />
                                                        </div>
                                                        <span>{c.name}</span>
                                                    </button>
                                                ))
                                            )}
                                        </div>
                                    </div>
                                )}
                            </div>
                        </div>
                    </div>


                    {/* Save */}
                    <div className="flex justify-end">
                        <button
                            type="submit"
                            disabled={processing}
                            className="flex items-center gap-2 px-8 py-3 rounded-xl text-sm font-bold text-white transition-all hover:opacity-90 active:scale-95 disabled:opacity-60 shadow-md"
                            style={{ backgroundColor: '#2E5A44', boxShadow: '0 4px 12px rgba(46,90,68,0.3)' }}
                        >
                            <Save className="w-4 h-4" />
                            {processing ? 'جارٍ الحفظ...' : 'حفظ الإعدادات'}
                        </button>
                    </div>
                </form>
            </div>
        </AppLayout>
    )
}
