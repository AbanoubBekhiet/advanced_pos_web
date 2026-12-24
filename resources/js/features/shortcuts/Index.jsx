import AppLayout from '../../shared/layouts/AppLayout'
import { Keyboard, Search, ShoppingCart, Printer, Zap, Info, ArrowRight } from 'lucide-react'

const Kbd = ({ children }) => (
    <kbd
        dir="ltr"
        className="inline-flex items-center justify-center min-w-[2rem] px-2 py-1 rounded-lg text-xs font-bold font-mono bg-[#F4F3EF] border border-[#D6D4CE] border-b-2 text-[#1A2D23] shadow-2xs whitespace-nowrap"
    >
        {children}
    </kbd>
)

const sections = [
    {
        title: 'اختصارات عامة في شاشة المبيعات',
        subtitle: 'تعمل من أي مكان داخل شاشة المبيعات بدون لمس الماوس',
        icon: Zap,
        items: [
            { keys: ['F2'], description: 'الانتقال مباشرة إلى خانة البحث وتحديد النص للبحث أو مسح باركود جديد' },
            { keys: ['F4'], description: 'فتح خانة السعر لأول منتج داخل السلة مباشرة' },
            { keys: ['Ctrl', 'Z'], description: 'إتمام وتسجيل الطلب الحالي (كاش أو آجل حسب الاختيار)' },
            { keys: ['Ctrl', 'X'], description: 'حفظ السلة الحالية كسلة معلقة (متاح خارج وضع تعديل الطلب)' },
            { keys: ['Esc'], description: 'إغلاق نافذة الفاتورة أو الرجوع من الخانة الحالية إلى البحث' },
        ],
    },
    {
        title: 'التنقل وإضافة المنتجات من القائمة',
        subtitle: 'تعمل أثناء وقوف المؤشر في خانة البحث أو على أحد المنتجات',
        icon: Search,
        items: [
            { keys: ['↓', '↑'], description: 'التنقل بين المنتجات الجاهزة للإضافة (وتحميل المزيد تلقائياً عند الوصول لنهاية القائمة)' },
            { keys: ['Enter'], description: 'إضافة المنتج المحدد حالياً إلى السلة' },
            { keys: ['←'], description: 'الانتقال مباشرة إلى خانة السعر لآخر منتج داخل السلة (أو من خانة البحث الفارغة)' },
            { keys: ['Esc'], description: 'العودة من قائمة المنتجات إلى خانة البحث' },
        ],
    },
    {
        title: 'التنقل والتعديل داخل السلة',
        subtitle: 'التنقل بين المنتجات وخانتي السعر والكمية بسهولة',
        icon: ShoppingCart,
        items: [
            { keys: ['↑', '↓'], description: 'التنقل للمنتج الأعلى أو الأسفل في نفس الخانة (السعر أو الكمية) دون تغيير الرقم' },
            { keys: ['←'], description: 'من خانة السعر: حفظ السعر والانتقال إلى خانة الكمية لنفس المنتج' },
            { keys: ['→'], description: 'من خانة الكمية: حفظ الكمية والرجوع إلى خانة السعر لنفس المنتج' },
            { keys: ['→'], description: 'من خانة السعر: حفظ السعر والرجوع إلى قائمة المنتجات' },
            { keys: ['Enter'], description: 'حفظ السعر أو الكمية والعودة مباشرة إلى خانة البحث لإضافة صنف جديد' },
            { keys: ['Esc'], description: 'إلغاء تعديل السعر (أو حفظ الكمية) والرجوع إلى قائمة المنتجات' },
        ],
    },
    {
        title: 'اختصارات نافذة معاينة الفاتورة',
        subtitle: 'بعد إتمام الطلب وظهور نافذة الفاتورة',
        icon: Printer,
        items: [
            { keys: ['Ctrl', 'Z'], description: 'طباعة الفاتورة فوراً' },
            { keys: ['Esc'], description: 'إغلاق نافذة الفاتورة والعودة لبدء طلب جديد' },
        ],
    },
]

const workflowSteps = [
    { step: '1', text: 'اضغط F2 وابدأ كتابة اسم المنتج (أو امسح الباركود بالماسح).' },
    { step: '2', text: 'استخدم ↓ و ↑ للوصول إلى المنتج ثم اضغط Enter لإضافته للسلة.' },
    { step: '3', text: 'اضغط ← للانتقال مباشرة إلى خانة السعر واكتب السعر المطلوب.' },
    { step: '4', text: 'اضغط ← للانتقال إلى الكمية واكتب العدد، ثم Enter للرجوع للبحث.' },
    { step: '5', text: 'عند الانتهاء اضغط Ctrl + Z لإتمام الطلب أو Ctrl + X لحفظه كسلة معلقة.' },
]

