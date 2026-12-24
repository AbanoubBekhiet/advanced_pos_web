<!DOCTYPE html>
<html lang="ar" dir="rtl">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>{{ $reportTitle ?? 'تقرير الموردين' }}</title>
    <style>
        body {
            font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif;
            background-color: #fff;
            color: #333;
            margin: 0;
            padding: 20px;
        }
        .header {
            text-align: center;
            margin-bottom: 20px;
            border-bottom: 2px solid #2E5A44;
            padding-bottom: 10px;
        }
        .header h1 {
            margin: 0;
            color: #2E5A44;
            font-size: 24px;
        }
        .header p {
            margin: 5px 0 0;
            color: #666;
            font-size: 14px;
        }
        .summary {
            display: flex;
            justify-content: center;
            gap: 16px;
            flex-wrap: wrap;
            margin-bottom: 20px;
        }
        .summary-box {
            border: 1px solid #EAE8E2;
            background: #FAF9F6;
            border-radius: 8px;
            padding: 10px 18px;
            text-align: center;
            min-width: 150px;
        }
        .summary-box span {
            display: block;
            font-size: 12px;
            color: #666;
            margin-bottom: 4px;
        }
        .summary-box strong {
            font-size: 16px;
        }
        table {
            width: 100%;
            border-collapse: collapse;
            font-size: 14px;
        }
        table, th, td {
            border: 1px solid #ddd;
        }
        th {
            background-color: #f8f9fa;
            color: #2E5A44;
            padding: 12px 8px;
            text-align: right;
            font-weight: bold;
        }
        td {
            padding: 10px 8px;
            vertical-align: middle;
        }
        .text-center { text-align: center; }

        @media print {
            body { padding: 0; }
            .no-print { display: none; }
            @page { margin: 1cm; }
        }
        .print-btn {
            display: block;
            width: fit-content;
            margin: 0 auto 20px;
            padding: 10px 20px;
            background-color: #2E5A44;
            color: white;
            border: none;
            border-radius: 5px;
            font-size: 16px;
            cursor: pointer;
            text-decoration: none;
        }
        .print-btn:hover { background-color: #234735; }
    </style>
</head>
<body>

    <button onclick="window.print()" class="print-btn no-print">🖨️ طباعة التقرير / تصدير كـ PDF</button>

    <div class="header">
        <h1>{{ $reportTitle ?? 'تقرير الموردين' }}</h1>
        <p>تاريخ الطباعة: {{ date('Y-m-d H:i') }}</p>
    </div>

    <div class="summary">
        <div class="summary-box">
            <span>عدد الموردين</span>
            <strong style="color: #1A2D23;">{{ $suppliers->count() }}</strong>
        </div>
        @if(($balanceType ?? 'all') !== 'credit')
        <div class="summary-box">
            <span>إجمالي المبالغ عليّ للموردين</span>
            <strong style="color: #C0392B;">{{ number_format($totalOwed ?? 0, 2) }} ج.م</strong>
        </div>
        @endif
        @if(($balanceType ?? 'all') !== 'owe')
        <div class="summary-box">
            <span>إجمالي المبالغ ليّ عند الموردين</span>
            <strong style="color: #2E5A44;">{{ number_format($totalCredit ?? 0, 2) }} ج.م</strong>
        </div>
        @endif
    </div>

    <table>
        <thead>
            <tr>
                <th class="text-center" style="width: 6%">الكود</th>
                <th style="width: 24%">اسم المورد</th>
                <th style="width: 18%">الشخص المسؤول</th>
                <th class="text-center" style="width: 14%">الهاتف</th>
                <th style="width: 18%">العنوان</th>
                <th class="text-center" style="width: 20%">الرصيد</th>
            </tr>
        </thead>
        <tbody>
            @foreach($suppliers as $supplier)
            <tr>
                <td class="text-center">{{ $supplier->id }}</td>
                <td>{{ $supplier->name }}</td>
                <td>{{ $supplier->contact_name ?: '—' }}</td>
                <td class="text-center">{{ $supplier->phone ?: '—' }}</td>
                <td>{{ $supplier->address ?: '—' }}</td>
                <td class="text-center" dir="ltr">
                    @if($supplier->balance > 0)
                        <span style="color: #C0392B;">{{ number_format($supplier->balance, 2) }} ج.م (مستحق عليّ)</span>
                    @elseif($supplier->balance < 0)
                        <span style="color: #2E5A44;">{{ number_format(abs($supplier->balance), 2) }} ج.م (رصيد ليّ)</span>
                    @else
                        <span>0.00 ج.م</span>
                    @endif
                </td>
            </tr>
            @endforeach
        </tbody>
    </table>

    @if($suppliers->isEmpty())
        <p style="text-align: center; margin-top: 30px; color: #666;">لا توجد بيانات للموردين مطابقة للاختيارات المحددة.</p>
    @endif

    <script>
        window.onload = function () {
            setTimeout(function () {
                window.print();
            }, 350);
        };
    </script>
</body>
</html>
