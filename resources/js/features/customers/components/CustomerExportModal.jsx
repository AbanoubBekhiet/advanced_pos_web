import { useState, useEffect } from 'react'
import { useQuery } from '@tanstack/react-query'
import { X, FileSpreadsheet, FileText, Users, ArrowDownCircle, ArrowUpCircle } from 'lucide-react'
import api from '../../../shared/services/api'

const BALANCE_OPTIONS = [
    {
        value: 'all',
        label: 'كل العملاء',
        hint: 'جميع العملاء المسجلين',
        icon: Users,
        activeBg: '#EEF4F1',
        activeBorder: '#2E5A44',
        activeText: '#2E5A44',
    },
    {
        value: 'owe',
        label: 'عليهم فلوس',
        hint: 'العملاء أصحاب المديونيات',
        icon: ArrowDownCircle,
        activeBg: '#FDEEEC',
        activeBorder: '#C0392B',
        activeText: '#922B21',
    },
    {
        value: 'credit',
        label: 'ليهم فلوس',
        hint: 'العملاء أصحاب الرصيد الدائن',
        icon: ArrowUpCircle,
        activeBg: '#EBF5EF',
        activeBorder: '#2E5A44',
        activeText: '#1E6B43',
    },
]

const FILENAME_BY_TYPE = {
    all: 'customers-report.xlsx',
    owe: 'customers-owe-report.xlsx',
    credit: 'customers-credit-report.xlsx',
}

export default function CustomerExportModal({ isOpen, onClose, regions: passedRegions, onAlert }) {
    const [balanceType, setBalanceType] = useState('all')
    const [selectedRegions, setSelectedRegions] = useState(['all'])
    const [exportingType, setExportingType] = useState(null)

    useEffect(() => {
        if (isOpen) {
            setBalanceType('all')
            setSelectedRegions(['all'])
        }
    }, [isOpen])

    const { data: fetchedRegions = [] } = useQuery({
        queryKey: ['regions'],
        queryFn: async () => {
            const res = await api.get('/regions')
            const list = res.data?.data || res.data || []
            return Array.isArray(list) ? list : []
        },
        enabled: isOpen && !Array.isArray(passedRegions),
    })

    const regions = Array.isArray(passedRegions) ? passedRegions : fetchedRegions

    if (!isOpen) return null

    const toggleRegion = (id) => {
        setSelectedRegions(prev => {
            if (id === 'all') return ['all']
            const withoutAll = prev.filter(r => r !== 'all')
            if (withoutAll.includes(id)) {
                const next = withoutAll.filter(r => r !== id)
                return next.length === 0 ? ['all'] : next
            }
            return [...withoutAll, id]
        })
    }

    const handleExportExcel = async () => {
        setExportingType('excel')
        try {
            const res = await api.post('/customers/export', {
                region_ids: selectedRegions,
                balance_type: balanceType,
            }, { responseType: 'blob' })

            const url = window.URL.createObjectURL(new Blob([res.data]))
            const link = document.createElement('a')
            link.href = url
            link.setAttribute('download', FILENAME_BY_TYPE[balanceType] || 'customers-report.xlsx')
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
            const res = await api.post('/customers/print', {
                region_ids: selectedRegions,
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
                    onClick={onClose}
                    className="absolute left-6 top-6 p-2 rounded-xl hover:bg-[#FAF9F6] text-[#9A978F] hover:text-[#1A2D23] transition-colors"
                >
                    <X className="w-5 h-5" />
                </button>

                <h3 className="text-lg font-bold text-[#1A2D23] mb-1 text-right">تصدير تقرير العملاء</h3>
                <p className="text-xs text-[#9A978F] mb-5 text-right">اختر فئة العملاء والمناطق ثم صيغة التصدير (PDF أو Excel)</p>

                {/* Balance Filter Options */}
                <div className="mb-5">
                    <p className="text-sm font-semibold text-[#5C5950] text-right mb-2.5">فئة العملاء:</p>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                        {BALANCE_OPTIONS.map((opt) => {
                            const Icon = opt.icon
                            const selected = balanceType === opt.value
                            return (
                                <button
                                    key={opt.value}
                                    type="button"
                                    onClick={() => setBalanceType(opt.value)}
                                    className="p-3 rounded-2xl border text-right transition-all flex flex-col gap-1"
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

                {/* Region Filter */}
                <div className="mb-6">
                    <p className="text-sm font-semibold text-[#5C5950] text-right mb-2.5">المناطق:</p>
                    <div className="space-y-1.5 max-h-48 overflow-y-auto pr-1 border border-[#EAE8E2] rounded-2xl p-2 bg-[#FAF9F6]/60">
                        <label className="flex items-center gap-3 cursor-pointer p-2 rounded-xl hover:bg-white transition-colors">
                            <input
                                type="checkbox"
                                className="w-4 h-4 rounded accent-[#2E5A44] border-[#EAE8E2]"
                                checked={selectedRegions.includes('all')}
                                onChange={() => toggleRegion('all')}
                            />
                            <span className="text-sm font-semibold text-[#1A2D23]">كل المناطق</span>
                        </label>

                        {regions.map(r => (
                            <label key={r.id} className="flex items-center gap-3 cursor-pointer p-2 rounded-xl hover:bg-white transition-colors">
                                <input
                                    type="checkbox"
                                    className="w-4 h-4 rounded accent-[#2E5A44] border-[#EAE8E2]"
                                    checked={selectedRegions.includes(r.id)}
                                    onChange={() => toggleRegion(r.id)}
                                />
                                <span className="text-sm font-semibold text-[#1A2D23]">{r.name}</span>
                            </label>
                        ))}
                    </div>
                </div>

                {/* Action Buttons */}
                <div className="flex flex-col sm:flex-row gap-3">
                    <button
                        type="button"
                        onClick={handleExportExcel}
                        disabled={exportingType !== null}
                        className="flex-1 py-3.5 px-4 rounded-xl font-bold text-sm text-[#2E5A44] bg-[#EBF5EF] hover:bg-[#D7EBE1] border border-[#ADCBBB] transition-all flex items-center justify-center gap-2 disabled:opacity-60"
                    >
                        <FileSpreadsheet className="w-4 h-4" />
                        {exportingType === 'excel' ? 'جاري التصدير...' : 'تصدير كـ Excel'}
                    </button>
                    <button
                        type="button"
                        onClick={handleExportPdf}
                        disabled={exportingType !== null}
                        className="flex-1 py-3.5 px-4 rounded-xl font-bold text-sm text-white bg-[#2E5A44] hover:bg-[#234735] transition-all shadow-lg shadow-[#2E5A44]/20 flex items-center justify-center gap-2 disabled:opacity-60"
                    >
                        <FileText className="w-4 h-4" />
                        {exportingType === 'pdf' ? 'جاري التجهيز...' : 'تصدير كـ PDF'}
                    </button>
                </div>
            </div>
        </div>
    )
}
