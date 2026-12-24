// QZ Tray client service — true silent printing from the browser (works on cloud hosting).
// The cashier PC must run the QZ Tray desktop app (https://qz.io/download/).
// All browser-only code is guarded so Vite SSR never touches WebSocket/window.
import qz from 'qz-tray'
import api from './api'

const isBrowser = typeof window !== 'undefined'

let securityConfigured = false
let connectPromise = null

function configureSecurity() {
    if (!isBrowser || securityConfigured) return
    securityConfigured = true

    qz.security.setSignatureAlgorithm('SHA512')

    qz.security.setCertificatePromise((resolve) => {
        api.get('/qz/certificate')
            .then((res) => resolve(res.data?.certificate || ''))
            .catch(() => resolve(''))
    })

    qz.security.setSignaturePromise((toSign) => (resolve, reject) => {
        api.post('/qz/sign', { request: toSign })
            .then((res) => resolve(res.data?.signature || ''))
            .catch(reject)
    })
}

export function isQzConnected() {
    return isBrowser && qz.websocket.isActive()
}

export async function connectQz() {
    if (!isBrowser) throw new Error('QZ Tray متاح فقط في المتصفح')
    configureSecurity()

    if (qz.websocket.isActive()) return true
    if (connectPromise) return connectPromise

    connectPromise = qz.websocket
        .connect({ retries: 1, delay: 1 })
        .then(() => true)
        .finally(() => {
            connectPromise = null
        })

    return connectPromise
}

export async function discoverQzPrinters() {
    if (!isBrowser) return { connected: false, printers: [], defaultPrinter: '' }
    try {
        await connectQz()
        const [found, sysDefault] = await Promise.all([
            qz.printers.find(),
            qz.printers.getDefault().catch(() => ''),
        ])
        const list = Array.isArray(found) ? found : [found].filter(Boolean)
        return {
            connected: true,
            defaultPrinter: sysDefault || '',
            printers: list.map((name) => ({ name, is_system_default: name === sysDefault })),
        }
    } catch (error) {
        return {
            connected: false,
            printers: [],
            defaultPrinter: '',
            error: error?.message || String(error),
        }
    }
}

async function resolvePrinter(printerName) {
    if (printerName) {
        try {
            const found = await qz.printers.find()
            const list = Array.isArray(found) ? found : [found]
            if (list.includes(printerName)) return printerName
        } catch {
            /* ignore and fall back to system default */
        }
    }
    return qz.printers.getDefault()
}

// Resolve both the effective paper size AND target printer based on per-size settings
// (`printer_80mm`, `printer_a5`, `printer_a4`) and currently connected QZ Tray printers.
// If the chosen size's printer is unavailable (e.g. A5 printer unplugged) while another
// mapped printer IS connected (e.g. 80mm thermal printer), automatically falls back to it.
export async function resolvePrintTarget(settings = {}) {
    if (!isBrowser) throw new Error('QZ Tray متاح فقط في المتصفح')
    await connectQz()

    const [found, sysDefaultRaw] = await Promise.all([
        qz.printers.find(),
        qz.printers.getDefault().catch(() => ''),
    ])
    const available = (Array.isArray(found) ? found : [found]).filter(Boolean)
    const sysDefault = sysDefaultRaw || available[0] || ''

    const desiredSize = ['A4', 'A5', '80mm'].includes(settings?.receipt_size)
        ? settings.receipt_size
        : 'A4'

    const sizePrinters = {
        '80mm': (settings?.printer_80mm || '').trim(),
        A5: (settings?.printer_a5 || '').trim(),
        A4: (settings?.printer_a4 || '').trim(),
    }
    const fallbackOrder = ['80mm', 'A5', 'A4'].filter((s) => s !== desiredSize)
    const desiredPrinter = sizePrinters[desiredSize]

    if (desiredPrinter && available.includes(desiredPrinter)) {
        return { paperSize: desiredSize, printerName: desiredPrinter, fellBack: false }
    }

    if (desiredPrinter && !available.includes(desiredPrinter)) {
        for (const altSize of fallbackOrder) {
            const altPrinter = sizePrinters[altSize]
            if (altPrinter && available.includes(altPrinter)) {
                return { paperSize: altSize, printerName: altPrinter, fellBack: true }
            }
        }
        return { paperSize: desiredSize, printerName: sysDefault, fellBack: false }
    }

    const otherMappedConnected = new Set(
        fallbackOrder.map((s) => sizePrinters[s]).filter((p) => p && available.includes(p))
    )

    const legacyDefault = (settings?.default_printer || '').trim()
    if (legacyDefault && available.includes(legacyDefault) && !otherMappedConnected.has(legacyDefault)) {
        return { paperSize: desiredSize, printerName: legacyDefault, fellBack: false }
    }
    if (sysDefault && !otherMappedConnected.has(sysDefault)) {
        return { paperSize: desiredSize, printerName: sysDefault, fellBack: false }
    }
    const unmapped = available.find((p) => !otherMappedConnected.has(p))
    if (unmapped) {
        return { paperSize: desiredSize, printerName: unmapped, fellBack: false }
    }
    for (const altSize of fallbackOrder) {
        const altPrinter = sizePrinters[altSize]
        if (altPrinter && available.includes(altPrinter)) {
            return { paperSize: altSize, printerName: altPrinter, fellBack: true }
        }
    }

    return { paperSize: desiredSize, printerName: sysDefault, fellBack: false }
}