export default function ShortcutsGuide() {
    return (
        <AppLayout title="اختصارات شاشة المبيعات" subtitle="دليل سريع وسهل لاستخدام لوحة المفاتيح في شاشة المبيعات">
            <div className="max-w-4xl mx-auto space-y-6 pb-8" dir="rtl">

                {/* Header card */}
                <div className="bg-white rounded-2xl border border-[#EAE8E2] p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div className="flex items-start gap-3">
                        <div className="w-11 h-11 rounded-2xl bg-[#EEF4F1] border border-[#ADCBBB]/60 flex items-center justify-center flex-shrink-0">
                            <Keyboard className="w-5 h-5 text-[#2E5A44]" />
                        </div>
                        <div>
                            <h2 className="text-base font-bold text-[#1A2D23]">تعليمات اختصارات الكيبورد في شاشة المبيعات</h2>
                            <p className="text-xs text-[#7C7870] mt-1 leading-relaxed">
                                تساعدك هذه الاختصارات على إضافة المنتجات وتعديل الأسعار والكميات وإتمام الطلبات بسرعة كبيرة باستخدام لوحة المفاتيح فقط.
                            </p>
                        </div>
                    </div>

                    <a
                        href="/pos"
                        className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#2E5A44] hover:bg-[#234533] text-white text-xs font-bold transition-colors flex-shrink-0"
                    >
                        <span>فتح شاشة المبيعات</span>
                        <ArrowRight className="w-4 h-4 rotate-180" />
                    </a>
                </div>

                {/* Sections */}
                <div className="grid grid-cols-1 gap-4">
                    {sections.map((section) => {
                        const Icon = section.icon
                        return (
                            <div key={section.title} className="bg-white rounded-2xl border border-[#EAE8E2] overflow-hidden">
                                <div className="px-5 py-3.5 bg-[#FAF9F6] border-b border-[#EAE8E2] flex items-center gap-2.5">
                                    <div className="w-8 h-8 rounded-xl bg-[#D5E6DC] flex items-center justify-center flex-shrink-0">
                                        <Icon className="w-4 h-4 text-[#2E5A44]" />
                                    </div>
                                    <div>
                                        <h3 className="text-sm font-bold text-[#1A2D23]">{section.title}</h3>
                                        <p className="text-[11px] text-[#7C7870]">{section.subtitle}</p>
                                    </div>
                                </div>

                                <div className="divide-y divide-[#F0EEE8]">
                                    {section.items.map((item, idx) => (
                                        <div
                                            key={idx}
                                            className="px-5 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 hover:bg-[#FAF9F6]/60 transition-colors"
                                        >
                                            <p className="text-sm text-[#1A2D23] font-medium leading-relaxed">
                                                {item.description}
                                            </p>
                                            <div className="flex items-center gap-1.5 flex-shrink-0" dir="ltr">
                                                {item.keys.map((k, kIdx) => (
                                                    <span key={kIdx} className="inline-flex items-center gap-1.5">
                                                        {kIdx > 0 && (
                                                            <span className="text-xs font-bold text-[#9A978F]">
                                                                {item.keys.length === 2 && k === '↑' ? 'أو' : '+'}
                                                            </span>
                                                        )}
                                                        <Kbd>{k}</Kbd>
                                                    </span>
                                                ))}
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            </div>
                        )
                    })}
                </div>

                {/* Practical workflow */}
                <div className="bg-white rounded-2xl border border-[#EAE8E2] p-5">
                    <h3 className="text-sm font-bold text-[#1A2D23] mb-3">مثال عملي: كيف تُتم فاتورة كاملة بالكيبورد فقط؟</h3>
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5">
                        {workflowSteps.map((s) => (
                            <div key={s.step} className="p-3 rounded-xl bg-[#FAF9F6] border border-[#EAE8E2] flex flex-col gap-1.5">
                                <span className="w-6 h-6 rounded-full bg-[#2E5A44] text-white text-xs font-bold flex items-center justify-center">
                                    {s.step}
                                </span>
                                <p className="text-xs font-medium text-[#1A2D23] leading-relaxed">{s.text}</p>
                            </div>
                        ))}
                    </div>
                </div>

                {/* Important notes */}
                <div className="rounded-2xl border border-[#ADCBBB] bg-[#EEF4F1] p-4 flex items-start gap-3">
                    <Info className="w-5 h-5 text-[#2E5A44] flex-shrink-0 mt-0.5" />
                    <div className="space-y-1.5 text-xs text-[#1A2D23] leading-relaxed">
                        <p className="font-bold text-[#2E5A44]">ملاحظات مهمة:</p>
                        <ul className="list-disc pr-4 space-y-1 font-medium">
                            <li>الأسهم لفوق وتحت داخل السلة مخصصة للتنقل بين المنتجات فقط، ولا تزيد أو تنقص السعر أو الكمية — اكتب القيمة المطلوبة مباشرة بالأرقام.</li>
                            <li>عند استخدام قارئ الباركود، يُضاف المنتج إلى السلة تلقائياً بمجرد مسحه دون الحاجة للضغط على أي زر إضافي.</li>
                            <li>اختصار <Kbd>Ctrl</Kbd> + <Kbd>Z</Kbd> يعمل مع الحروف العربية والإنجليزية طالما المفتاح في مكانه المعتاد على لوحة المفاتيح.</li>
                        </ul>
                    </div>
                </div>
            </div>
        </AppLayout>
    )
}
