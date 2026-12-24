import { useEffect, useRef } from 'react'

/**
 * Normalize raw barcode text (strips control chars/whitespace and converts Arabic-Indic digits).
 */
export function normalizeBarcode(raw) {
    if (raw == null) return ''
    return String(raw)
        .replace(/[\u0660-\u0669]/g, ch => String(ch.charCodeAt(0) - 0x0660))
        .replace(/[\u06F0-\u06F9]/g, ch => String(ch.charCodeAt(0) - 0x06F0))
        .replace(/[\x00-\x1F\x7F]/g, '')
        .trim()
}

/**
 * Recover physical ASCII key character from KeyboardEvent.code when OS keyboard layout is non-Latin (e.g. Arabic)
 * or when synthetic key injection (XTest / SendInput) sends `Unidentified` for `e.key`.
 */
function codeToAscii(e) {
    const { code, shiftKey, key } = e
    if (code) {
        if (/^Digit[0-9]$/.test(code)) return code.slice(5)
        if (/^Numpad[0-9]$/.test(code)) return code.slice(6)
        if (/^Key[A-Z]$/.test(code)) {
            const ch = code.slice(3)
            return shiftKey ? ch : ch.toLowerCase()
        }
        if (code === 'Minus' || code === 'NumpadSubtract') return shiftKey && code === 'Minus' ? '_' : '-'
        if (code === 'Period' || code === 'NumpadDecimal') return '.'
        if (code === 'Slash' || code === 'NumpadDivide') return '/'
        if (code === 'Equal') return shiftKey ? '+' : '='
        if (code === 'Space') return ' '
    }
    return key && key.length === 1 ? key : ''
}

function isScannerSubmitKey(e) {
    if (e.key === 'Enter' || e.code === 'NumpadEnter') return true
    // Many HID/virtual barcode scanners send Ctrl+J (ASCII LF) as their suffix
    if (e.ctrlKey && !e.metaKey && !e.altKey && e.key && e.key.toLowerCase() === 'j') return true
    return false
}

function isEditableElement(el) {
    if (!el) return false
    const tag = el.tagName
    return (
        tag === 'INPUT' ||
        tag === 'TEXTAREA' ||
        tag === 'SELECT' ||
        Boolean(el.isContentEditable)
    )
}

let sharedAudioCtx = null

/**
 * Play a short subtle Web Audio beep when scanning succeeds or fails.
 */
export function playScanBeep(type = 'success') {
    try {
        const AudioCtx = window.AudioContext || window.webkitAudioContext
        if (!AudioCtx) return
        if (!sharedAudioCtx) {
            sharedAudioCtx = new AudioCtx()
        }
        if (sharedAudioCtx.state === 'suspended') {
            sharedAudioCtx.resume().catch(() => {})
        }

        const now = sharedAudioCtx.currentTime
        if (type === 'success') {
            const osc = sharedAudioCtx.createOscillator()
            const gain = sharedAudioCtx.createGain()
            osc.type = 'sine'
            osc.frequency.setValueAtTime(1250, now)
            gain.gain.setValueAtTime(0.08, now)
            gain.gain.exponentialRampToValueAtTime(0.001, now + 0.08)
            osc.connect(gain)
            gain.connect(sharedAudioCtx.destination)
            osc.start(now)
            osc.stop(now + 0.085)
        } else {
            [0, 0.11].forEach(offset => {
                const osc = sharedAudioCtx.createOscillator()
                const gain = sharedAudioCtx.createGain()
                osc.type = 'triangle'
                osc.frequency.setValueAtTime(340, now + offset)
                gain.gain.setValueAtTime(0.1, now + offset)
                gain.gain.exponentialRampToValueAtTime(0.001, now + offset + 0.09)
                osc.connect(gain)
                gain.connect(sharedAudioCtx.destination)
                osc.start(now + offset)
                osc.stop(now + offset + 0.095)
            })
        }
    } catch {
        // Ignore audio failures in headless/restricted environments
    }
}