function blobToDataUrl(blob) {
    return new Promise((resolve, reject) => {
        const reader = new FileReader()
        reader.onload = () => resolve(reader.result)
        reader.onerror = reject
        reader.readAsDataURL(blob)
    })
}

// QZ Tray renders HTML outside the browser (no cookies / relative URLs),
// so inline images (e.g. the store logo) as data: URIs.
async function inlineLogoImages(html) {
    const regex = /<img\b[^>]*?\bsrc=["']([^"']+)["']/gi
    const urls = new Set()
    let m
    while ((m = regex.exec(html)) !== null) {
        if (!m[1].startsWith('data:')) urls.add(m[1])
    }
    let out = html
    for (const url of urls) {
        try {
            const abs = new URL(url, window.location.origin).href
            const res = await fetch(abs, { credentials: 'same-origin' })
            if (!res.ok) continue
            const dataUrl = await blobToDataUrl(await res.blob())
            out = out.split(url).join(dataUrl)
        } catch {
            /* keep original url */
        }
    }
    return out
}

const PX_PER_MM = 96 / 25.4
const RENDER_SCALE = 3 // ~288dpi for crisp thermal/laser output
const BARCODE_RENDER_SCALE = 4 // ~384dpi for razor-sharp 1D barcode bars & Arabic text

const PAPER = {
    '80mm': { width: 80, height: null, margin: 2, marginX: 4 },
    '50x30mm': { width: 50, height: 30, margin: 1.5, marginX: 1.5 },
    '40x30mm': { width: 40, height: 30, margin: 1.5, marginX: 1.5 },
    A5: { width: 148, height: 210, margin: 8, marginX: 8 },
    A4: { width: 210, height: 297, margin: 8, marginX: 8 },
}

function escapeXmlText(text) {
    return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
}

function loadImage(src) {
    return new Promise((resolve, reject) => {
        const img = new Image()
        img.onload = () => resolve(img)
        img.onerror = reject
        img.src = src
    })
}

