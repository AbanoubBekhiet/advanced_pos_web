import { useState, useEffect } from 'react'
import { X, FileSpreadsheet, FileText, Building2, ArrowDownCircle, ArrowUpCircle } from 'lucide-react'
import api from '../../../shared/services/api'

const BALANCE_OPTIONS = [
    {
        value: 'all',
        label: 'كل الموردين',
        hint: 'جميع الموردين المسجلين',
        icon: Building2,
        activeBg: '#EEF4F1',
        activeBorder: '#2E5A44',
        activeText: '#2E5A44',
    },
    {
        value: 'owe',
        label: 'عليّ ليهم فلوس',
        hint: 'الموردين أصحاب المستحقات',
        icon: ArrowDownCircle,
        activeBg: '#FDEEEC',
        activeBorder: '#C0392B',
        activeText: '#922B21',
    },
    {
        value: 'credit',
        label: 'ليّ عندهم فلوس',
        hint: 'الموردين أصحاب الرصيد الدائن',
        icon: ArrowUpCircle,
        activeBg: '#EBF5EF',
        activeBorder: '#2E5A44',
        activeText: '#1E6B43',
    },
]

const FILENAME_BY_TYPE = {
    all: 'suppliers-report.xlsx',
    owe: 'suppliers-owe-report.xlsx',
    credit: 'suppliers-credit-report.xlsx',
}

export default function SupplierExportModal({ isOpen, onClose, onAlert }) {
    const [balanceType, setBalanceType] = useState('all')
    const [exportingType, setExportingType] = useState(null)

    useEffect(() => {
        if (isOpen) {
            setBalanceType('all')
        }
    }, [isOpen])

    if (!isOpen) return null

    const handleExportExcel = async () => {
        setExportingType('excel')
        try {
            const res = await api.post('/suppliers/export', {
                balance_type: balanceType,
            }, { responseType: 'blob' })

            const url = window.URL.createObjectURL(new Blob([res.data]))
            const link = document.createElement('a')
            link.href = url
            link.setAttribute('download', FILENAME_BY_TYPE[balanceType] || 'suppliers-report.xlsx')
            document.body.appendChild(link)
            link.click()
            link.remove()
            window.URL.revokeObjectURL(url)
            onClose()
        } catch {
            onAlert?.({ type: 'error', message: 'حدث خطأ أثناء تصدير ملف Excel' })
        } finally {
            setExportingType(null)
        }
    }

    const handleExportPdf = async () => {
        setExportingType('pdf')
        try {
            const res = await api.post('/suppliers/print', {
                balance_type: balanceType,
            })

            const printWindow = window.open('', '_blank')
            if (!printWindow) {
                onAlert?.({ type: 'error', message: 'يرجى السماح بفتح النوافذ المنبثقة لحفظ التقرير كـ PDF' })
                return
            }
            printWindow.document.write(res.data)
            printWindow.document.close()
            onClose()
        } catch {
            onAlert?.({ type: 'error', message: 'حدث خطأ أثناء تجهيز تقرير PDF' })
        } finally {
            setExportingType(null)
        }
    }

    return (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#FAF9F6]/70 backdrop-blur-md overflow-y-auto animate-fade-in">
            <div className="bg-white rounded-3xl border border-[#EAE8E2] w-full max-w-lg p-6 sm:p-8 shadow-2xl relative" dir="rtl">
                <button
                    type="button"
                    onClick={onClose}
                    className="absolute left-6 top-6 p-2 rounded-xl hover:bg-[#FAF9F6] text-[#9A978F] hover:text-[#1A2D23] transition-colors cursor-pointer"
                >
                    <X className="w-5 h-5" />
                </button>

                <h3 className="text-lg font-bold text-[#1A2D23] mb-1 text-right">تصدير تقرير الموردين</h3>
                <p className="text-xs text-[#9A978F] mb-5 text-right">اختر فئة الموردين ثم صيغة التصدير (PDF أو Excel)</p>

                <div className="mb-6">
                    <p className="text-sm font-semibold text-[#5C5950] text-right mb-2.5">فئة الموردين:</p>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                        {BALANCE_OPTIONS.map((opt) => {
                            const Icon = opt.icon
                            const selected = balanceType === opt.value
                            return (
                                <button
                                    key={opt.value}
                                    type="button"
                                    onClick={() => setBalanceType(opt.value)}
                                    className="p-3 rounded-2xl border text-right transition-all flex flex-col gap-1 cursor-pointer"
                                    style={{
                                        backgroundColor: selected ? opt.activeBg : '#FAF9F6',
                                        borderColor: selected ? opt.activeBorder : '#EAE8E2',
                                        color: selected ? opt.activeText : '#1A2D23',
                                    }}
                                >
                                    <div className="flex items-center gap-2 font-bold text-sm">
                                        <Icon className="w-4 h-4 flex-shrink-0" />
                                        <span>{opt.label}</span>
                                    </div>
                                    <span className="text-[11px] opacity-80 leading-snug">{opt.hint}</span>
                                </button>
                            )
                        })}
                    </div>
                </div>

                <div className="flex flex-col sm:flex-row gap-3">
                    <button
                        type="button"
                        onClick={handleExportExcel}
                        disabled={exportingType !== null}
                        className="flex-1 py-3.5 px-4 rounded-xl font-bold text-sm text-[#2E5A44] bg-[#EBF5EF] hover:bg-[#D7EBE1] border border-[#ADCBBB] transition-all flex items-center justify-center gap-2 disabled:opacity-60 cursor-pointer"
                    >
                        <FileSpreadsheet className="w-4 h-4" />
                        {exportingType === 'excel' ? 'جاري التصدير...' : 'تصدير كـ Excel'}
                    </button>
                    <button
                        type="button"
                        onClick={handleExportPdf}
                        disabled={exportingType !== null}
                        className="flex-1 py-3.5 px-4 rounded-xl font-bold text-sm text-white bg-[#2E5A44] hover:bg-[#234735] transition-all shadow-lg shadow-[#2E5A44]/20 flex items-center justify-center gap-2 disabled:opacity-60 cursor-pointer"
                    >
                        <FileText className="w-4 h-4" />
                        {exportingType === 'pdf' ? 'جاري التجهيز...' : 'تصدير كـ PDF'}
                    </button>
                </div>
            </div>
        </div>
    )
}