/**
 * Listen for HID and software-wedge (e.g. Barcode Link / XTest / SendInput / Clipboard) barcode & QR scanner input:
 * 1. Focus in POS search input: handles Enter/Tab/Ctrl+J submit (always preferring full input value) + burst auto-submit.
 * 2. Focus outside editable inputs: captures keystrokes (keydown + keypress fallback) and global paste events.
 */
export function useBarcodeScanner({ enabled = true, searchInputRef, onScan }) {
    const onScanRef = useRef(onScan)
    onScanRef.current = onScan

    useEffect(() => {
        if (!enabled) return

        const SCAN_KEY_INTERVAL_MS = 180
        const SEARCH_BURST_INTERVAL_MS = 55
        const GLOBAL_RESET_GAP_MS = 350
        const NO_ENTER_MIN_LENGTH = 6
        const NO_ENTER_TIMEOUT_MS = 220

        const searchBurst = {
            lastTime: 0,
            fastCount: 0,
            isBurst: false,
            burstChars: [],
            fallbackChars: [],
            autoTimer: null,
        }

        const globalScan = {
            buffer: '',
            fallbackBuffer: '',
            fastCount: 0,
            lastTime: 0,
            lastKeyTimeStamp: 0,
            clearTimer: null,
            autoTimer: null,
        }

        const resetSearchBurst = () => {
            if (searchBurst.autoTimer) clearTimeout(searchBurst.autoTimer)
            searchBurst.lastTime = 0
            searchBurst.fastCount = 0
            searchBurst.isBurst = false
            searchBurst.burstChars = []
            searchBurst.fallbackChars = []
            searchBurst.autoTimer = null
        }

        const resetGlobalScan = () => {
            if (globalScan.clearTimer) clearTimeout(globalScan.clearTimer)
            if (globalScan.autoTimer) clearTimeout(globalScan.autoTimer)
            globalScan.buffer = ''
            globalScan.fallbackBuffer = ''
            globalScan.fastCount = 0
            globalScan.lastTime = 0
            globalScan.clearTimer = null
            globalScan.autoTimer = null
        }

        const dispatchScan = (rawCode, rawFallback, meta) => {
            const code = normalizeBarcode(rawCode)
            const fallbackCode = normalizeBarcode(rawFallback)
            if (!code && !fallbackCode) return
            onScanRef.current?.(code || fallbackCode, {
                fallbackCode: fallbackCode || code,
                ...meta,
            })
        }

        const appendGlobalChar = (char, asciiChar) => {
            if (!char && !asciiChar) return
            const now = performance.now()
            const delta = now - globalScan.lastTime

            if (globalScan.lastTime === 0 || delta > GLOBAL_RESET_GAP_MS) {
                globalScan.buffer = ''
                globalScan.fallbackBuffer = ''
                globalScan.fastCount = 0
            } else if (delta <= SCAN_KEY_INTERVAL_MS) {
                globalScan.fastCount += 1
            }

            globalScan.buffer += (char || asciiChar)
            globalScan.fallbackBuffer += (asciiChar || char)
            globalScan.lastTime = now
            globalScan.lastKeyTimeStamp = now

            if (globalScan.clearTimer) clearTimeout(globalScan.clearTimer)
            globalScan.clearTimer = setTimeout(resetGlobalScan, 500)

            if (globalScan.autoTimer) clearTimeout(globalScan.autoTimer)
            if (globalScan.buffer.length >= NO_ENTER_MIN_LENGTH && (globalScan.fastCount >= 2 || delta <= SCAN_KEY_INTERVAL_MS)) {
                globalScan.autoTimer = setTimeout(() => {
                    const scanned = globalScan.buffer
                    const fallback = globalScan.fallbackBuffer
                    if (normalizeBarcode(scanned).length >= NO_ENTER_MIN_LENGTH) {
                        resetGlobalScan()
                        dispatchScan(scanned, fallback, {
                            fromSearchInput: false,
                            isScannerBurst: true,
                            explicitSubmit: false,
                        })
                    }
                }, NO_ENTER_TIMEOUT_MS)
            }
        }

        const handleKeyDown = (e) => {
            if (!enabled) return

            const submitKey = isScannerSubmitKey(e)
            if (!submitKey && (e.ctrlKey || e.metaKey)) return
            if (e.altKey && !/^Numpad[0-9]$/.test(e.code || '')) return

            const searchEl = searchInputRef?.current
            const activeEl = document.activeElement
            const isSearchFocused = Boolean(searchEl && activeEl === searchEl)

            // ── Case 1: Focus is in POS Search Input ──────────────────────
            if (isSearchFocused) {
                resetGlobalScan()

                const currentVal = normalizeBarcode(searchEl.value)
                const burstCode = normalizeBarcode(searchBurst.burstChars.join(''))
                const effectiveVal = currentVal || burstCode
                const looksLikeBarcode = /^[A-Za-z0-9\-_.:/\[\]]{4,}$/.test(effectiveVal)
                const isTabSubmit = e.key === 'Tab' && (searchBurst.isBurst || looksLikeBarcode)

                if ((submitKey || isTabSubmit) && (searchBurst.isBurst || looksLikeBarcode)) {
                    if (!effectiveVal) {
                        resetSearchBurst()
                        return
                    }
                    e.preventDefault()
                    e.stopPropagation()

                    const isBurst = searchBurst.isBurst
                    // Prefer the full DOM value; only use burstCode as fallback if user had prior text before the burst
                    const fallback = isBurst
                        ? normalizeBarcode(searchBurst.fallbackChars.join(''))
                        : effectiveVal
                    const primaryCode = (isBurst && burstCode.length >= 4 && effectiveVal.endsWith(burstCode) && effectiveVal.length > burstCode.length)
                        ? burstCode
                        : effectiveVal
                    resetSearchBurst()

                    dispatchScan(primaryCode, fallback || effectiveVal, {
                        fromSearchInput: true,
                        isScannerBurst: isBurst,
                        explicitSubmit: true,
                    })
                    return
                }

                const ascii = codeToAscii(e)
                const ch = (e.key && e.key.length === 1) ? e.key : ascii
                if (ch) {
                    const now = performance.now()
                    const delta = now - searchBurst.lastTime

                    if (searchBurst.lastTime > 0 && delta <= SEARCH_BURST_INTERVAL_MS && ch !== ' ') {
                        searchBurst.fastCount += 1
                        searchBurst.burstChars.push(ch)
                        searchBurst.fallbackChars.push(ascii || ch)
                        if (searchBurst.fastCount >= 4) {
                            searchBurst.isBurst = true
                        }
                    } else {
                        searchBurst.fastCount = ch === ' ' ? 0 : 1
                        searchBurst.isBurst = false
                        searchBurst.burstChars = ch === ' ' ? [] : [ch]
                        searchBurst.fallbackChars = ch === ' ' ? [] : [ascii || ch]
                    }
                    searchBurst.lastTime = now

                    if (searchBurst.autoTimer) clearTimeout(searchBurst.autoTimer)
                    if (searchBurst.isBurst && searchBurst.burstChars.length >= NO_ENTER_MIN_LENGTH) {
                        const snapshotBurst = searchBurst.burstChars.join('')
                        const snapshotFallback = searchBurst.fallbackChars.join('')
                        searchBurst.autoTimer = setTimeout(() => {
                            const latestVal = normalizeBarcode(searchEl?.value)
                            // If the input was already cleared (e.g. by autoMatch or Enter) or has spaces (human search), skip
                            if (!latestVal || /\s/.test(latestVal)) {
                                resetSearchBurst()
                                return
                            }
                            const snapCode = normalizeBarcode(snapshotBurst)
                            const primaryCode = (snapCode.length >= NO_ENTER_MIN_LENGTH && latestVal.endsWith(snapCode) && latestVal.length > snapCode.length)
                                ? snapCode
                                : latestVal
                            if (primaryCode.length >= NO_ENTER_MIN_LENGTH) {
                                resetSearchBurst()
                                dispatchScan(primaryCode, snapshotFallback || primaryCode, {
                                    fromSearchInput: true,
                                    isScannerBurst: true,
                                    explicitSubmit: false,
                                })
                            }
                        }, NO_ENTER_TIMEOUT_MS)
                    }
                }
                return
            }

            // ── Case 2: Ignore typing inside other inputs (qty, price, customer search, etc.) ──
            if (isEditableElement(activeEl)) {
                resetGlobalScan()
                resetSearchBurst()
                return
            }

            // ── Case 3: Global Barcode Capture (focus on body/button/card) ──
            if (submitKey || e.key === 'Tab') {
                const now = performance.now()
                if (
                    globalScan.buffer.length >= 3 &&
                    now - globalScan.lastTime <= 450
                ) {
                    e.preventDefault()
                    e.stopPropagation()

                    const scanned = globalScan.buffer
                    const fallback = globalScan.fallbackBuffer
                    resetGlobalScan()

                    dispatchScan(scanned, fallback, {
                        fromSearchInput: false,
                        isScannerBurst: true,
                        explicitSubmit: true,
                    })
                } else {
                    resetGlobalScan()
                }
                return
            }

            const ascii = codeToAscii(e)
            const ch = (e.key && e.key.length === 1) ? e.key : ascii
            if (ch) {
                // Prevent Space from clicking a focused button mid-scan
                if (ch === ' ' && globalScan.buffer.length >= 2 && (performance.now() - globalScan.lastTime) <= SCAN_KEY_INTERVAL_MS) {
                    e.preventDefault()
                }
                appendGlobalChar(ch, ascii)
            }
        }

        // Fallback for X11/IME/virtual keyboard wedges that emit Unidentified on keydown and send charCode in keypress
        const handleKeyPress = (e) => {
            if (!enabled) return
            const activeEl = document.activeElement
            if (activeEl === searchInputRef?.current || isEditableElement(activeEl)) return
            if (e.ctrlKey || e.metaKey || e.altKey) return
            // Skip if keydown just recorded this character in the last 10ms
            if (performance.now() - globalScan.lastKeyTimeStamp < 10) return

            const ch = (e.key && e.key.length === 1)
                ? e.key
                : (e.charCode >= 32 ? String.fromCharCode(e.charCode) : '')
            if (ch) {
                appendGlobalChar(ch, ch)
            }
        }

        // Handle virtual barcode apps (like Barcode Link in paste/clipboard mode) when not focused inside another input
        const handlePaste = (e) => {
            if (!enabled) return
            const activeEl = document.activeElement
            if (activeEl === searchInputRef?.current || isEditableElement(activeEl)) return

            const text = normalizeBarcode(e.clipboardData?.getData('text'))
            if (text.length >= 3) {
                e.preventDefault()
                resetGlobalScan()
                dispatchScan(text, text, {
                    fromSearchInput: false,
                    isScannerBurst: true,
                    explicitSubmit: false,
                })
            }
        }

        window.addEventListener('keydown', handleKeyDown, true)
        window.addEventListener('keypress', handleKeyPress, true)
        window.addEventListener('paste', handlePaste, true)
        return () => {
            window.removeEventListener('keydown', handleKeyDown, true)
            window.removeEventListener('keypress', handleKeyPress, true)
            window.removeEventListener('paste', handlePaste, true)
            resetSearchBurst()
            resetGlobalScan()
        }
    }, [enabled, searchInputRef])
}
