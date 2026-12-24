<?php

namespace App\Exports;

use App\Http\Controllers\SuppliersController;
use Illuminate\Contracts\View\View;
use Maatwebsite\Excel\Concerns\FromView;
use Maatwebsite\Excel\Concerns\ShouldAutoSize;

class SuppliersExport implements FromView, ShouldAutoSize
{
    protected string $balanceType;

    public function __construct(string $balanceType = 'all')
    {
        $this->balanceType = $balanceType;
    }

    public function view(): View
    {
        $meta = SuppliersController::getReportMeta($this->balanceType);
        $suppliers = SuppliersController::buildReportSuppliers($meta['type']);

        $totalOwed = round($suppliers->filter(fn ($s) => $s->balance > 0)->sum('balance'), 2);
        $totalCredit = round($suppliers->filter(fn ($s) => $s->balance < 0)->sum(fn ($s) => abs($s->balance)), 2);

        return view('print.suppliers-excel', [
            'suppliers'   => $suppliers,
            'balanceType' => $meta['type'],
            'reportTitle' => $meta['title'],
            'totalOwed'   => $totalOwed,
            'totalCredit' => $totalCredit,
        ]);
    }
}
