import { useState } from 'react'
import { usePage } from '@inertiajs/react'
import { useQuery } from '@tanstack/react-query'
import { X, Copy, Check, Printer, RefreshCw, Barcode, AlertCircle } from 'lucide-react'
import { BarcodeSvg } from '../../../shared/components'
import { buildBarcodeSvgString } from '../../../shared/components/BarcodeSvg'
import { printBarcodeWithQz } from '../../../shared/services/qzTray'
import api from '../../../shared/services/api'

function escapeHtml(str) {
    return String(str ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
}

export function buildBarcodeLabelsHTML(product, count, paperSize = '80mm') {
    const qty = Math.max(1, Math.min(60, parseInt(count, 10) || 1))
    const priceLabel = Number(product.wholesale_price ?? product.price ?? 0).toFixed(2)
    const metaText = `${priceLabel} ج.م${product.unit ? ' / ' + escapeHtml(product.unit) : ''}`

    if (paperSize === '50x30mm' || paperSize === '40x30mm') {
        const is50 = paperSize === '50x30mm'
        const widthMm = is50 ? 50 : 40
        const svg = buildBarcodeSvgString(product.barcode, {
            height: 28,
            showText: true,
            maxWidth: is50 ? 150 : 120,
        })
        const cards = Array.from({ length: qty }, () => `
            <div class="sticker-page">
                <div class="sticker-name">${escapeHtml(product.name)}</div>
                <div class="sticker-svg">${svg}</div>
                <div class="sticker-meta">${metaText}</div>
            </div>
        `).join('')

        return `<!DOCTYPE html>
<html lang="ar" dir="rtl">
<head>
    <meta charset="UTF-8" />
    <style>
        @page { size: ${widthMm}mm 30mm; margin: 1.5mm; }
        * { margin: 0; padding: 0; box-sizing: border-box; }
        body { font-family: Arial, sans-serif; color: #111; background: #fff; }
        .sticker-page {
            width: 100%;
            height: 27mm;
            display: flex;
            flex-direction: column;
            align-items: center;
            justify-content: center;
            text-align: center;
            page-break-after: always;
            break-after: page;
            overflow: hidden;
        }
        .sticker-page:last-child { page-break-after: auto; break-after: auto; }
        .sticker-name {
            font-size: 9px;
            font-weight: bold;
            width: 100%;
            max-width: 100%;
            white-space: nowrap;
            overflow: hidden;
            text-overflow: ellipsis;
            margin-bottom: 1px;
            color: #000;
        }
        .sticker-svg {
            width: 100%;
            display: flex;
            justify-content: center;
            align-items: center;
            line-height: 1;
        }
        .sticker-meta { font-size: 9px; font-weight: bold; width: 100%; margin-top: 1px; color: #000; }
    </style>
</head>
<body>${cards}</body>
</html>`
    }

    if (paperSize === 'A5' || paperSize === 'A4') {
        const isA4 = paperSize === 'A4'
        const pageSpec = isA4 ? '210mm 297mm' : '148mm 210mm'
        const cols = isA4 ? 3 : 2
        const svg = buildBarcodeSvgString(product.barcode, { height: 42, showText: true, maxWidth: 165 })

        const cards = Array.from({ length: qty }, () => `
            <div class="label-card">
                <div class="label-name">${escapeHtml(product.name)}</div>
                <div class="label-svg">${svg}</div>
                <div class="label-meta">${metaText}</div>
            </div>
        `).join('')

        return `<!DOCTYPE html>
<html lang="ar" dir="rtl">
<head>
    <meta charset="UTF-8" />
    <style>
        @page { size: ${pageSpec}; margin: 8mm; }
        body { font-family: Arial, sans-serif; margin: 0; padding: 0; color: #111; background: #fff; }
        .grid { display: grid; grid-template-columns: repeat(${cols}, 1fr); gap: 8px; }
        .label-card {
            border: 1px dashed #bbb;
            border-radius: 6px;
            padding: 8px 6px;
            text-align: center;
            page-break-inside: avoid;
            break-inside: avoid;
        }
        .label-name {
            font-size: 12px;
            font-weight: bold;
            margin-bottom: 4px;
            white-space: nowrap;
            overflow: hidden;
            text-overflow: ellipsis;
        }
        .label-svg { width: 100%; display: flex; justify-content: center; margin: 2px 0; }
        .label-meta { font-size: 11px; font-weight: bold; margin-top: 3px; color: #2E5A44; }
    </style>
</head>
<body>
    <div class="grid">${cards}</div>
</body>
</html>`
    }

    // Default: 80mm thermal strip layout (single column, 72mm safe printable width inside 80mm roll)
    const stripHeightMm = Math.max(42, qty * 36 + 6)
    const svg = buildBarcodeSvgString(product.barcode, { height: 42, showText: true, maxWidth: 210 })
    const cards = Array.from({ length: qty }, () => `
        <div class="roll-label">
            <div class="label-name">${escapeHtml(product.name)}</div>
            <div class="label-svg">${svg}</div>
            <div class="label-meta">${metaText}</div>
        </div>
    `).join('')

    return `<!DOCTYPE html>
<html lang="ar" dir="rtl">
<head>
    <meta charset="UTF-8" />
    <style>
        @page { size: 80mm ${stripHeightMm}mm; margin: 2mm 4mm; }
        * { margin: 0; padding: 0; box-sizing: border-box; }
        body { font-family: Arial, sans-serif; width: 100%; max-width: 72mm; margin: 0 auto; color: #111; background: #fff; }
        .roll-list { display: flex; flex-direction: column; width: 100%; align-items: center; }
        .roll-label {
            width: 100%;
            height: 34mm;
            margin-bottom: 2mm;
            padding: 2mm 2mm;
            border-bottom: 1px dashed #888;
            display: flex;
            flex-direction: column;
            align-items: center;
            justify-content: center;
            text-align: center;
            overflow: hidden;
        }
        .roll-label:last-child { border-bottom: none; margin-bottom: 0; }
        .label-name {
            font-size: 11px;
            font-weight: bold;
            width: 100%;
            margin-bottom: 2px;
            white-space: nowrap;
            overflow: hidden;
            text-overflow: ellipsis;
        }
        .label-svg { width: 100%; display: flex; justify-content: center; margin: 1px 0; line-height: 1; }
        .label-meta { font-size: 11px; font-weight: bold; margin-top: 2px; color: #111; }
    </style>
</head>
<body>
    <div class="roll-list">${cards}</div>
</body>
</html>`
}

function printViaBrowser(html) {
    const win = window.open('', '_blank', 'width=480,height=640')
    if (!win) {
        return false
    }
    win.document.open()
    win.document.write(html)
    win.document.close()
    win.focus()
    setTimeout(() => {
        try { win.print() } catch { /* ignore */ }
    }, 250)
    return true
}

export default function BarcodeModal({ product, onClose }) {
    const { appSettings } = usePage().props || {}
    const { data: liveSettings } = useQuery({
        queryKey: ['settings'],
        queryFn: async () => {
            const res = await api.get('/settings')
            return res.data?.settings || {}
        },
        staleTime: 30000,
    })
    const [copied, setCopied] = useState(false)
    const [copies, setCopies] = useState(4)
    const [isPrinting, setIsPrinting] = useState(false)
    const [printStatus, setPrintStatus] = useState(null)

    const barcodePaperSize = liveSettings?.barcode_paper_size || appSettings?.barcode_paper_size || '80mm'
    const barcodePrinterName = liveSettings?.default_barcode_printer ?? appSettings?.default_barcode_printer ?? ''

    if (!product) return null

    const handleCopy = async () => {
        try {
            await navigator.clipboard.writeText(product.barcode || '')
            setCopied(true)
            setTimeout(() => setCopied(false), 1800)
        } catch {
            // Fallback ignored if clipboard unavailable
        }
    }

    const handlePrint = async () => {
        if (!product.barcode || isPrinting) return
        setIsPrinting(true)
        setPrintStatus(null)
        const qty = Math.max(1, Math.min(60, parseInt(copies, 10) || 1))
        const html = buildBarcodeLabelsHTML(product, qty, barcodePaperSize)
        try {
            const usedPrinter = await printBarcodeWithQz(html, {
                paperSize: barcodePaperSize,
                printerName: barcodePrinterName,
                copies: qty,
            })
            setPrintStatus({ type: 'success', message: `تم إرسال الطباعة (${barcodePaperSize}) إلى: ${usedPrinter}` })
        } catch (err) {
            const opened = printViaBrowser(html)
            if (opened) {
                setPrintStatus({ type: 'warning', message: 'QZ Tray غير متصل — تم فتح نافذة الطباعة من المتصفح.' })
            } else {
                setPrintStatus({ type: 'error', message: `فشلت الطباعة: ${err?.message || 'تأكد من تشغيل QZ Tray أو السماح بالنوافذ المنبثقة'}` })
            }
        } finally {
            setIsPrinting(false)
        }
    }

    return (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#FAF9F6]/70 backdrop-blur-md animate-fade-in">
            <div className="bg-white rounded-3xl border border-[#EAE8E2] w-full max-w-md p-6 shadow-2xl relative text-right" dir="rtl">
                <button
                    type="button"
                    onClick={onClose}
                    className="absolute left-5 top-5 p-2 rounded-xl hover:bg-[#FAF9F6] text-[#9A978F] hover:text-[#1A2D23] transition-colors"
                >
                    <X className="w-5 h-5" />
                </button>

                <div className="flex items-center gap-2.5 mb-5">
                    <div className="w-10 h-10 rounded-xl bg-[#EEF4F1] flex items-center justify-center text-[#2E5A44]">
                        <Barcode className="w-5 h-5" />
                    </div>
                    <div className="min-w-0">
                        <h3 className="text-base font-bold text-[#1A2D23] truncate">{product.name}</h3>
                        <p className="text-xs text-[#7C7870]">
                            {Number(product.wholesale_price ?? product.price ?? 0).toFixed(2)} ج.م {product.unit ? `• ${product.unit}` : ''}
                        </p>
                    </div>
                </div>

                <div className="bg-[#FAF9F6] border border-[#EAE8E2] rounded-2xl p-5 flex flex-col items-center gap-3 mb-5">
                    <div className="bg-white p-3 rounded-xl border border-[#EAE8E2] w-full flex justify-center">
                        <BarcodeSvg code={product.barcode} height={58} className="w-full max-w-[260px]" />
                    </div>
                    <div className="flex items-center gap-2">
                        <span className="font-mono text-sm font-bold text-[#1A2D23] bg-white px-3 py-1 rounded-lg border border-[#EAE8E2]" dir="ltr">
                            {product.barcode}
                        </span>
                        <button
                            type="button"
                            onClick={handleCopy}
                            className="flex items-center gap-1 px-3 py-1 rounded-lg text-xs font-bold border border-[#EAE8E2] bg-white hover:bg-[#EEF4F1] text-[#2E5A44] transition-colors"
                        >
                            {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                            <span>{copied ? 'تم النسخ' : 'نسخ'}</span>
                        </button>
                    </div>
                </div>

                <div className="mb-5">
                    <label className="block text-xs font-bold text-[#5C5950] mb-2">عدد الملصقات للطباعة</label>
                    <div className="flex items-center gap-2 flex-wrap">
                        {[1, 2, 4, 8, 12].map(n => (
                            <button
                                key={n}
                                type="button"
                                onClick={() => setCopies(n)}
                                className={`px-3 py-1.5 rounded-lg text-xs font-bold border transition-colors ${
                                    Number(copies) === n
                                        ? 'bg-[#2E5A44] text-white border-[#2E5A44]'
                                        : 'bg-white text-[#5C5950] border-[#EAE8E2] hover:bg-[#FAF9F6]'
                                }`}
                            >
                                {n}
                            </button>
                        ))}
                        <input
                            type="number"
                            min="1"
                            max="60"
                            value={copies}
                            onChange={(e) => setCopies(e.target.value)}
                            className="w-16 px-2 py-1.5 rounded-lg text-xs font-bold text-center border border-[#E2E0DA] bg-[#F4F3EF] focus:outline-none"
                        />
                    </div>
                </div>

                <div className="mb-3 px-3 py-2 rounded-xl bg-[#FAF9F6] border border-[#EAE8E2] flex items-center justify-between gap-2 text-xs">
                    <span className="text-[#7C7870] font-semibold flex items-center gap-1.5 flex-shrink-0">
                        <Printer className="w-3.5 h-3.5 text-[#2E5A44]" />
                        طابعة الباركود:
                    </span>
                    <div className="flex items-center gap-1.5 min-w-0">
                        <span className="font-bold text-[#1A2D23] truncate max-w-[165px]" title={barcodePrinterName || 'طابعة النظام الافتراضية'}>
                            {barcodePrinterName || 'طابعة النظام الافتراضية'}
                        </span>
                        <span className="px-2 py-0.5 rounded-md bg-[#EEF4F1] text-[#2E5A44] font-bold flex-shrink-0" dir="ltr">
                            {barcodePaperSize}
                        </span>
                    </div>
                </div>

                {printStatus && (
                    <div
                        className="mb-3 px-3 py-2 rounded-xl text-xs font-bold flex items-center gap-2 border"
                        style={{
                            backgroundColor: printStatus.type === 'success' ? '#EBF5EF' : printStatus.type === 'warning' ? '#FFF8E1' : '#FDEEEC',
                            borderColor: printStatus.type === 'success' ? '#ADCBBB' : printStatus.type === 'warning' ? '#F5D67B' : '#E8A09A',
                            color: printStatus.type === 'success' ? '#2E5A44' : printStatus.type === 'warning' ? '#9A6700' : '#922B21',
                        }}
                    >
                        {printStatus.type === 'success' ? <Check className="w-3.5 h-3.5 flex-shrink-0" /> : <AlertCircle className="w-3.5 h-3.5 flex-shrink-0" />}
                        <span>{printStatus.message}</span>
                    </div>
                )}

                <div className="flex gap-3">
                    <button
                        type="button"
                        onClick={handlePrint}
                        disabled={isPrinting}
                        className="flex-1 flex items-center justify-center gap-2 py-3 rounded-xl font-bold text-sm bg-[#2E5A44] hover:bg-[#234533] text-white transition-all shadow-md active:scale-95 disabled:opacity-60 cursor-pointer"
                    >
                        {isPrinting ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Printer className="w-4 h-4" />}
                        <span>{isPrinting ? 'جاري الطباعة...' : 'طباعة الباركود'}</span>
                    </button>
                    <button
                        type="button"
                        onClick={onClose}
                        className="px-5 py-3 rounded-xl font-bold text-sm border border-[#E2E0DA] text-[#5C5950] hover:bg-[#EAE8E2] transition-colors cursor-pointer"
                    >
                        إغلاق
                    </button>
                </div>
            </div>
        </div>
    )
}
