import { useState, useEffect } from 'react'
import { AlertTriangle, X } from 'lucide-react'

let activeListener = null
let activeResolver = null

/**
 * Show the custom styled confirmation dialog anywhere in the app.
 * Returns a Promise<boolean> that resolves to true on confirm, false on cancel.
 */
export function showConfirm(options) {
    const opts = typeof options === 'string' ? { message: options } : (options || {})
    if (!activeListener) {
        return Promise.resolve(false)
    }
    if (activeResolver) {
        activeResolver(false)
        activeResolver = null
    }
    return new Promise((resolve) => {
        activeResolver = resolve
        activeListener({
            open: true,
            title: opts.title || 'تأكيد الإجراء',
            message: opts.message || 'هل أنت متأكد؟ لا يمكن التراجع عن هذا الإجراء.',
            confirmLabel: opts.confirmLabel || 'تأكيد',
            cancelLabel: opts.cancelLabel || 'إلغاء',
            danger: opts.danger !== undefined ? opts.danger : true,
        })
    })
}

export default function ConfirmDialog({
    open,
    title,
    message,
    confirmLabel = 'تأكيد',
    cancelLabel = 'إلغاء',
    onConfirm,
    onCancel,
    danger = true,
}) {
    useEffect(() => {
        if (!open) return
        const onKey = (e) => {
            if (e.key === 'Escape') {
                e.preventDefault()
                e.stopPropagation()
                onCancel?.()
            }
        }
        window.addEventListener('keydown', onKey, true)
        return () => window.removeEventListener('keydown', onKey, true)
    }, [open, onCancel])

    if (!open) return null

    return (
        <div
            className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/40 backdrop-blur-sm animate-fade-in"
            onClick={onCancel}
            dir="rtl"
        >
            <div
                className="bg-white rounded-2xl border border-[#EAE8E2] w-full max-w-sm p-6 shadow-2xl relative"
                onClick={(e) => e.stopPropagation()}
            >
                <button
                    type="button"
                    onClick={onCancel}
                    className="absolute left-4 top-4 p-1.5 rounded-lg hover:bg-[#FAF9F6] text-[#9A978F] hover:text-[#1A2D23] transition-colors cursor-pointer"
                >
                    <X className="w-4 h-4" />
                </button>

                <div className="flex flex-col items-center text-center gap-3 mb-6">
                    <div className={`w-12 h-12 rounded-full flex items-center justify-center ${danger ? 'bg-[#FDEEEC]' : 'bg-[#EBF5EF]'}`}>
                        <AlertTriangle className={`w-6 h-6 ${danger ? 'text-[#C0392B]' : 'text-[#2E5A44]'}`} />
                    </div>
                    <h3 className="text-base font-bold text-[#1A2D23]">{title || 'تأكيد الحذف'}</h3>
                    <p className="text-sm text-[#7C7870] whitespace-pre-line leading-relaxed">
                        {message || 'هل أنت متأكد؟ لا يمكن التراجع عن هذا الإجراء.'}
                    </p>
                </div>

                <div className="flex gap-3" dir="rtl">
                    <button
                        type="button"
                        onClick={onConfirm}
                        className={`flex-1 py-2.5 rounded-xl font-bold text-white transition-all hover:opacity-90 active:scale-95 cursor-pointer ${danger ? 'bg-[#C0392B]' : 'bg-[#2E5A44]'}`}
                    >
                        {confirmLabel}
                    </button>
                    <button
                        type="button"
                        onClick={onCancel}
                        className="flex-1 py-2.5 rounded-xl font-bold transition-all hover:bg-[#EAE8E2] border border-[#E2E0DA] text-[#5C5950] cursor-pointer"
                    >
                        {cancelLabel}
                    </button>
                </div>
            </div>
        </div>
    )
}

export function GlobalConfirmHost() {
    const [state, setState] = useState({ open: false })

    useEffect(() => {
        activeListener = setState
        return () => {
            if (activeListener === setState) activeListener = null
        }
    }, [])

    const handleClose = (result) => {
        const resolver = activeResolver
        activeResolver = null
        setState({ open: false })
        resolver?.(result)
    }

    return (
        <ConfirmDialog
            open={state.open}
            title={state.title}
            message={state.message}
            confirmLabel={state.confirmLabel}
            cancelLabel={state.cancelLabel}
            danger={state.danger}
            onConfirm={() => handleClose(true)}
            onCancel={() => handleClose(false)}
        />
    )
}
