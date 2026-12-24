<?php

use Illuminate\Support\Facades\Route;
use Inertia\Inertia;
use App\Http\Controllers\SettingsController;
use App\Http\Controllers\posController;
use App\Http\Controllers\AuthController;

/*
|--------------------------------------------------------------------------
| Web Routes (Inertia SPA Page Shells)
|--------------------------------------------------------------------------
| All data, state, authentication, and mutations are handled asynchronously
| by Laravel Sanctum REST API endpoints in routes/api.php.
*/

// Auth Pages
Route::get('/login', fn () => Inertia::render('auth/login'))->name('login');
Route::prefix('auth')->group(function () {
    Route::get('/login', fn () => Inertia::render('auth/login'))->name('auth.login');
    Route::get('/register', fn () => Inertia::render('auth/register'))->name('auth.register');
    Route::get('/reset-password', fn () => Inertia::render('auth/reset_password'))->name('reset-password');
    Route::post('/reset-password', [AuthController::class, 'resetPassword'])->name('reset-password.post');
    Route::get('/verify-reset-code', fn () => Inertia::render('auth/verify_reset_code'))->name('verify-reset-code');
    Route::post('/verify-reset-code', [AuthController::class, 'verifyResetCode'])->name('verify-reset-code.post');
});

// App Feature Pages
Route::get('/', fn () => Inertia::render('dashboard/Index'))->name('dashboard');
Route::get('/pos', [posController::class, 'pos'])->name('pos');
Route::get('/products', fn (\Illuminate\Http\Request $request) => Inertia::render('products/Index', [
    'filters' => [
        'stock_status' => $request->query('stock_status') ?? $request->query('stock_filter') ?? 'all',
    ],
]))->name('products');
Route::get('/product-adjustments', fn () => Inertia::render('products/Adjustments'))->name('product-adjustments');
Route::get('/hidden-products', fn () => Inertia::render('products/HiddenProducts'))->name('products.hidden');
Route::get('/orders', fn () => Inertia::render('orders/Index'))->name('orders');

Route::get('/customers', fn () => Inertia::render('customers/Index'))->name('customers');
Route::get('/customers-accounts', fn () => Inertia::render('customers/Accounts'))->name('customers.accounts');
Route::get('/customers/{customer}/account', fn ($customer) => Inertia::render('customers/AccountDetails', ['customer' => $customer]))->name('customers.account');
Route::get('/customers/{customer}/orders', fn ($customer) => Inertia::render('customers/CustomerOrders', ['customer' => $customer]))->name('customers.orders');

Route::get('/categories', fn () => Inertia::render('categories/Index'))->name('categories');
Route::get('/units', fn () => Inertia::render('units/Index'))->name('units');

Route::get('/suppliers', fn () => Inertia::render('suppliers/Index'))->name('suppliers');
Route::get('/suppliers-orders', fn () => Inertia::render('suppliers/AllSupplierOrders'))->name('suppliers.all_orders');
Route::get('/suppliers-accounts', fn () => Inertia::render('suppliers/SupplierAccounts'))->name('suppliers.accounts');
Route::get('/suppliers/receive', fn () => Inertia::render('suppliers/ReceiveOrder'))->name('suppliers.receive.empty');
Route::get('/suppliers/{supplier}/receive', fn ($supplier) => Inertia::render('suppliers/ReceiveOrder', ['supplier' => $supplier]))->name('suppliers.receive');
Route::get('/suppliers/{supplier}/account', fn ($supplier) => Inertia::render('suppliers/SupplierAccountDetails', ['supplier' => $supplier]))->name('suppliers.account');
Route::get('/suppliers/{supplier}/orders', fn ($supplier) => Inertia::render('suppliers/SupplierOrders', ['supplier' => $supplier]))->name('suppliers.orders');

Route::get('/settings', [SettingsController::class, 'index'])->name('settings');
Route::get('/shortcuts', fn () => Inertia::render('shortcuts/Index'))->name('shortcuts');
Route::post('/settings', [SettingsController::class, 'update'])->name('settings.update');
Route::get('/profile', fn () => Inertia::render('profile/Index'))->name('profile');
Route::get('/statistics', fn () => Inertia::render('statistics/Index'))->name('statistics');
Route::get('/offers', fn () => Inertia::render('offers/Index'))->name('offers');
Route::get('/notifications', fn () => Inertia::render('notifications/Index'))->name('notifications');
Route::get('/regions', fn () => Inertia::render('regions/Index'))->name('regions');

// Admin-Only Staff Management Pages
Route::get('/staff', fn () => Inertia::render('staff/Index'))->name('staff');
Route::get('/staff/{id}', fn ($id) => Inertia::render('staff/Profile', ['staffId' => (int) $id]))->name('staff.show');
Route::get('/employees', fn () => redirect('/staff'))->name('employees');
Route::get('/employees/{id}', fn ($id) => redirect("/staff/{$id}"))->name('employees.show');
Route::get('/workers', fn () => redirect('/staff'))->name('workers');
Route::get('/workers/{id}', fn ($id) => redirect("/staff/{$id}"))->name('workers.show');
Route::get('/sub-admins', fn () => redirect('/staff'))->name('sub-admins');

Route::get('/active-carts', fn () => Inertia::render('active-carts/Index'))->name('active-carts');

// Public Storage File Routes
Route::get('/app-storage/{id}/{filename}', function ($id, $filename) {
    $path = $id . '/' . $filename;
    $disk = \Illuminate\Support\Facades\Storage::disk('public');
    
    if (!$disk->exists($path)) {
        abort(404);
    }

    $file = $disk->get($path);
    $mime = $disk->mimeType($path);

    return response($file, 200)
        ->header('Content-Type', $mime)
        ->header('Cache-Control', 'public, max-age=86400');
})->name('app-storage.show');

Route::get('/settings-logo', function () {
    $logoPath = \App\Models\Setting::where('key', 'receipt_logo')->value('value');
    $disk = \Illuminate\Support\Facades\Storage::disk('public');

    if ($logoPath && $disk->exists($logoPath)) {
        $file = $disk->get($logoPath);
        $mime = $disk->mimeType($logoPath);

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
})->name('settings.logo');

