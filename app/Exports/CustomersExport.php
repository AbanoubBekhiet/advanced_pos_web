<?php

namespace App\Exports;

use App\Http\Controllers\CustomersController;
use Illuminate\Contracts\View\View;
use Maatwebsite\Excel\Concerns\FromView;
use Maatwebsite\Excel\Concerns\ShouldAutoSize;

class CustomersExport implements FromView, ShouldAutoSize
{
    protected array $regionIds;
    protected string $balanceType;

    public function __construct($regionIds = ['all'], string $balanceType = 'all')
    {
        $this->regionIds = (array) $regionIds;
        $this->balanceType = $balanceType;
    }

    public function view(): View
    {
        $meta = CustomersController::getReportMeta($this->balanceType);
        $customers = CustomersController::buildReportCustomers($this->regionIds, $meta['type']);

        $totalOnCustomers = round($customers->filter(fn ($c) => $c->balance > 0)->sum('balance'), 2);
        $totalForCustomers = round($customers->filter(fn ($c) => $c->balance < 0)->sum(fn ($c) => abs($c->balance)), 2);

        return view('print.customers-excel', [
            'customers'         => $customers,
            'balanceType'       => $meta['type'],
            'reportTitle'       => $meta['title'],
            'totalOnCustomers'  => $totalOnCustomers,
            'totalForCustomers' => $totalForCustomers,
        ]);
    }
}
