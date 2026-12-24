<?php

use Illuminate\Support\Facades\Route;
use App\Http\Controllers\AuthController;
use App\Http\Controllers\CategoriesController;
use App\Http\Controllers\UnitsController;
use App\Http\Controllers\ProductsController;
use App\Http\Controllers\ProductAdjustmentsController;
use App\Http\Controllers\CustomersController;
use App\Http\Controllers\DashboardController;
use App\Http\Controllers\OrdersController;
use App\Http\Controllers\posController;
use App\Http\Controllers\SuppliersController;
use App\Http\Controllers\StatisticsController;
use App\Http\Controllers\SettingsController;
use App\Http\Controllers\QzController;
use App\Http\Controllers\OffersController;
use App\Http\Controllers\WishlistController;
use App\Http\Controllers\CustomerCartController;

use App\Http\Controllers\SubAdminController;
use App\Http\Controllers\StaffController;
use App\Http\Controllers\NotificationsController;

/*
|--------------------------------------------------------------------------
| API Routes (Laravel Sanctum)
|--------------------------------------------------------------------------
*/

use App\Http\Controllers\RegionsController;

// Public / Auth routes
Route::get('/regions', [RegionsController::class, 'apiIndex']);

Route::prefix('auth')->group(function () {
    Route::get('/check-registered', [AuthController::class, 'checkRegistered']);
    Route::post('/login', [AuthController::class, 'apiLogin']);
    Route::post('/register', [AuthController::class, 'apiRegister']);
    Route::post('/customer-register', [AuthController::class, 'customerRegister']);
    Route::post('/reset-password', [AuthController::class, 'apiResetPassword']);
    Route::post('/verify-reset-code', [AuthController::class, 'apiVerifyResetCode']);
});

// App settings & QZ Tray public certificate endpoints
Route::get('/settings-logo', [SettingsController::class, 'getLogo'])->name('api.settings.logo');
Route::get('/settings', [SettingsController::class, 'apiIndex']);
Route::get('/qz/certificate', [QzController::class, 'certificate']);

