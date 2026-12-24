// Pure-JS vector SVG barcode generator supporting EAN-13 and Code 128B (100% offline-safe)

const EAN13_L = [
    '0001101', '0011001', '0010011', '0111101', '0100011',
    '0110001', '0101111', '0111011', '0110111', '0001011',
]
const EAN13_G = [
    '0100111', '0110011', '0011011', '0100001', '0011101',
    '0111001', '0000101', '0010001', '0001001', '0010111',
]
const EAN13_R = [
    '1110010', '1100110', '1101100', '1000010', '1011100',
    '1001110', '1010000', '1000100', '1001000', '1110100',
]
const EAN13_PARITY = [
    'LLLLLL', 'LLGLGG', 'LLGGLG', 'LLGGGL', 'LGLLGG',
    'LGGLLG', 'LGGGLL', 'LGLGLG', 'LGLGGL', 'LGGLGL',
]

// Standard Code 128 patterns (values 0..106: bar/space module widths)
const CODE128_PATTERNS = [
    '212222', '222122', '222221', '121223', '121322', '131222', '122213', '122312', '132212', '221213',
    '221312', '231212', '112232', '122132', '122231', '113222', '123122', '123221', '223211', '221132',
    '221231', '213212', '223112', '312131', '311222', '321122', '321221', '312212', '322112', '322211',
    '212123', '212321', '232121', '111323', '131123', '131321', '112313', '132113', '132311', '211313',
    '231113', '231311', '112133', '112331', '132131', '113123', '113321', '133121', '313121', '211331',
    '231131', '213113', '213311', '213131', '311123', '311321', '331121', '312113', '312311', '332111',
    '314111', '221411', '431111', '111224', '111422', '121124', '121421', '141122', '141221', '112214',
    '112412', '122114', '122411', '142112', '142211', '241211', '221114', '413111', '241112', '134111',
    '111242', '121142', '121241', '114212', '124112', '124211', '411212', '421112', '421211', '212141',
    '214121', '412121', '111143', '111341', '131141', '114113', '114311', '411113', '411311', '113141',
    '114131', '311141', '411131', '211412', '211214', '211232', '2331112',
]

export function isValidEan13(code) {
    if (!/^\d{13}$/.test(code)) return false
    let sum = 0
    for (let i = 0; i < 12; i++) {
        const digit = Number(code[i])
        sum += i % 2 === 0 ? digit : digit * 3
    }
    const check = (10 - (sum % 10)) % 10
    return check === Number(code[12])
}

function encodeEan13Runs(code) {
    const first = Number(code[0])
    const parity = EAN13_PARITY[first]
    let bits = '101' // start guard

    for (let i = 1; i <= 6; i++) {
        const d = Number(code[i])
        bits += parity[i - 1] === 'L' ? EAN13_L[d] : EAN13_G[d]
    }

    bits += '01010' // center guard

    for (let i = 7; i <= 12; i++) {
        const d = Number(code[i])
        bits += EAN13_R[d]
    }

    bits += '101' // end guard

    // Convert bit string into bars with guard flag
    const bars = []
    let x = 0
    let i = 0
    while (i < bits.length) {
        if (bits[i] === '1') {
            let j = i
            while (j < bits.length && bits[j] === '1') j++
            const isGuard = (i < 3) || (i >= 45 && i < 50) || (i >= 92)
            bars.push({ x, w: j - i, isGuard })
            x += j - i
            i = j
        } else {
            x++
            i++
        }
    }

    return { format: 'EAN13', totalModules: bits.length, bars }
}

function encodeCode128BRuns(code) {
    // Code 128B supports ASCII 32..126; strip unsupported chars safely
    const safeChars = [...code].filter(ch => {
        const c = ch.charCodeAt(0)
        return c >= 32 && c <= 126
    })
    if (safeChars.length === 0) return null

    const codes = [104] // Start Code B
    let checksum = 104
    safeChars.forEach((ch, idx) => {
        const val = ch.charCodeAt(0) - 32
        codes.push(val)
        checksum += (idx + 1) * val
    })
    codes.push(checksum % 103)
    codes.push(106) // Stop

    const bars = []
    let x = 0
    for (const c of codes) {
        const pattern = CODE128_PATTERNS[c]
        for (let i = 0; i < pattern.length; i++) {
            const width = Number(pattern[i])
            if (i % 2 === 0) {
                bars.push({ x, w: width, isGuard: false })
            }
            x += width
        }
    }

    return { format: 'CODE128', totalModules: x, bars }
}

