<?php

namespace App\Http\Controllers;

use App\Models\Setting;
use App\Models\User;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Storage;
use Inertia\Inertia;

class SettingsController extends Controller
{
    private function buildSettingsPayload(string $logoRouteName): array
    {
        $receiptName    = Setting::get('receipt_name', 'أبو الدهب');
        $receiptLogoVal = Setting::get('receipt_logo');
        if ($receiptLogoVal && Storage::disk('public')->exists($receiptLogoVal)) {
            $receiptLogoUrl = route($logoRouteName) . '?v=' . md5($receiptLogoVal);
        } elseif (file_exists(public_path('logo.jpeg'))) {
            $receiptLogoUrl = '/logo.jpeg?v=' . filemtime(public_path('logo.jpeg'));
        } else {
            $receiptLogoUrl = null;
        }
        $receiptSize    = Setting::get('receipt_size', 'A4');
        if (!in_array($receiptSize, ['A4', 'A5', '80mm'], true)) {
            $receiptSize = 'A4';
        }
        $defaultPrinter        = Setting::get('default_printer', '') ?? '';
        $printerA4             = Setting::get('printer_a4', '') ?? '';
        $printerA5             = Setting::get('printer_a5', '') ?? '';
        $printer80mm           = Setting::get('printer_80mm', '') ?? '';
        $defaultBarcodePrinter = Setting::get('default_barcode_printer', '') ?? '';
        $barcodePaperSize      = Setting::normalizeBarcodePaperSize(Setting::get('barcode_paper_size', '80mm'));
        $phone1                = Setting::get('phone1', '');
        $phone2                = Setting::get('phone2', '');

        $paymentType = Setting::get('pos_default_payment_type', 'آجل');
        if (!in_array($paymentType, ['كاش', 'آجل'], true)) {
            $paymentType = 'آجل';
        }

        $defaultPriceTier = Setting::get('pos_default_price_tier', 'wholesale');
        if (!in_array($defaultPriceTier, ['wholesale', 'retail', 'super_wholesale', 'app'], true)) {
            $defaultPriceTier = 'wholesale';
        }

        $showProfit = in_array((string) Setting::get('pos_show_profit', '0'), ['1', 'true'], true);
        $autoPrint = in_array((string) Setting::get('pos_auto_print', '0'), ['1', 'true'], true);
        $rawCustomerId = Setting::get('pos_default_customer_id', '');
        $defaultCustomerId = ($rawCustomerId !== null && $rawCustomerId !== '') ? (int) $rawCustomerId : null;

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
            'pos_default_payment_type' => $paymentType,
            'pos_default_price_tier'   => $defaultPriceTier,
            'pos_show_profit'          => $showProfit,
            'pos_auto_print'           => $autoPrint,
            'pos_default_customer_id'  => $defaultCustomerId,
        ];
    }

    private function validateAndSaveSettings(Request $request): void
    {
        $request->validate([
            'receipt_name'             => 'required|string|max:255',
            'receipt_logo'             => 'nullable|file|max:5120',
            'receipt_size'             => 'nullable|in:A4,A5,80mm',
            'default_printer'          => 'nullable|string|max:255',
            'printer_a4'               => 'nullable|string|max:255',
            'printer_a5'               => 'nullable|string|max:255',
            'printer_80mm'             => 'nullable|string|max:255',
            'default_barcode_printer'  => 'nullable|string|max:255',
            'barcode_paper_size'       => 'nullable|string|in:80mm,50x30mm,40x30mm,A5,A4',
            'phone1'                   => 'nullable|string|max:30',
            'phone2'                   => 'nullable|string|max:30',
            'pos_default_payment_type' => 'nullable|in:كاش,آجل',
            'pos_default_price_tier'   => 'nullable|in:wholesale,retail,super_wholesale,app',
            'pos_show_profit'          => 'nullable|boolean',
            'pos_auto_print'           => 'nullable|boolean',
            'pos_default_customer_id'  => 'nullable|integer|exists:users,id',
        ]);

        Setting::set('receipt_name', $request->receipt_name);
        $savedSize = $request->receipt_size ?: 'A4';
        Setting::set('receipt_size', $savedSize);
        foreach (['printer_a4', 'printer_a5', 'printer_80mm'] as $printerKey) {
            if ($request->has($printerKey)) {
                Setting::set($printerKey, trim((string) ($request->input($printerKey) ?? '')));
            }
        }
        if ($request->has('default_barcode_printer')) {
            Setting::set('default_barcode_printer', trim((string) ($request->input('default_barcode_printer') ?? '')));
        }
        if ($request->has('barcode_paper_size')) {
            Setting::set('barcode_paper_size', Setting::normalizeBarcodePaperSize($request->input('barcode_paper_size')));
        }
        if ($request->has('default_printer')) {
            $printerName = trim((string) ($request->input('default_printer') ?? ''));
            Setting::set('default_printer', $printerName);
        } else {
            $activeKey = $savedSize === '80mm' ? 'printer_80mm' : ($savedSize === 'A5' ? 'printer_a5' : 'printer_a4');
            if ($request->has($activeKey)) {
                Setting::set('default_printer', trim((string) ($request->input($activeKey) ?? '')));
            }
        }
        Setting::set('phone1', $request->phone1 ?? '');
        Setting::set('phone2', $request->phone2 ?? '');

        if ($request->has('pos_default_payment_type')) {
            Setting::set('pos_default_payment_type', $request->input('pos_default_payment_type') ?: 'آجل');
        }
        if ($request->has('pos_default_price_tier')) {
            Setting::set('pos_default_price_tier', $request->input('pos_default_price_tier') ?: 'wholesale');
        }
        if ($request->has('pos_show_profit')) {
            Setting::set('pos_show_profit', $request->boolean('pos_show_profit') ? '1' : '0');
        }
        if ($request->has('pos_auto_print')) {
            Setting::set('pos_auto_print', $request->boolean('pos_auto_print') ? '1' : '0');
        }
        if ($request->has('pos_default_customer_id')) {
            $customerId = $request->input('pos_default_customer_id');
            Setting::set('pos_default_customer_id', $customerId ? (string) $customerId : '');
        }

        if ($request->hasFile('receipt_logo')) {
            // Delete old logo
            $oldLogo = Setting::get('receipt_logo');
            if ($oldLogo && Storage::disk('public')->exists($oldLogo)) {
                Storage::disk('public')->delete($oldLogo);
            }
            $path = $request->file('receipt_logo')->store('settings', 'public');
            Setting::set('receipt_logo', $path);
        } elseif ($request->input('remove_logo') == '1') {
            // Explicitly remove logo
            $oldLogo = Setting::get('receipt_logo');
            if ($oldLogo && Storage::disk('public')->exists($oldLogo)) {
                Storage::disk('public')->delete($oldLogo);
            }
            Setting::set('receipt_logo', '');
        }
    }

    public function index()
    {
        $customers = User::where('role', 'customer')
            ->select('id', 'name')
            ->orderBy('name')
            ->get();

        return Inertia::render('settings/Index', [
            'settings'  => $this->buildSettingsPayload('settings.logo'),
            'customers' => $customers,
        ]);
    }

    public function update(Request $request)
    {
        $this->validateAndSaveSettings($request);

        session()->flash('success', 'تم حفظ الإعدادات بنجاح!');
        return redirect()->route('settings');
    }

    public function apiIndex()
    {
        return response()->json([
            'settings' => $this->buildSettingsPayload('api.settings.logo'),
        ]);
    }

    public function apiCustomers()
    {
        $customers = User::where('role', 'customer')
            ->select('id', 'name')
            ->orderBy('name')
            ->get();

        return response()->json([
            'customers' => $customers,
        ]);
    }

    public function apiUpdate(Request $request)
    {
        $this->validateAndSaveSettings($request);

        return response()->json([
            'success'  => true,
            'message'  => 'تم حفظ الإعدادات بنجاح!',
            'settings' => $this->buildSettingsPayload('api.settings.logo'),
        ]);
    }

    public function getLogo()
    {
        $logoPath = Setting::get('receipt_logo');
        if ($logoPath && Storage::disk('public')->exists($logoPath)) {
            $file = Storage::disk('public')->get($logoPath);
            $mime = Storage::disk('public')->mimeType($logoPath);

            return response($file, 200)
                ->header('Content-Type', $mime)
                ->header('Cache-Control', 'public, max-age=86400');
        }

        if (file_exists(public_path('logo.jpeg'))) {
            $file = file_get_contents(public_path('logo.jpeg'));
            $mime = mime_content_type(public_path('logo.jpeg')) ?: 'image/jpeg';

            return response($file, 200)
                ->header('Content-Type', $mime)
                ->header('Cache-Control', 'public, max-age=86400');
        }

        abort(404);
    }
}