// Render the receipt HTML with the BROWSER engine (correct Arabic shaping & RTL)
// into a PNG canvas of exact content width (mm). Returns the canvas.
async function renderHtmlToCanvas(html, contentWidthMm, fixedHeightMm = null, scale = RENDER_SCALE) {
    const parsed = new DOMParser().parseFromString(html, 'text/html')
    let css = [...parsed.querySelectorAll('style')].map((st) => st.textContent).join('\n')
    parsed.querySelectorAll('style, script, link').forEach((n) => n.remove())
    parsed.querySelectorAll('img').forEach((im) => {
        const src = im.getAttribute('src') || ''
        if (!src.startsWith('data:')) im.remove()
    })

    // Drop print-only page rules and map html/body selectors onto our root wrapper
    css = css
        .replace(/@page\s*\{[^}]*\}/g, '')
        .replace(/(^|[\s,{}>+~])(html|body)(?=[\s,{:.>[])/g, '$1.qz-root')

    const dir = parsed.documentElement.getAttribute('dir') || parsed.body.getAttribute('dir') || 'rtl'
    const widthPx = Math.round(contentWidthMm * PX_PER_MM)
    const fixedHeightPx = fixedHeightMm != null ? Math.round(fixedHeightMm * PX_PER_MM) : null
    const rootStyle = `${parsed.body.getAttribute('style') || ''};width:${widthPx}px;max-width:${widthPx}px;${fixedHeightPx != null ? `height:${fixedHeightPx}px;overflow:hidden;` : ''}margin:0 auto;box-sizing:border-box;background:#fff;`

    // 1) Lay it out in an isolated iframe to measure the real height
    const iframe = document.createElement('iframe')
    iframe.style.cssText = `position:fixed;left:-10000px;top:0;width:${widthPx + 20}px;height:${fixedHeightPx != null ? fixedHeightPx + 20 : 100}px;border:0;visibility:hidden;`
    document.body.appendChild(iframe)
    let root
    try {
        const doc = iframe.contentDocument
        doc.open()
        doc.write(`<!DOCTYPE html><html dir="${dir}"><head><meta charset="UTF-8"><style>${css}</style></head><body style="margin:0;padding:0;"><div class="qz-root" dir="${dir}" style="${rootStyle}">${parsed.body.innerHTML}</div></body></html>`)
        doc.close()
        await Promise.all([...doc.images].map((im) => (im.complete ? null : im.decode().catch(() => null))))
        if (doc.fonts?.ready) await doc.fonts.ready
        await new Promise((r) => setTimeout(r, 50))
        root = doc.querySelector('.qz-root')
        const heightPx = fixedHeightPx != null ? fixedHeightPx : (Math.ceil(root.scrollHeight) + 2)

        // 2) Serialize into SVG foreignObject and rasterize it on a canvas
        const xhtml = new XMLSerializer().serializeToString(root)
        const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${widthPx}" height="${heightPx}"><foreignObject x="0" y="0" width="100%" height="100%"><div xmlns="http://www.w3.org/1999/xhtml" style="margin:0;padding:0;"><style>${escapeXmlText(css)}</style>${xhtml}</div></foreignObject></svg>`
        const img = await loadImage('data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg))

        const canvas = document.createElement('canvas')
        canvas.width = Math.round(widthPx * scale)
        canvas.height = Math.round(heightPx * scale)
        const ctx = canvas.getContext('2d')
        ctx.fillStyle = '#ffffff'
        ctx.fillRect(0, 0, canvas.width, canvas.height)
        ctx.scale(scale, scale)
        ctx.drawImage(img, 0, 0, widthPx, heightPx)
        return canvas
    } finally {
        iframe.remove()
    }
}

// Split a tall canvas into page-sized slices (for A4 / A5 multi-page invoices)
function sliceCanvas(canvas, sliceHeightPx) {
    if (canvas.height <= sliceHeightPx) return [canvas]
    const slices = []
    for (let y = 0; y < canvas.height; y += sliceHeightPx) {
        const h = Math.min(sliceHeightPx, canvas.height - y)
        const c = document.createElement('canvas')
        c.width = canvas.width
        c.height = sliceHeightPx
        const ctx = c.getContext('2d')
        ctx.fillStyle = '#ffffff'
        ctx.fillRect(0, 0, c.width, c.height)
        ctx.drawImage(canvas, 0, y, canvas.width, h, 0, 0, canvas.width, h)
        slices.push(c)
    }
    return slices
}

const toBase64 = (canvas) => canvas.toDataURL('image/png').split(',')[1]

function uint8ToBase64(u8) {
    let binary = ''
    const chunkSize = 0x8000
    for (let i = 0; i < u8.length; i += chunkSize) {
        binary += String.fromCharCode.apply(null, u8.subarray(i, i + chunkSize))
    }
    return btoa(binary)
}

async function canvasToPdfImage(canvas) {
    const ctx = canvas.getContext('2d')
    const { width, height } = canvas
    if (typeof CompressionStream !== 'undefined' && ctx) {
        const rgba = ctx.getImageData(0, 0, width, height).data
        const gray = new Uint8Array(width * height)
        for (let i = 0, p = 0; i < gray.length; i++, p += 4) {
            gray[i] = rgba[p + 3] === 0
                ? 255
                : ((rgba[p] * 77 + rgba[p + 1] * 150 + rgba[p + 2] * 29) >> 8)
        }
        const cs = new CompressionStream('deflate')
        const writer = cs.writable.getWriter()
        writer.write(gray)
        writer.close()
        const chunks = []
        const reader = cs.readable.getReader()
        while (true) {
            const { done, value } = await reader.read()
            if (done) break
            chunks.push(value)
        }
        const total = chunks.reduce((s, c) => s + c.length, 0)
        const bytes = new Uint8Array(total)
        let off = 0
        for (const c of chunks) {
            bytes.set(c, off)
            off += c.length
        }
        return { width, height, bytes, filter: '/FlateDecode', colorSpace: '/DeviceGray' }
    }

    const jpegBase64 = canvas.toDataURL('image/jpeg', 0.98).split(',')[1]
    const raw = atob(jpegBase64)
    const bytes = new Uint8Array(raw.length)
    for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i)
    return { width, height, bytes, filter: '/DCTDecode', colorSpace: '/DeviceRGB' }
}

const mmToPt = (mm) => Number(((mm * 72) / 25.4).toFixed(3))

function buildMultiPagePdfBase64({ images, pageSpecs, pageWidthMm, pageHeightMm, marginXMm = 0, marginYMm = 0 }) {
    const enc = new TextEncoder()
    const chunks = []
    let offset = 0
    const offsets = [0]

    const pushBytes = (u8) => {
        chunks.push(u8)
        offset += u8.length
    }
    const pushStr = (s) => pushBytes(enc.encode(s))

    pushStr('%PDF-1.4\n')
    pushBytes(new Uint8Array([0x25, 0xE2, 0xE3, 0xCF, 0xD3, 0x0A]))

    const firstImgObj = 3
    const firstPagePairObj = firstImgObj + images.length
    const pageObjIds = pageSpecs.map((_, idx) => firstPagePairObj + idx * 2 + 1)

    offsets[1] = offset
    pushStr('1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n')

    offsets[2] = offset
    pushStr(`2 0 obj\n<< /Type /Pages /Count ${pageSpecs.length} /Kids [${pageObjIds.map((id) => `${id} 0 R`).join(' ')}] >>\nendobj\n`)

    images.forEach((im, idx) => {
        const objId = firstImgObj + idx
        offsets[objId] = offset
        pushStr(`${objId} 0 obj\n<< /Type /XObject /Subtype /Image /Width ${im.width} /Height ${im.height} /ColorSpace ${im.colorSpace} /BitsPerComponent 8 /Interpolate false /Filter ${im.filter} /Length ${im.bytes.length} >>\nstream\n`)
        pushBytes(im.bytes)
        pushStr('\nendstream\nendobj\n')
    })

    const pageW = mmToPt(pageWidthMm)
    const pageH = mmToPt(pageHeightMm)
    const posX = mmToPt(marginXMm)
    const topMarginPt = mmToPt(marginYMm)

    pageSpecs.forEach((spec, idx) => {
        const contentObjId = firstPagePairObj + idx * 2
        const pageObjId = contentObjId + 1
        const imgObjId = firstImgObj + spec.imageIndex
        const drawW = mmToPt(spec.contentWidthMm)
        const drawH = mmToPt(spec.contentHeightMm)
        const posY = Number((pageH - topMarginPt - drawH).toFixed(3))

        const streamStr = `q\n1 g\n0 0 ${pageW} ${pageH} re f\n${drawW} 0 0 ${drawH} ${posX} ${posY} cm\n/Im0 Do\nQ\n`
        const streamBytes = enc.encode(streamStr)

        offsets[contentObjId] = offset
        pushStr(`${contentObjId} 0 obj\n<< /Length ${streamBytes.length} >>\nstream\n`)
        pushBytes(streamBytes)
        pushStr('endstream\nendobj\n')

        offsets[pageObjId] = offset
        pushStr(`${pageObjId} 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pageW} ${pageH}] /CropBox [0 0 ${pageW} ${pageH}] /Rotate 0 /Resources << /XObject << /Im0 ${imgObjId} 0 R >> >> /Contents ${contentObjId} 0 R >>\nendobj\n`)
    })

    const totalObjs = offsets.length
    const xrefOffset = offset
    pushStr(`xref\n0 ${totalObjs}\n0000000000 65535 f \n`)
    for (let i = 1; i < totalObjs; i++) {
        pushStr(`${String(offsets[i]).padStart(10, '0')} 00000 n \n`)
    }
    pushStr(`trailer\n<< /Size ${totalObjs} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`)

    const out = new Uint8Array(offset)
    let p = 0
    for (const c of chunks) {
        out.set(c, p)
        p += c.length
    }
    return uint8ToBase64(out)
}

export async function printHtmlWithQz(html, { paperSize = 'A4', printerName = '' } = {}) {
    if (!isBrowser) throw new Error('QZ Tray متاح فقط في المتصفح')
    await connectQz()

    const printer = await resolvePrinter(printerName)
    if (!printer) throw new Error('لا توجد طابعة متاحة على هذا الجهاز')

    const paper = PAPER[paperSize] || PAPER.A4
    const contentWidthMm = paper.width - paper.margin * 2

    const prepared = await inlineLogoImages(html)
    const canvas = await renderHtmlToCanvas(prepared, contentWidthMm)

    // mm per canvas pixel
    const mmPerPx = contentWidthMm / canvas.width
    let pageHeightMm
    let images

    if (paper.height == null) {
        // Thermal roll: one page exactly as tall as the receipt.
        // Keep height > width so drivers never auto-switch to landscape.
        const contentHeightMm = canvas.height * mmPerPx
        pageHeightMm = Math.max(paper.width + 10, Math.ceil(contentHeightMm + paper.margin * 2 + 4))
        images = [canvas]
    } else {
        pageHeightMm = paper.height
        const contentHeightMm = paper.height - paper.margin * 2
        images = sliceCanvas(canvas, Math.floor(contentHeightMm / mmPerPx))
    }

    const config = qz.configs.create(printer, {
        units: 'mm',
        size: { width: paper.width, height: pageHeightMm, custom: paper.height == null },
        margins: { top: paper.margin, right: paper.margin, bottom: paper.margin, left: paper.margin },
        orientation: 'portrait',
        rotation: 0,
        scaleContent: true,
        rasterize: false,
        colorType: 'grayscale',
        interpolation: 'bicubic',
    })

    await qz.print(
        config,
        images.map((c) => ({ type: 'pixel', format: 'image', flavor: 'base64', data: toBase64(c) }))
    )
    return printer
}

export async function printBarcodeWithQz(html, { paperSize = '80mm', printerName = '', copies = 1 } = {}) {
    if (!isBrowser) throw new Error('QZ Tray متاح فقط في المتصفح')
    await connectQz()

    const printer = await resolvePrinter(printerName)
    if (!printer) throw new Error('لا توجد طابعة متاحة على هذا الجهاز')

    const sizeKey = PAPER[paperSize] ? paperSize : '80mm'
    const paper = PAPER[sizeKey]
    const marginX = paper.marginX ?? paper.margin
    const marginY = paper.margin
    const contentWidthMm = paper.width - marginX * 2
    const qty = Math.max(1, Math.min(60, parseInt(copies, 10) || 1))

    const prepared = await inlineLogoImages(html)

    let pageHeightMm
    let pdfImages
    let pageSpecs

    if (sizeKey === '50x30mm' || sizeKey === '40x30mm') {
        // Render ONE crisp sticker and embed it once inside a single multi-page PDF (`qty` pages)
        // so all stickers spool together in ONE print job / ONE file (identical to Desktop Electron).
        const parsed = new DOMParser().parseFromString(prepared, 'text/html')
        const firstSticker = parsed.querySelector('.sticker-page')
        let singleHtml = prepared
        if (firstSticker) {
            const styles = [...parsed.querySelectorAll('style')].map((st) => st.outerHTML).join('\n')
            singleHtml = `<!DOCTYPE html><html lang="ar" dir="rtl"><head><meta charset="UTF-8">${styles}</head><body>${firstSticker.outerHTML}</body></html>`
        }
        const contentHeightMm = paper.height - marginY * 2
        const canvas = await renderHtmlToCanvas(singleHtml, contentWidthMm, contentHeightMm, BARCODE_RENDER_SCALE)
        const pdfImg = await canvasToPdfImage(canvas)
        pageHeightMm = paper.height
        pdfImages = [pdfImg]
        pageSpecs = Array.from({ length: qty }, () => ({
            imageIndex: 0,
            contentWidthMm,
            contentHeightMm,
        }))
    } else if (paper.height == null) {
        // 80mm thermal strip: single continuous PDF page containing all `qty` labels stacked vertically.
        const canvas = await renderHtmlToCanvas(prepared, contentWidthMm, null, BARCODE_RENDER_SCALE)
        const mmPerPx = contentWidthMm / canvas.width
        const contentHeightMm = canvas.height * mmPerPx
        pageHeightMm = Math.max(paper.width + 10, Math.ceil(contentHeightMm + marginY * 2 + 4))
        const pdfImg = await canvasToPdfImage(canvas)
        pdfImages = [pdfImg]
        pageSpecs = [{
            imageIndex: 0,
            contentWidthMm,
            contentHeightMm,
        }]
    } else {
        // A4 / A5 multi-label grid sheet: slice into pages inside a single PDF document.
        const canvas = await renderHtmlToCanvas(prepared, contentWidthMm, null, BARCODE_RENDER_SCALE)
        const mmPerPx = contentWidthMm / canvas.width
        pageHeightMm = paper.height
        const contentHeightMm = paper.height - marginY * 2
        const slices = sliceCanvas(canvas, Math.max(1, Math.floor(contentHeightMm / mmPerPx)))
        pdfImages = await Promise.all(slices.map(canvasToPdfImage))
        pageSpecs = pdfImages.map((_, idx) => ({
            imageIndex: idx,
            contentWidthMm,
            contentHeightMm,
        }))
    }

    const pdfBase64 = buildMultiPagePdfBase64({
        images: pdfImages,
        pageSpecs,
        pageWidthMm: paper.width,
        pageHeightMm,
        marginXMm: marginX,
        marginYMm: marginY,
    })

    const isCustomSize = paper.height == null || sizeKey === '50x30mm' || sizeKey === '40x30mm'

    // Force explicit `orientation: 'portrait'` alongside `size` (width=50, height=30)
    // and `options: { pageWidth, pageHeight }`. When `orientation` is `null`, QZ Tray's PrintPDF.java
    // compares `bounds.getWidth() > bounds.getHeight()` against portrait driver media and sets
    // `PageFormat.LANDSCAPE` on a (50, 30) Paper, swapping PageFormat dimensions to (30, 50) and
    // rotating/shrinking the barcode 90° onto the side of the page.
    const config = qz.configs.create(printer, {
        units: 'mm',
        copies: 1,
        size: {
            width: paper.width,
            height: pageHeightMm,
            custom: isCustomSize,
        },
        margins: { top: 0, right: 0, bottom: 0, left: 0 },
        orientation: 'portrait',
        rotation: 0,
        scaleContent: true,
        rasterize: false,
        colorType: 'grayscale',
        interpolation: 'nearest-neighbor',
    })

    await qz.print(config, [
        {
            type: 'pixel',
            format: 'pdf',
            flavor: 'base64',
            data: pdfBase64,
            options: {
                pageWidth: paper.width,
                pageHeight: pageHeightMm,
                ignoreTransparency: true,
            },
        },
    ])
    return printer
}

export const QZ_CERTIFICATE_DOWNLOAD_URL = '/api/qz/certificate?download=1'