export function computeBarcodeLayout(rawCode) {
    const code = String(rawCode ?? '').trim()
    if (!code) return null
    if (isValidEan13(code)) {
        return { code, ...encodeEan13Runs(code) }
    }
    const c128 = encodeCode128BRuns(code)
    return c128 ? { code, ...c128 } : null
}

function escapeXml(str) {
    return String(str)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
}

/**
 * Generate a standalone SVG string for inline HTML printing (e.g. NativePHP silent A5 label printing).
 */
export function buildBarcodeSvgString(rawCode, { height = 52, showText = true, maxWidth = 220 } = {}) {
    const layout = computeBarcodeLayout(rawCode)
    if (!layout) return ''

    const quiet = 11
    const svgUnitsW = layout.totalModules + quiet * 2
    const textHeight = showText ? 14 : 0
    const barHeight = height
    const totalHeight = barHeight + textHeight + (showText ? 6 : 4)
    const guardExtra = layout.format === 'EAN13' && showText ? 5 : 0

    const rects = layout.bars
        .map(b => `<rect x="${b.x + quiet}" y="2" width="${b.w}" height="${barHeight + (b.isGuard ? guardExtra : 0)}" fill="#000000" />`)
        .join('')

    let textMarkup = ''
    if (showText) {
        if (layout.format === 'EAN13') {
            const c = layout.code
            textMarkup = `
                <text x="${quiet - 2}" y="${barHeight + 14}" font-family="monospace" font-size="10" font-weight="bold" text-anchor="end" fill="#111111">${escapeXml(c[0])}</text>
                <text x="${quiet + 24}" y="${barHeight + 14}" font-family="monospace" font-size="10" font-weight="bold" text-anchor="middle" fill="#111111">${escapeXml(c.slice(1, 7))}</text>
                <text x="${quiet + 71}" y="${barHeight + 14}" font-family="monospace" font-size="10" font-weight="bold" text-anchor="middle" fill="#111111">${escapeXml(c.slice(7, 13))}</text>
            `
        } else {
            textMarkup = `<text x="${svgUnitsW / 2}" y="${barHeight + 14}" font-family="monospace" font-size="10" font-weight="bold" text-anchor="middle" fill="#111111">${escapeXml(layout.code)}</text>`
        }
    }

    return `<svg xmlns="http://www.w3.org/2000/svg" width="${maxWidth}" viewBox="0 0 ${svgUnitsW} ${totalHeight}" style="width:100%;max-width:${maxWidth}px;height:auto;display:block;margin:0 auto;background:#ffffff" shape-rendering="crispEdges">${rects}${textMarkup}</svg>`
}

export default function BarcodeSvg({ code, height = 52, showText = true, className = '' }) {
    const layout = computeBarcodeLayout(code)
    if (!layout) {
        return code ? (
            <span className={`font-mono text-xs text-[#5C5950] ${className}`} dir="ltr">{code}</span>
        ) : null
    }

    const quiet = 11
    const svgUnitsW = layout.totalModules + quiet * 2
    const textHeight = showText ? 14 : 0
    const totalHeight = height + textHeight + (showText ? 6 : 4)
    const guardExtra = layout.format === 'EAN13' && showText ? 5 : 0

    return (
        <svg
            viewBox={`0 0 ${svgUnitsW} ${totalHeight}`}
            className={`block bg-white select-none ${className}`}
            shapeRendering="crispEdges"
            dir="ltr"
            aria-label={`Barcode ${layout.code}`}
        >
            {layout.bars.map((b, idx) => (
                <rect
                    key={idx}
                    x={b.x + quiet}
                    y={2}
                    width={b.w}
                    height={height + (b.isGuard ? guardExtra : 0)}
                    fill="#000000"
                />
            ))}
            {showText && layout.format === 'EAN13' && (
                <>
                    <text x={quiet - 2} y={height + 14} fontFamily="monospace" fontSize="10" fontWeight="bold" textAnchor="end" fill="#111111">
                        {layout.code[0]}
                    </text>
                    <text x={quiet + 24} y={height + 14} fontFamily="monospace" fontSize="10" fontWeight="bold" textAnchor="middle" fill="#111111">
                        {layout.code.slice(1, 7)}
                    </text>
                    <text x={quiet + 71} y={height + 14} fontFamily="monospace" fontSize="10" fontWeight="bold" textAnchor="middle" fill="#111111">
                        {layout.code.slice(7, 13)}
                    </text>
                </>
            )}
            {showText && layout.format !== 'EAN13' && (
                <text x={svgUnitsW / 2} y={height + 14} fontFamily="monospace" fontSize="10" fontWeight="bold" textAnchor="middle" fill="#111111">
                    {layout.code}
                </text>
            )}
        </svg>
    )
}
