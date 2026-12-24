<table>
    <thead>
    <tr>
        <th colspan="7" style="font-weight: bold; font-size: 14px; text-align: center; background-color: #EBF5EF;">
            {{ $reportTitle ?? 'تقرير الموردين' }} — {{ date('Y-m-d H:i') }}
        </th>
    </tr>
    <tr>
        <th style="font-weight: bold; background-color: #f3f4f6; text-align: center;">كود المورد</th>
        <th style="font-weight: bold; background-color: #f3f4f6; text-align: center;">اسم المورد</th>
        <th style="font-weight: bold; background-color: #f3f4f6; text-align: center;">الشخص المسؤول</th>
        <th style="font-weight: bold; background-color: #f3f4f6; text-align: center;">رقم الهاتف</th>
        <th style="font-weight: bold; background-color: #f3f4f6; text-align: center;">العنوان</th>
        <th style="font-weight: bold; background-color: #f3f4f6; text-align: center;">الرصيد (ج.م)</th>
        <th style="font-weight: bold; background-color: #f3f4f6; text-align: center;">الحالة</th>
    </tr>
    </thead>
    <tbody>
    @foreach($suppliers as $supplier)
        <tr>
            <td style="text-align: center;">{{ $supplier->id }}</td>
            <td style="text-align: right;">{{ $supplier->name }}</td>
            <td style="text-align: right;">{{ $supplier->contact_name ?: '—' }}</td>
            <td style="text-align: center;">{{ $supplier->phone ?: '—' }}</td>
            <td style="text-align: right;">{{ $supplier->address ?: '—' }}</td>
            <td style="text-align: center;">{{ number_format(abs($supplier->balance), 2) }}</td>
            <td style="text-align: center;">
                @if($supplier->balance > 0)
                    مستحق عليّ
                @elseif($supplier->balance < 0)
                    رصيد ليّ
                @else
                    متزن
                @endif
            </td>
        </tr>
    @endforeach
    <tr>
        <td colspan="5" style="font-weight: bold; text-align: center; background-color: #f3f4f6;">الإجمالي ({{ $suppliers->count() }} مورد)</td>
        <td style="font-weight: bold; text-align: center; background-color: #f3f4f6;">
            @if(($balanceType ?? 'all') === 'owe')
                {{ number_format($totalOwed ?? 0, 2) }}
            @elseif(($balanceType ?? 'all') === 'credit')
                {{ number_format($totalCredit ?? 0, 2) }}
            @else
                عليّ: {{ number_format($totalOwed ?? 0, 2) }} | ليّ: {{ number_format($totalCredit ?? 0, 2) }}
            @endif
        </td>
        <td style="font-weight: bold; text-align: center; background-color: #f3f4f6;">
            @if(($balanceType ?? 'all') === 'owe')
                عليّ ليهم فلوس
            @elseif(($balanceType ?? 'all') === 'credit')
                ليّ عندهم فلوس
            @else
                الكل
            @endif
        </td>
    </tr>
    </tbody>
</table>
