<table>
    <thead>
    <tr>
        <th colspan="9" style="font-weight: bold; font-size: 14px; text-align: center; background-color: #EBF5EF;">
            {{ $reportTitle ?? 'تقرير العملاء' }} — {{ date('Y-m-d H:i') }}
        </th>
    </tr>
    <tr>
        <th style="font-weight: bold; background-color: #f3f4f6; text-align: center;">كود العميل</th>
        <th style="font-weight: bold; background-color: #f3f4f6; text-align: center;">اسم العميل</th>
        <th style="font-weight: bold; background-color: #f3f4f6; text-align: center;">اسم المحل</th>
        <th style="font-weight: bold; background-color: #f3f4f6; text-align: center;">رقم الهاتف</th>
        <th style="font-weight: bold; background-color: #f3f4f6; text-align: center;">العنوان</th>
        <th style="font-weight: bold; background-color: #f3f4f6; text-align: center;">المنطقة</th>
        <th style="font-weight: bold; background-color: #f3f4f6; text-align: center;">تاريخ الانضمام</th>
        <th style="font-weight: bold; background-color: #f3f4f6; text-align: center;">الرصيد (ج.م)</th>
        <th style="font-weight: bold; background-color: #f3f4f6; text-align: center;">الحالة</th>
    </tr>
    </thead>
    <tbody>
    @foreach($customers as $customer)
        <tr>
            <td style="text-align: center;">{{ $customer->id }}</td>
            <td style="text-align: right;">{{ $customer->name }}</td>
            <td style="text-align: right;">{{ $customer->profile ? $customer->profile->shop_name : '—' }}</td>
            <td style="text-align: center;">{{ $customer->profile ? $customer->profile->phone_number : '—' }}</td>
            <td style="text-align: right;">{{ $customer->profile ? $customer->profile->address : '—' }}</td>
            <td style="text-align: center;">{{ ($customer->profile && $customer->profile->region) ? $customer->profile->region->name : '—' }}</td>
            <td style="text-align: center;">{{ $customer->created_at ? $customer->created_at->format('Y-m-d') : '—' }}</td>
            <td style="text-align: center;">{{ number_format(abs($customer->balance), 2) }}</td>
            <td style="text-align: center;">
                @if($customer->balance > 0)
                    عليه فلوس
                @elseif($customer->balance < 0)
                    له فلوس
                @else
                    متزن
                @endif
            </td>
        </tr>
    @endforeach
    <tr>
        <td colspan="7" style="font-weight: bold; text-align: center; background-color: #f3f4f6;">الإجمالي ({{ $customers->count() }} عميل)</td>
        <td style="font-weight: bold; text-align: center; background-color: #f3f4f6;">
            @if(($balanceType ?? 'all') === 'owe')
                {{ number_format($totalOnCustomers ?? 0, 2) }}
            @elseif(($balanceType ?? 'all') === 'credit')
                {{ number_format($totalForCustomers ?? 0, 2) }}
            @else
                عليه: {{ number_format($totalOnCustomers ?? 0, 2) }} | له: {{ number_format($totalForCustomers ?? 0, 2) }}
            @endif
        </td>
        <td style="font-weight: bold; text-align: center; background-color: #f3f4f6;">
            @if(($balanceType ?? 'all') === 'owe')
                عليهم فلوس
            @elseif(($balanceType ?? 'all') === 'credit')
                ليهم فلوس
            @else
                الكل
            @endif
        </td>
    </tr>
    </tbody>
</table>
