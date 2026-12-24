<?php

namespace App\Http\Middleware;

use Illuminate\Http\Request;
use Inertia\Middleware;

class HandleInertiaRequests extends Middleware
{
    /**
     * The root template that's loaded on the first page visit.
     *
     * @see https://inertiajs.com/server-side-setup#root-template
     *
     * @var string
     */
    protected $rootView = 'app';

    /**
     * Determines the current asset version.
     *
     * @see https://inertiajs.com/asset-versioning
     */
    public function version(Request $request): ?string
    {
        return parent::version($request);
    }

    /**
     * Define the props that are shared by default.
     *
     * @see https://inertiajs.com/shared-data
     *
     * @return array<string, mixed>
     */
    public function share(Request $request): array
    {
        return [
            ...parent::share($request),
            'flash' => [
                'success'         => fn () => $request->session()->get('success'),
                'error'           => fn () => $request->session()->get('error'),
                'completed_order' => fn () => $request->session()->get('completed_order'),
                'resumed_cart'    => fn () => $request->session()->get('resumed_cart'),
            ],
            'auth' => [
                'user' => fn () => $request->user() ? [
                    'id'    => $request->user()->id,
                    'name'  => $request->user()->name,
                    'email' => $request->user()->email,
                    'role'  => $request->user()->role,
                ] : null,
            ],
            'appSettings' => fn () => $this->getAppSettings(),
        ];
    }

    private function getAppSettings(): array
    {
        try {
            $keys = [
                'receipt_name',
                'receipt_logo',
                'receipt_size',
                'default_printer',
                'printer_a4',
                'printer_a5',
                'printer_80mm',
                'default_barcode_printer',
                'barcode_paper_size',
                'phone1',
                'phone2',
                'pos_default_payment_type',
                'pos_default_price_tier',
                'pos_show_profit',
                'pos_auto_print',
                'pos_default_customer_id',
            ];
            $settings = \App\Models\Setting::whereIn('key', $keys)->pluck('value', 'key');

            $receiptName = $settings->get('receipt_name') ?? 'أبو الدهب';
            $receiptLogoVal = $settings->get('receipt_logo');
            $receiptSize = in_array($settings->get('receipt_size'), ['A4', 'A5', '80mm'], true)
                ? $settings->get('receipt_size')
                : 'A4';
            $defaultPrinter = $settings->get('default_printer') ?? '';
            $printerA4 = $settings->get('printer_a4') ?? '';
            $printerA5 = $settings->get('printer_a5') ?? '';
            $printer80mm = $settings->get('printer_80mm') ?? '';
            $defaultBarcodePrinter = $settings->get('default_barcode_printer') ?? '';
            $barcodePaperSize = \App\Models\Setting::normalizeBarcodePaperSize($settings->get('barcode_paper_size', '80mm'));
            $phone1 = $settings->get('phone1') ?? '';
            $phone2 = $settings->get('phone2') ?? '';
            $posDefaultPaymentType = in_array($settings->get('pos_default_payment_type'), ['كاش', 'آجل'], true)
                ? $settings->get('pos_default_payment_type')
                : 'آجل';
            $posDefaultPriceTier = in_array($settings->get('pos_default_price_tier'), ['wholesale', 'retail', 'super_wholesale', 'app'], true)
                ? $settings->get('pos_default_price_tier')
                : 'wholesale';
            $posShowProfit = in_array((string) $settings->get('pos_show_profit'), ['1', 'true'], true);
            $posAutoPrint = in_array((string) $settings->get('pos_auto_print'), ['1', 'true'], true);
            $rawDefaultCustomerId = $settings->get('pos_default_customer_id');
            $posDefaultCustomerId = ($rawDefaultCustomerId !== null && $rawDefaultCustomerId !== '')
                ? (int) $rawDefaultCustomerId
                : null;

            $receiptLogoUrl = ($receiptLogoVal && \Illuminate\Support\Facades\Storage::disk('public')->exists($receiptLogoVal))
                ? route('settings.logo') . '?v=' . md5($receiptLogoVal)
                : (file_exists(public_path('logo.jpeg')) ? '/logo.jpeg?v=' . filemtime(public_path('logo.jpeg')) : null);

            return [
                'receipt_name'             => $receiptName,
                'receipt_logo_url'         => $receiptLogoUrl,
                'receipt_size'             => $receiptSize,
                'default_printer'          => $defaultPrinter,
                'printer_a4'               => $printerA4,
                'printer_a5'               => $printerA5,
                'printer_80mm'             => $printer80mm,
                'default_barcode_printer'  => $defaultBarcodePrinter,
                'barcode_paper_size'       => $barcodePaperSize,
                'phone1'                   => $phone1,
                'phone2'                   => $phone2,
                'pos_default_payment_type' => $posDefaultPaymentType,
                'pos_default_price_tier'   => $posDefaultPriceTier,
                'pos_show_profit'          => $posShowProfit,
                'pos_auto_print'           => $posAutoPrint,
                'pos_default_customer_id'  => $posDefaultCustomerId,
            ];
        } catch (\Exception $e) {
            return [
                'receipt_name'             => 'أبو الدهب',
                'receipt_logo_url'         => file_exists(public_path('logo.jpeg')) ? '/logo.jpeg' : null,
                'receipt_size'             => 'A4',
                'default_printer'          => '',
                'printer_a4'               => '',
                'printer_a5'               => '',
                'printer_80mm'             => '',
                'default_barcode_printer'  => '',
                'barcode_paper_size'       => '80mm',
                'phone1'                   => '',
                'phone2'                   => '',
                'pos_default_payment_type' => 'آجل',
                'pos_default_price_tier'   => 'wholesale',
                'pos_show_profit'          => false,
                'pos_auto_print'           => false,
                'pos_default_customer_id'  => null,
            ];
        }
    }
}