// Protected API Routes (Requires Sanctum Bearer Token)
Route::middleware('auth:sanctum')->group(function () {
    // Shared / Customer Endpoints
    Route::get('/products', [ProductsController::class, 'apiIndex']);
    Route::get('/categories', [CategoriesController::class, 'apiIndex']);
    Route::get('/units', [UnitsController::class, 'apiIndex']);
    Route::get('/orders', [OrdersController::class, 'apiIndex']);
    Route::post('/orders', [OrdersController::class, 'apiStore']);

    // Active Offers (available to all authenticated users)
    Route::get('/offers/active', [OffersController::class, 'apiActiveOffers']);

    // Customer Wishlist
    Route::get('/wishlist', [WishlistController::class, 'index']);
    Route::post('/wishlist/toggle', [WishlistController::class, 'toggle']);

    // Customer Cart
    Route::get('/cart', [CustomerCartController::class, 'index']);
    Route::post('/cart', [CustomerCartController::class, 'store']);
    Route::put('/cart/{product_id}', [CustomerCartController::class, 'update']);
    Route::delete('/cart/clear', [CustomerCartController::class, 'clear']);
    Route::delete('/cart/{product_id}', [CustomerCartController::class, 'destroy']);

    // Auth details & logout
    Route::prefix('auth')->group(function () {
        Route::get('/me', [AuthController::class, 'me']);
        Route::put('/profile', [AuthController::class, 'apiUpdateProfile']);
        Route::post('/logout', [AuthController::class, 'apiLogout']);
        Route::post('/fcm-token', [AuthController::class, 'updateFcmToken']);
    });

    // Notifications (authenticated users)
    Route::get('/notifications', [NotificationsController::class, 'apiIndex']);
    Route::get('/notifications/unread-count', [NotificationsController::class, 'apiUnreadCount']);
    Route::post('/notifications/{id}/read', [NotificationsController::class, 'apiMarkAsRead']);
    Route::post('/notifications/read-all', [NotificationsController::class, 'apiMarkAllAsRead']);

    // Staff Only Routes (Admin & Sub-Admin)
    Route::middleware('staff')->group(function () {
        Route::get('/auth/staff-profile', [AuthController::class, 'apiStaffProfile']);
        Route::put('/auth/staff-profile', [AuthController::class, 'apiUpdateStaffProfile']);

        // Dashboard Data
        Route::get('/dashboard', [DashboardController::class, 'apiIndex']);

        // POS Endpoints
        Route::get('/pos', [posController::class, 'apiPos']);
        Route::get('/pos/barcode', [posController::class, 'apiFindByBarcode']);
        Route::get('/pos/customer-last-prices', [posController::class, 'apiCustomerLastPrices']);
        Route::get('/pos/active-cart', [posController::class, 'apiGetActiveCart']);
        Route::post('/pos/sync-cart', [posController::class, 'apiSyncCart']);
        Route::post('/pos/clear-cart', [posController::class, 'apiClearCart']);
        Route::post('/pos/pending-carts', [posController::class, 'apiSaveCart']);
        Route::delete('/pos/pending-carts/{id}', [posController::class, 'apiDeletePendingCart']);
        Route::post('/pos/pending-carts/swap', [posController::class, 'apiSwapCarts']);
        Route::post('/pos/complete-order', [posController::class, 'apiCompleteOrder']);

        // Products Management
        Route::get('/products/hidden', [ProductsController::class, 'apiHidden']);
        Route::get('/products/generate-barcode', [ProductsController::class, 'generateBarcode']);
        Route::post('/products', [ProductsController::class, 'apiStore']);
        Route::post('/products/export', [ProductsController::class, 'exportExcel']);
        Route::post('/products/print', [ProductsController::class, 'printView']);
        Route::post('/products/import', [ProductsController::class, 'apiImport']);
        Route::get('/products/{product}/supply-history', [ProductsController::class, 'apiSupplyHistory']);
        Route::post('/products/{product}/hide', [ProductsController::class, 'apiHide']);
        Route::post('/products/{product}/restore', [ProductsController::class, 'apiRestore']);
        Route::match(['put', 'post'], '/products/{product}', [ProductsController::class, 'apiUpdate']);
        Route::delete('/products/{product}', [ProductsController::class, 'apiDestroy']);
        Route::get('/products/filter', [ProductsController::class, 'apiFilter']);

        // Product Stock & Profit Adjustments
        Route::get('/product-adjustments', [ProductAdjustmentsController::class, 'apiIndex']);
        Route::post('/product-adjustments', [ProductAdjustmentsController::class, 'apiStore']);
        Route::delete('/product-adjustments/{id}', [ProductAdjustmentsController::class, 'apiDestroy']);

        // Categories Management
        Route::post('/categories', [CategoriesController::class, 'apiStore']);
        Route::put('/categories/{category}', [CategoriesController::class, 'apiUpdate']);
        Route::delete('/categories/{category}', [CategoriesController::class, 'apiDestroy']);

        // Units Management
        Route::post('/units', [UnitsController::class, 'apiStore']);
        Route::match(['put', 'post'], '/units/{unit}', [UnitsController::class, 'apiUpdate']);
        Route::delete('/units/{unit}', [UnitsController::class, 'apiDestroy']);

        // Orders Management

        Route::get('/orders/{order}', [OrdersController::class, 'apiShow']);
        Route::put('/orders/{order}', [OrdersController::class, 'apiUpdate']);
        Route::delete('/orders/{order}', [OrdersController::class, 'apiDestroy']);
        Route::post('/orders/{order}/discount', [OrdersController::class, 'apiApplyDiscount']);
        Route::post('/orders/{order}/return', [OrdersController::class, 'apiReturnItems']);
        Route::post('/orders/{order}/edit-in-pos', [OrdersController::class, 'apiEditInPos']);
        Route::post('/orders/{order}/full-return', [OrdersController::class, 'apiFullReturn']);

        // Customers & Customer Accounts
        Route::get('/customers', [CustomersController::class, 'apiIndex']);
        Route::post('/customers', [CustomersController::class, 'apiStore']);
        Route::post('/customers/export', [CustomersController::class, 'exportExcel']);
        Route::post('/customers/print', [CustomersController::class, 'printView']);
        Route::post('/customers/import', [CustomersController::class, 'apiImport']);
        Route::get('/customers/{customer}/orders', [CustomersController::class, 'apiCustomerOrders']);
        Route::get('/customers/{customer}/stats-range', [CustomersController::class, 'apiCustomerStatsRange']);
        Route::put('/customers/{customer}', [CustomersController::class, 'apiUpdate']);
        Route::delete('/customers/{customer}', [CustomersController::class, 'apiDestroy']);
        Route::post('/resolve-maps-url', [CustomersController::class, 'apiResolveMapsUrl']);

        Route::get('/customers-accounts', [CustomersController::class, 'apiAccountsIndex']);
        Route::get('/customers/{customer}/account', [CustomersController::class, 'apiAccountDetails']);
        Route::post('/customers/{customer}/transaction', [CustomersController::class, 'apiAddTransaction']);

        // App Users (Admin View)
        Route::get('/app-users', [CustomersController::class, 'apiAppUsersIndex']);
        Route::get('/active-carts', [CustomersController::class, 'apiActiveCarts']);
        Route::get('/app-users/{user}/orders', [CustomersController::class, 'apiCustomerOrders']);
        Route::get('/app-users/{user}/cart', [CustomersController::class, 'apiAppUserCart']);
        Route::put('/app-users/{user}/cart/{product}', [CustomersController::class, 'apiAppUserCartUpdate']);
        Route::delete('/app-users/{user}/cart', [CustomersController::class, 'apiAppUserCartClear']);
        Route::delete('/app-users/{user}/cart/{product}', [CustomersController::class, 'apiAppUserCartDelete']);
        Route::post('/app-users/{user}/cart/checkout', [CustomersController::class, 'apiAppUserCartCheckout']);
        Route::get('/app-users/{user}/wishlist', [CustomersController::class, 'apiAppUserWishlist']);

        // Suppliers & Supplier Accounts
        Route::get('/suppliers', [SuppliersController::class, 'apiIndex']);
        Route::post('/suppliers', [SuppliersController::class, 'apiStore']);
        Route::put('/suppliers/{supplier}', [SuppliersController::class, 'apiUpdate']);
        Route::delete('/suppliers/{supplier}', [SuppliersController::class, 'apiDestroy']);
        Route::get('/suppliers/{supplier}/orders', [SuppliersController::class, 'apiSupplierOrdersPage']);
        Route::get('/suppliers/{supplier}/stats-range', [SuppliersController::class, 'apiSupplierStatsRange']);
        Route::get('/suppliers/{supplier}/received-orders', [SuppliersController::class, 'apiReceivedOrders']);
        Route::post('/suppliers/{supplier}/received-orders', [SuppliersController::class, 'apiStoreReceivedOrder']);

        Route::get('/suppliers-orders', [SuppliersController::class, 'apiAllOrdersIndex']);
        Route::get('/suppliers-orders/{order}', [SuppliersController::class, 'apiAllOrderShow']);
        Route::put('/suppliers-orders/{order}', [SuppliersController::class, 'apiUpdateReceivedOrder']);
        Route::delete('/suppliers-orders/{order}', [SuppliersController::class, 'apiDestroyReceivedOrder']);

        Route::get('/suppliers-accounts', [SuppliersController::class, 'apiAccountsIndex']);
        Route::post('/suppliers/export', [SuppliersController::class, 'exportExcel']);
        Route::post('/suppliers/print', [SuppliersController::class, 'printView']);
        Route::get('/suppliers/{supplier}/account', [SuppliersController::class, 'apiAccountDetails']);
        Route::post('/suppliers/{supplier}/transaction', [SuppliersController::class, 'apiAddTransaction']);

        // Settings & QZ Tray Signing
        Route::get('/settings/customers', [SettingsController::class, 'apiCustomers']);
        Route::post('/settings', [SettingsController::class, 'apiUpdate']);
        Route::post('/qz/sign', [QzController::class, 'sign']);

        // Statistics
        Route::get('/statistics', [StatisticsController::class, 'apiIndex']);
        Route::post('/statistics/verify-admin', [StatisticsController::class, 'apiVerifyAdmin']);
        Route::get('/statistics/range', [StatisticsController::class, 'apiRange']);

        // Sub-Admin Management (legacy)
        Route::apiResource('sub-admins', SubAdminController::class);

        // Admin-Only Employees & Workers Payroll Management
        Route::middleware('admin')->prefix('staff')->group(function () {
            Route::get('/', [StaffController::class, 'index']);
            Route::post('/', [StaffController::class, 'store']);
            Route::get('/{id}', [StaffController::class, 'show']);
            Route::put('/{id}', [StaffController::class, 'update']);
            Route::delete('/{id}', [StaffController::class, 'destroy']);
            Route::post('/{id}/day-toggle', [StaffController::class, 'dayToggle']);
            Route::post('/{id}/period-toggle', [StaffController::class, 'periodToggle']);
            Route::post('/{id}/entries', [StaffController::class, 'addEntry']);
            Route::delete('/{id}/entries/{entryId}', [StaffController::class, 'deleteEntry']);
        });

        // Offers Management
        Route::get('/offers', [OffersController::class, 'apiIndex']);
        Route::post('/offers', [OffersController::class, 'apiStore']);
        Route::put('/offers/{offer}', [OffersController::class, 'apiUpdate']);
        Route::delete('/offers/{offer}', [OffersController::class, 'apiDestroy']);

        // Regions Management
        Route::post('/regions', [RegionsController::class, 'apiStore']);
        Route::put('/regions/{region}', [RegionsController::class, 'apiUpdate']);
        Route::delete('/regions/{region}', [RegionsController::class, 'apiDestroy']);

        // Notifications Management (Admin)
        Route::post('/notifications', [NotificationsController::class, 'apiStore']);
        Route::get('/notifications/sent', [NotificationsController::class, 'apiSentIndex']);
        Route::get('/notifications/search-users', [NotificationsController::class, 'apiSearchUsers']);
        Route::delete('/notifications/{id}', [NotificationsController::class, 'apiDestroy']);
    });
});
