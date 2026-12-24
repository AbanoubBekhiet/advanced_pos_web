<?php

namespace App\Http\Controllers;

use Illuminate\Http\Request;
use App\Models\Cart;
use App\Models\PendingCart;
use App\Models\PendingCartItem;
use App\Models\Product;
use App\Models\User;
use App\Models\Category;
use App\Models\Order;
use App\Models\CustomerTransaction;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;
use Inertia\Inertia;

class posController extends Controller
{
    private function formatPosProduct(Product $product, ?float $overridePrice = null, ?float $quantity = null): array
    {
        $media = $product->getFirstMedia('products');
        $imageUrl = $media ? route('app-storage.show', ['id' => $media->id, 'filename' => $media->file_name]) : null;
        $pricing = $product->toPricingArray();

        $data = [
            'id'                      => $product->id,
            'name'                    => $product->name,
            'barcode'                 => $product->barcode,
            'price'                   => $overridePrice !== null ? $overridePrice : $pricing['wholesale_price'],
            'wholesale_price'         => $pricing['wholesale_price'],
            'retail_price'            => $pricing['retail_price'],
            'super_wholesale_price'   => $pricing['super_wholesale_price'],
            'app_price'               => $pricing['app_price'],
            'min_price'               => $pricing['min_price'],
            'cost_price'              => floatval($product->cost_price),
            'stock'                   => floatval($product->stock),
            'unit'                    => $product->unit,
            'number_of_items_in_unit' => intval($product->number_of_items_in_unit),
            'category_name'           => optional($product->category)->name ?? 'بدون قسم',
            'image_url'               => $imageUrl,
        ];

        if ($quantity !== null) {
            $data['quantity'] = $quantity;
        }

        return $data;
    }

    /**
     * Retrieve active cart items and selected customer from carts table for a staff user.
     */
    private function getActiveCartData($userId)
    {
        if (!$userId) {
            return ['items' => [], 'customer' => null];
        }

        $cartRows = Cart::with(['product.media', 'product.category'])
            ->where('user_id', $userId)
            ->get();

        $items = [];
        $customerId = null;

        foreach ($cartRows as $row) {
            if ($row->customer_id && !$customerId) {
                $customerId = $row->customer_id;
            }

            if ($row->product_id && $row->product && !$row->product->is_hidden) {
                $items[] = $this->formatPosProduct(
                    $row->product,
                    floatval($row->price),
                    floatval($row->quantity)
                );
            }
        }

        $activeCustomer = null;
        if ($customerId) {
            $customer = User::where('id', $customerId)
                ->withSum('transactions as balance', 'amount')
                ->first();

            if ($customer) {
                $activeCustomer = [
                    'id'      => $customer->id,
                    'name'    => $customer->name,
                    'balance' => floatval($customer->balance ?? 0),
                ];
            }
        }

        return [
            'items'    => $items,
            'customer' => $activeCustomer,
        ];
    }

    public function pos(Request $request)
    {
        $customers = User::where('role', 'customer')
            ->withSum('transactions as balance', 'amount')
            ->get()
            ->map(fn($c) => [
                'id'      => $c->id,
                'name'    => $c->name,
                'balance' => floatval($c->balance ?? 0)
            ]);
        $categories = Category::all();

        $productQuery = Product::visible()->with(['category', 'media']);

        if ($request->filled('query')) {
            $q = trim((string) $request->input('query'));
            $normalizedQ = Product::normalizeBarcode($q) ?? $q;
            $productQuery->where(function ($sub) use ($q, $normalizedQ) {
                $sub->where('name', 'like', '%' . $q . '%')
                    ->orWhere('barcode', 'like', '%' . $normalizedQ . '%');
            });
        }

        if ($request->filled('category_id')) {
            $productQuery->where('category_id', $request->input('category_id'));
        }

        $products = $productQuery->paginate(30);
        $products->getCollection()->transform(fn($product) => $this->formatPosProduct($product));

        // Support pending_page for infinite scroll partial reloads
        // We load items and their product info so frontend can resume them.
        $pendingCarts = PendingCart::with(['customer:id,name', 'items' => function ($q) {
                $q->whereHas('product', fn($pq) => $pq->where('is_hidden', false))->with('product');
            }])
            ->latest()
            ->get();

        $userId = $request->user()?->id ?? auth()->id();
        $activeCartData = $this->getActiveCartData($userId);

        return Inertia::render('pos/Index', [
            'customers'      => $customers,
            'products'       => $products,
            'categories'     => $categories,
            'pendingCarts'   => $pendingCarts,
            'activeCart'     => $activeCartData['items'],
            'activeCustomer' => $activeCartData['customer'],
        ]);
    }

    /**
     * Save the current working cart as a pending (held) cart.
     */
    public function saveCart(Request $request)
    {
        Log::info('saveCart Input:', $request->all());
        $request->validate([
            'customer_id' => 'required|exists:users,id',
            'items'       => 'required|array|min:1',
            'items.*.id'  => 'required|exists:products,id',
            'items.*.quantity' => 'required|numeric|min:0',
            'items.*.price' => 'required|numeric|min:0',
            'total'       => 'required|numeric|min:0',
            'items_count' => 'required|integer|min:1',
        ]);

        DB::beginTransaction();
        try {
            $pendingCart = PendingCart::create([
                'customer_id' => $request->customer_id,
                'total'       => $request->total,
                'items_count' => $request->items_count,
            ]);

            foreach ($request->items as $item) {
                PendingCartItem::create([
                    'pending_cart_id' => $pendingCart->id,
                    'product_id'      => $item['id'],
                    'quantity'        => $item['quantity'],
                    'price'           => $item['price'],
                    'total_price'     => $item['price'] * $item['quantity'],
                ]);
            }

            // Clear working cart in database
            $userId = auth()->id();
            if ($userId) {
                Cart::where('user_id', $userId)->delete();
            }

            DB::commit();
            session()->flash('success', 'تم حفظ السلة المعلقة بنجاح');
        } catch (\Exception $e) {
            DB::rollBack();
            Log::error('Failed to save pending cart: ' . $e->getMessage());
            session()->flash('error', 'فشل حفظ السلة المعلقة');
        }

        return redirect()->route('pos');
    }

    /**
     * Swaps the current working cart with a pending cart.
     * The current working cart is saved as pending, and the target pending cart is resumed.
     */
    public function swapCarts(Request $request)
    {
        Log::info('swapCarts Input:', $request->all());
        $request->validate([
            'resume_pending_cart_id' => 'required|exists:pending_carts,id',
            // Active cart details (if active cart is not empty)
            'customer_id'            => 'nullable|exists:users,id',
            'items'                  => 'nullable|array',
            'items.*.id'             => 'nullable|exists:products,id',
            'items.*.quantity'       => 'nullable|numeric|min:0',
            'items.*.price'          => 'nullable|numeric|min:0',
            'total'                  => 'nullable|numeric|min:0',
            'items_count'            => 'nullable|integer|min:1',
        ]);

        DB::beginTransaction();
        try {
            // 1. If active cart has items, save it as a new pending cart
            if (!empty($request->items)) {
                if (!$request->customer_id) {
                    session()->flash('error', 'يجب تحديد عميل لحفظ السلة الحالية');
                    return redirect()->route('pos');
                }

                $pendingCart = PendingCart::create([
                    'customer_id' => $request->customer_id,
                    'total'       => $request->total,
                    'items_count' => $request->items_count,
                ]);

                foreach ($request->items as $item) {
                    PendingCartItem::create([
                        'pending_cart_id' => $pendingCart->id,
                        'product_id'      => $item['id'],
                        'quantity'        => $item['quantity'],
                        'price'           => $item['price'],
                        'total_price'     => $item['price'] * $item['quantity'],
                    ]);
                }
            }

            // 2. Retrieve the pending cart to resume
            $resumedCart = PendingCart::with(['customer:id,name', 'items.product'])->findOrFail($request->resume_pending_cart_id);

            // 3. Format the data to pass back to the frontend
            $formattedItems = [];
            foreach ($resumedCart->items as $item) {
                $formattedItems[] = $this->formatPosProduct(
                    $item->product,
                    floatval($item->price),
                    floatval($item->quantity)
                );
            }

            $resumedData = [
                'customer' => $resumedCart->customer,
                'items'    => $formattedItems,
            ];

            // 4. Delete the resumed cart from the database
            $resumedCart->delete();

            // 5. Update working cart in database with resumed cart items
            $userId = auth()->id();
            if ($userId) {
                Cart::where('user_id', $userId)->delete();
                foreach ($resumedCart->items as $item) {
                    Cart::create([
                        'user_id'     => $userId,
                        'customer_id' => $resumedCart->customer_id,
                        'product_id'  => $item->product_id,
                        'quantity'    => $item->quantity,
                        'price'       => $item->price,
                        'total_price' => $item->price * $item->quantity,
                    ]);
                }
            }

            DB::commit();

            session()->flash('resumed_cart', $resumedData);
            session()->flash('success', 'تم استدعاء السلة المعلقة بنجاح');
        } catch (\Exception $e) {
            DB::rollBack();
            Log::error('Failed to swap carts: ' . $e->getMessage());
            session()->flash('error', 'حدث خطأ أثناء تبديل السلات');
        }

        return redirect()->route('pos');
    }

    /**
     * Delete a pending cart by ID.
     */
    public function deletePendingCart($id)
    {
        $pendingCart = PendingCart::findOrFail($id);
        $pendingCart->delete();

        session()->flash('success', 'تم حذف السلة المعلقة بنجاح');
        return redirect()->route('pos');
    }

    /**
     * Completes making products in the cart as an order, deducts stock, and flashes details for receipt printing.
     */
    public function completeOrder(Request $request)
    {
        $request->validate([
            'customer_id' => 'required|exists:users,id',
            'items'       => 'required|array|min:1',
            'items.*.id'  => 'required|exists:products,id',
            'items.*.quantity' => 'required|numeric|min:0',
            'items.*.price' => 'required|numeric|min:0',
            'total_price' => 'required|numeric|min:0',
            'discount' => 'nullable|numeric|min:0',
            'discount_type' => 'nullable|in:amount,percent',
            'discount_value' => 'nullable|numeric|min:0',
            'notes' => 'nullable|string|max:1000',
            'payment_type' => 'required|in:كاش,آجل',
            'paid_amount' => 'nullable|numeric|min:0',
            'created_at'  => 'nullable|date',
            'original_created_at' => 'nullable|date',
        ]);

        $paidAmount = floatval($request->paid_amount ?? 0);

        DB::beginTransaction();
        try {
            // Verify stock & minimum price first
            foreach ($request->items as $item) {
                $product = Product::findOrFail($item['id']);
                if ($product->is_hidden && !$request->filled('original_order_id')) {
                    DB::rollBack();
                    session()->flash('error', "المنتج '{$product->name}' مخفي ولا يمكن بيعه");
                    return redirect()->route('pos');
                }
                if ($product->stock < $item['quantity']) {
                    DB::rollBack();
                    session()->flash('error', "الكمية المطلوبة من المنتج '{$product->name}' غير متوفرة بالمخزن");
                    return redirect()->route('pos');
                }
                if ($product->min_price !== null && floatval($item['price']) < floatval($product->min_price)) {
                    DB::rollBack();
                    session()->flash('error', "لا يمكن بيع المنتج '{$product->name}' بسعر أقل من الحد الأدنى (" . number_format(floatval($product->min_price), 2) . " ج)!");
                    return redirect()->route('pos');
                }
            }

            // Calculate previous balance
            $previousBalance = floatval(CustomerTransaction::where('user_id', $request->customer_id)->sum('amount'));
            $totalPrice = floatval($request->total_price);

            $discountAmount = 0.0;
            if ($request->filled('discount_value')) {
                $dVal = max(0, floatval($request->discount_value));
                $discountAmount = $request->input('discount_type') === 'percent'
                    ? round($totalPrice * min(100, $dVal) / 100, 2)
                    : round(min($totalPrice, $dVal), 2);
            } elseif ($request->filled('discount')) {
                $discountAmount = round(min($totalPrice, max(0, floatval($request->discount))), 2);
            }
            $netOrderTotal = max(0, round($totalPrice - $discountAmount, 2));
            $notesText = trim((string) $request->input('notes', ''));
            $notesValue = $notesText !== '' ? $notesText : null;

            $creditUsed = 0;
            if ($previousBalance < 0) {
                $credit = abs($previousBalance);
                $creditUsed = min($netOrderTotal, $credit);
            }

            $netToPay = $netOrderTotal - $creditUsed;

            // Create Order
            $firstProduct = $request->items[0];

            $order = new Order();
            $order->user_id          = $request->customer_id;
            $order->product_id       = $firstProduct['id'];
            $order->total_price      = $request->total_price;
            $order->discount         = $discountAmount;
            $order->status           = 'completed';
            $order->payment_type     = $request->payment_type;
            $order->paid_amount      = $request->payment_type === 'آجل' ? $paidAmount : $netToPay;
            $order->previous_balance = $previousBalance;
            $order->credit_used      = $creditUsed;
            $order->notes            = $notesValue;

            if ($request->filled('original_order_id')) {
                $order->id = intval($request->original_order_id);
            }

            $effectiveCreatedAt = now();
            if ($request->filled('created_at')) {
                try {
                    $effectiveCreatedAt = \Carbon\Carbon::parse($request->created_at);
                } catch (\Exception $e) {}
            } elseif ($request->filled('original_created_at')) {
                try {
                    $effectiveCreatedAt = \Carbon\Carbon::parse($request->original_created_at);
                } catch (\Exception $e) {}
            }
            $order->created_at = $effectiveCreatedAt;

            $order->save();

            // Save order items & deduct stock
            $receiptItems = [];
            $totalProfit = 0;
            foreach ($request->items as $item) {
                $product = Product::findOrFail($item['id']);

                // Insert into products_orders pivot
                DB::table('products_orders')->insert([
                    'order_id'    => $order->id,
                    'product_id'  => $item['id'],
                    'quantity'    => $item['quantity'],
                    'price'       => $item['price'],
                    'total_price' => $item['price'] * $item['quantity'],
                    'created_at'  => $effectiveCreatedAt,
                    'updated_at'  => now(),
                ]);

                // Deduct stock
                $product->decrement('stock', $item['quantity']);
                if ($product->stock <= 0) {
                    \App\Models\Product::where('id', $product->id)->update(['is_available_on_app' => false]);
                }

                $totalProfit += ($item['price'] - floatval($product->cost_price)) * $item['quantity'];

                $receiptItems[] = [
                    'name'                   => $product->name,
                    'unit'                   => $product->unit ?? '',
                    'number_of_items_in_unit'=> intval($product->number_of_items_in_unit),
                    'quantity'               => $item['quantity'],
                    'price'                  => $item['price'],
                    'total_price'            => $item['price'] * $item['quantity'],
                ];
            }

            // Update order profit
            $order->update(['profit' => $totalProfit - floatval($order->discount ?? 0)]);

            $orderLabel = '#ORD-' . str_pad($order->id, 4, '0', STR_PAD_LEFT);

            // Record transaction(s)
            if ($request->payment_type === 'كاش') {
                if ($creditUsed > 0) {
                    CustomerTransaction::create([
                        'user_id'     => $request->customer_id,
                        'order_id'    => $order->id,
                        'amount'      => $creditUsed, // Positive debit because we are using/reducing their credit (which was negative)
                        'description' => 'استهلاك رصيد دائن سابق - طلب ' . $orderLabel,
                        'created_at'  => $effectiveCreatedAt,
                    ]);
                }
            } else {
                // Record the full invoice as debt (positive = customer owes)
                CustomerTransaction::create([
                    'user_id'     => $request->customer_id,
                    'order_id'    => $order->id,
                    'amount'      => $netOrderTotal,
                    'description' => 'فاتورة آجل - طلب ' . $orderLabel,
                    'created_at'  => $effectiveCreatedAt,
                ]);

                if ($paidAmount > 0) {
                    CustomerTransaction::create([
                        'user_id'     => $request->customer_id,
                        'order_id'    => $order->id,
                        'amount'      => -$paidAmount,
                        'description' => 'دفعة جزئية عند الشراء - طلب ' . $orderLabel,
                        'created_at'  => $effectiveCreatedAt,
                    ]);
                }
            }

            $customer = User::with('profile')->findOrFail($request->customer_id);

            // Save receipt details for frontend print modal
            $completedOrderDetails = [
                'order_number'      => $orderLabel,
                'customer_name'     => $customer->name,
                'customer_address'  => $customer->profile?->address ?? '',
                'customer_phone'    => $customer->profile?->phone_number ?? '',
                'date'              => $effectiveCreatedAt->copy()->locale('ar')->translatedFormat('j F Y g:i a'),
                'items'             => $receiptItems,
                'total_price'       => $totalPrice,
                'discount'          => floatval($order->discount ?? 0),
                'net_total'         => $totalPrice - floatval($order->discount ?? 0),
                'payment_type'      => $request->payment_type,
                'paid_amount'       => $request->payment_type === 'آجل' ? $paidAmount : $netToPay,
                'previous_balance'  => $previousBalance,
                'credit_used'       => $creditUsed,
                'notes'             => $notesValue ?? '',
            ];

            // Clear working cart in database
            $userId = auth()->id();
            if ($userId) {
                Cart::where('user_id', $userId)->delete();
            }

            DB::commit();
            session()->flash('completed_order', $completedOrderDetails);
            session()->flash('success', 'تم تسجيل الطلب وخصم الكميات بنجاح');
        } catch (\Exception $e) {
            DB::rollBack();
            Log::error('Failed to complete order: ' . $e->getMessage());
            session()->flash('error', 'حدث خطأ أثناء إتمام الطلب');
        }

        return redirect()->route('pos');
    }

    public function apiPos(Request $request)
    {
        $customers = User::where('role', 'customer')
            ->withSum('transactions as balance', 'amount')
            ->get()
            ->map(fn($c) => [
                'id'      => $c->id,
                'name'    => $c->name,
                'balance' => floatval($c->balance ?? 0)
            ]);
        $categories = Category::all();

        $productQuery = Product::visible()->with(['category', 'media']);

        if ($request->filled('query')) {
            $q = trim((string) $request->input('query'));
            $normalizedQ = Product::normalizeBarcode($q) ?? $q;
            $productQuery->where(function ($sub) use ($q, $normalizedQ) {
                $sub->where('name', 'like', '%' . $q . '%')
                    ->orWhere('barcode', 'like', '%' . $normalizedQ . '%');
            });
        }

        if ($request->filled('category_id')) {
            $productQuery->where('category_id', $request->input('category_id'));
        }

        $products = $productQuery->paginate(30);
        $products->getCollection()->transform(fn($product) => $this->formatPosProduct($product));

        $pendingCarts = PendingCart::with(['customer:id,name', 'items' => function ($q) {
                $q->whereHas('product', fn($pq) => $pq->where('is_hidden', false))->with('product');
            }])
            ->latest()
            ->get();

        $userId = $request->user()?->id ?? auth()->id();
        $activeCartData = $this->getActiveCartData($userId);

        return response()->json([
            'customers'      => $customers,
            'products'       => $products,
            'categories'     => $categories,
            'pendingCarts'   => $pendingCarts,
            'activeCart'     => $activeCartData['items'],
            'activeCustomer' => $activeCartData['customer'],
        ]);
    }

    /**
     * Find a single product by exact barcode (with AIM-prefix and UPC/EAN leading-zero fallbacks)
     * for instant POS barcode scanner add-to-cart.
     */
    public function apiFindByBarcode(Request $request)
    {
        $code = Product::normalizeBarcode($request->input('code'));
        $fallbackCode = Product::normalizeBarcode($request->input('fallback_code'));

        if ($code === null && $fallbackCode === null) {
            return response()->json([
                'found'   => false,
                'message' => 'يرجى مسح أو إدخال الباركود',
            ], 422);
        }

        $candidates = [];
        foreach ([$code, $fallbackCode] as $raw) {
            if ($raw === null) {
                continue;
            }
            $candidates[] = $raw;

            $strippedAim = preg_replace('/^\][A-Za-z][0-9]/', '', $raw);
            if ($strippedAim && $strippedAim !== $raw) {
                $candidates[] = $strippedAim;
            }

            $base = $strippedAim ?: $raw;
            if (preg_match('/^\d{12}$/', $base)) {
                $candidates[] = '0' . $base;
            } elseif (preg_match('/^0\d{12}$/', $base)) {
                $candidates[] = substr($base, 1);
            }
        }

        $candidates = array_values(array_unique(array_filter($candidates)));

        $product = null;
        foreach ($candidates as $candidate) {
            $product = Product::visible()->with(['category', 'media'])->where('barcode', $candidate)->first();
            if ($product) {
                break;
            }
        }

        if (!$product) {
            return response()->json([
                'found'   => false,
                'message' => 'لا يوجد منتج بهذا الباركود',
            ], 404);
        }

        return response()->json([
            'found'   => true,
            'product' => $this->formatPosProduct($product),
        ]);
    }

    public function apiSaveCart(Request $request)
    {
        $request->validate([
            'customer_id' => 'required|exists:users,id',
            'items'       => 'required|array|min:1',
            'items.*.id'  => 'required|exists:products,id',
            'items.*.quantity' => 'required|numeric|min:0',
            'items.*.price' => 'required|numeric|min:0',
            'total'       => 'required|numeric|min:0',
            'items_count' => 'required|integer|min:1',
        ]);

        DB::beginTransaction();
        try {
            $pendingCart = PendingCart::create([
                'customer_id' => $request->customer_id,
                'total'       => $request->total,
                'items_count' => $request->items_count,
            ]);

            foreach ($request->items as $item) {
                PendingCartItem::create([
                    'pending_cart_id' => $pendingCart->id,
                    'product_id'      => $item['id'],
                    'quantity'        => $item['quantity'],
                    'price'           => $item['price'],
                    'total_price'     => $item['price'] * $item['quantity'],
                ]);
            }

            // Clear working cart in database
            $userId = $request->user()?->id ?? auth()->id();
            if ($userId) {
                Cart::where('user_id', $userId)->delete();
            }

            DB::commit();
            return response()->json([
                'success' => true,
                'message' => 'تم حفظ السلة المعلقة بنجاح',
                'pending_cart' => $pendingCart,
            ]);
        } catch (\Exception $e) {
            DB::rollBack();
            return response()->json([
                'success' => false,
                'message' => 'فشل حفظ السلة المعلقة: ' . $e->getMessage(),
            ], 500);
        }
    }

    public function apiSwapCarts(Request $request)
    {
        $request->validate([
            'resume_pending_cart_id' => 'required|exists:pending_carts,id',
            'customer_id'            => 'nullable|exists:users,id',
            'items'                  => 'nullable|array',
            'items.*.id'             => 'nullable|exists:products,id',
            'items.*.quantity'       => 'nullable|numeric|min:0',
            'items.*.price'          => 'nullable|numeric|min:0',
            'total'                  => 'nullable|numeric|min:0',
            'items_count'            => 'nullable|integer|min:1',
        ]);

        DB::beginTransaction();
        try {
            if (!empty($request->items)) {
                if (!$request->customer_id) {
                    return response()->json(['success' => false, 'message' => 'يجب تحديد عميل لحفظ السلة الحالية'], 422);
                }

                $pendingCart = PendingCart::create([
                    'customer_id' => $request->customer_id,
                    'total'       => $request->total,
                    'items_count' => $request->items_count,
                ]);

                foreach ($request->items as $item) {
                    PendingCartItem::create([
                        'pending_cart_id' => $pendingCart->id,
                        'product_id'      => $item['id'],
                        'quantity'        => $item['quantity'],
                        'price'           => $item['price'],
                        'total_price'     => $item['price'] * $item['quantity'],
                    ]);
                }
            }

            $resumedCart = PendingCart::with(['customer:id,name', 'items.product'])->findOrFail($request->resume_pending_cart_id);

            $formattedItems = [];
            foreach ($resumedCart->items as $item) {
                $formattedItems[] = $this->formatPosProduct(
                    $item->product,
                    floatval($item->price),
                    floatval($item->quantity)
                );
            }

            $resumedData = [
                'customer' => $resumedCart->customer,
                'items'    => $formattedItems,
            ];

            // Delete the resumed cart from pending_carts
            $resumedCart->delete();

            // Update working cart in database with resumed cart items
            $userId = $request->user()?->id ?? auth()->id();
            if ($userId) {
                Cart::where('user_id', $userId)->delete();
                foreach ($resumedCart->items as $item) {
                    Cart::create([
                        'user_id'     => $userId,
                        'customer_id' => $resumedCart->customer_id,
                        'product_id'  => $item->product_id,
                        'quantity'    => $item->quantity,
                        'price'       => $item->price,
                        'total_price' => $item->price * $item->quantity,
                    ]);
                }
            }

            DB::commit();

            return response()->json([
                'success' => true,
                'message' => 'تم استدعاء السلة المعلقة بنجاح',
                'resumed_cart' => $resumedData,
            ]);
        } catch (\Exception $e) {
            DB::rollBack();
            return response()->json(['success' => false, 'message' => 'حدث خطأ أثناء تبديل السلات'], 500);
        }
    }

    public function apiDeletePendingCart($id)
    {
        $pendingCart = PendingCart::findOrFail($id);
        $pendingCart->delete();

        return response()->json([
            'success' => true,
            'message' => 'تم حذف السلة المعلقة بنجاح',
        ]);
    }

    public function apiCompleteOrder(Request $request)
    {
        $request->validate([
            'customer_id' => 'required|exists:users,id',
            'items'       => 'required|array|min:1',
            'items.*.id'  => 'required|exists:products,id',
            'items.*.quantity' => 'required|numeric|min:0',
            'items.*.price' => 'required|numeric|min:0',
            'total_price' => 'required|numeric|min:0',
            'discount' => 'nullable|numeric|min:0',
            'discount_type' => 'nullable|in:amount,percent',
            'discount_value' => 'nullable|numeric|min:0',
            'notes' => 'nullable|string|max:1000',
            'payment_type' => 'required|in:كاش,آجل',
            'paid_amount' => 'nullable|numeric|min:0',
            'created_at'  => 'nullable|date',
            'original_created_at' => 'nullable|date',
        ]);

        $paidAmount = floatval($request->paid_amount ?? 0);

        DB::beginTransaction();
        try {
            foreach ($request->items as $item) {
                $product = Product::findOrFail($item['id']);
                if ($product->is_hidden && !$request->filled('original_order_id')) {
                    DB::rollBack();
                    return response()->json([
                        'success' => false,
                        'message' => "المنتج '{$product->name}' مخفي ولا يمكن بيعه"
                    ], 422);
                }
                if ($product->stock < $item['quantity']) {
                    DB::rollBack();
                    return response()->json([
                        'success' => false,
                        'message' => "الكمية المطلوبة من المنتج '{$product->name}' غير متوفرة بالمخزن"
                    ], 422);
                }
                if ($product->min_price !== null && floatval($item['price']) < floatval($product->min_price)) {
                    DB::rollBack();
                    return response()->json([
                        'success' => false,
                        'message' => "لا يمكن بيع المنتج '{$product->name}' بسعر أقل من الحد الأدنى المسموح (" . number_format(floatval($product->min_price), 2) . " ج)!"
                    ], 422);
                }
            }

            $previousBalance = floatval(CustomerTransaction::where('user_id', $request->customer_id)->sum('amount'));
            $totalPrice = floatval($request->total_price);

            $discountAmount = 0.0;
            if ($request->filled('discount_value')) {
                $dVal = max(0, floatval($request->discount_value));
                $discountAmount = $request->input('discount_type') === 'percent'
                    ? round($totalPrice * min(100, $dVal) / 100, 2)
                    : round(min($totalPrice, $dVal), 2);
            } elseif ($request->filled('discount')) {
                $discountAmount = round(min($totalPrice, max(0, floatval($request->discount))), 2);
            }
            $netOrderTotal = max(0, round($totalPrice - $discountAmount, 2));
            $notesText = trim((string) $request->input('notes', ''));
            $notesValue = $notesText !== '' ? $notesText : null;

            $creditUsed = 0;
            if ($previousBalance < 0) {
                $credit = abs($previousBalance);
                $creditUsed = min($netOrderTotal, $credit);
            }

            $netToPay = $netOrderTotal - $creditUsed;
            $firstProduct = $request->items[0];

            $order = new Order();
            $order->user_id          = $request->customer_id;
            $order->product_id       = $firstProduct['id'];
            $order->total_price      = $request->total_price;
            $order->discount         = $discountAmount;
            $order->status           = 'completed';
            $order->payment_type     = $request->payment_type;
            $order->paid_amount      = $request->payment_type === 'آجل' ? $paidAmount : $netToPay;
            $order->previous_balance = $previousBalance;
            $order->credit_used      = $creditUsed;
            $order->notes            = $notesValue;

            if ($request->filled('original_order_id')) {
                $order->id = intval($request->original_order_id);
            }

            $effectiveCreatedAt = now();
            if ($request->filled('created_at')) {
                try {
                    $effectiveCreatedAt = \Carbon\Carbon::parse($request->created_at);
                } catch (\Exception $e) {}
            } elseif ($request->filled('original_created_at')) {
                try {
                    $effectiveCreatedAt = \Carbon\Carbon::parse($request->original_created_at);
                } catch (\Exception $e) {}
            }
            $order->created_at = $effectiveCreatedAt;

            $order->save();

            $receiptItems = [];
            $totalProfit = 0;
            foreach ($request->items as $item) {
                $product = Product::findOrFail($item['id']);

                DB::table('products_orders')->insert([
                    'order_id'    => $order->id,
                    'product_id'  => $item['id'],
                    'quantity'    => $item['quantity'],
                    'price'       => $item['price'],
                    'total_price' => $item['price'] * $item['quantity'],
                    'created_at'  => $effectiveCreatedAt,
                    'updated_at'  => now(),
                ]);

                $product->decrement('stock', $item['quantity']);
                if ($product->stock <= 0) {
                    \App\Models\Product::where('id', $product->id)->update(['is_available_on_app' => false]);
                }
                $totalProfit += ($item['price'] - floatval($product->cost_price)) * $item['quantity'];

                $receiptItems[] = [
                    'name'                   => $product->name,
                    'unit'                   => $product->unit ?? '',
                    'number_of_items_in_unit'=> intval($product->number_of_items_in_unit),
                    'quantity'               => $item['quantity'],
                    'price'                  => $item['price'],
                    'total_price'            => $item['price'] * $item['quantity'],
                ];
            }

            $order->update(['profit' => $totalProfit - floatval($order->discount ?? 0)]);
            $orderLabel = '#ORD-' . str_pad($order->id, 4, '0', STR_PAD_LEFT);

            if ($request->payment_type === 'آجل') {
                CustomerTransaction::create([
                    'user_id'     => $request->customer_id,
                    'order_id'    => $order->id,
                    'amount'      => $netOrderTotal,
                    'description' => 'فاتورة آجل - طلب ' . $orderLabel,
                    'created_at'  => $effectiveCreatedAt,
                ]);

                if ($paidAmount > 0) {
                    CustomerTransaction::create([
                        'user_id'     => $request->customer_id,
                        'order_id'    => $order->id,
                        'amount'      => -$paidAmount,
                        'description' => 'دفعة جزئية عند الشراء - طلب ' . $orderLabel,
                        'created_at'  => $effectiveCreatedAt,
                    ]);
                }
            }

            $customer = User::with('profile')->findOrFail($request->customer_id);

            $completedOrderDetails = [
                'order_number'      => $orderLabel,
                'customer_name'     => $customer->name,
                'customer_address'  => $customer->profile?->address ?? '',
                'customer_phone'    => $customer->profile?->phone_number ?? '',
                'date'              => $effectiveCreatedAt->copy()->locale('ar')->translatedFormat('j F Y g:i a'),
                'items'             => $receiptItems,
                'total_price'       => $totalPrice,
                'discount'          => floatval($order->discount ?? 0),
                'net_total'         => $totalPrice - floatval($order->discount ?? 0),
                'payment_type'      => $request->payment_type,
                'paid_amount'       => $request->payment_type === 'آجل' ? $paidAmount : $netToPay,
                'previous_balance'  => $previousBalance,
                'credit_used'       => $creditUsed,
                'notes'             => $notesValue ?? '',
            ];

            // Clear working cart in database
            $userId = $request->user()?->id ?? auth()->id();
            if ($userId) {
                Cart::where('user_id', $userId)->delete();
            }

            DB::commit();

            return response()->json([
                'success' => true,
                'message' => 'تم تسجيل الطلب وخصم الكميات بنجاح',
                'completed_order' => $completedOrderDetails,
            ]);
        } catch (\Exception $e) {
            DB::rollBack();
            return response()->json([
                'success' => false,
                'message' => 'حدث خطأ أثناء إتمام الطلب: ' . $e->getMessage()
            ], 500);
        }
    }

    /**
     * Get active cart items and selected customer for the authenticated staff user.
     */
    public function apiGetActiveCart(Request $request)
    {
        $userId = $request->user()?->id ?? auth()->id();
        $activeCartData = $this->getActiveCartData($userId);

        return response()->json([
            'success'        => true,
            'activeCart'     => $activeCartData['items'],
            'activeCustomer' => $activeCartData['customer'],
        ]);
    }

    /**
     * Synchronize the working POS cart to the database carts table.
     */
    public function apiSyncCart(Request $request)
    {
        $userId = $request->user()?->id ?? auth()->id();
        if (!$userId) {
            return response()->json(['success' => false, 'message' => 'غير مصرح'], 401);
        }

        $request->validate([
            'customer_id'       => 'nullable|exists:users,id',
            'items'             => 'nullable|array',
            'items.*.id'        => 'required|exists:products,id',
            'items.*.quantity'  => 'required|numeric|min:0.001',
            'items.*.price'     => 'required|numeric|min:0',
        ]);

        $items = $request->input('items', []);
        $customerId = $request->input('customer_id');

        DB::transaction(function () use ($userId, $items, $customerId) {
            Cart::where('user_id', $userId)->delete();

            if (!empty($items)) {
                $insertData = [];
                $now = now();
                foreach ($items as $item) {
                    $qty = floatval($item['quantity']);
                    $price = floatval($item['price']);
                    $insertData[] = [
                        'user_id'     => $userId,
                        'customer_id' => $customerId,
                        'product_id'  => $item['id'],
                        'quantity'    => $qty,
                        'price'       => $price,
                        'total_price' => $qty * $price,
                        'created_at'  => $now,
                        'updated_at'  => $now,
                    ];
                }
                Cart::insert($insertData);
            } elseif ($customerId) {
                Cart::create([
                    'user_id'     => $userId,
                    'customer_id' => $customerId,
                    'product_id'  => null,
                    'quantity'    => 0,
                    'price'       => 0,
                    'total_price' => 0,
                ]);
            }
        });

        return response()->json(['success' => true]);
    }

    /**
     * Clear all rows in carts table for the current user.
     */
    public function apiClearCart(Request $request)
    {
        $userId = $request->user()?->id ?? auth()->id();
        if ($userId) {
            Cart::where('user_id', $userId)->delete();
        }

        return response()->json(['success' => true]);
    }

    /**
     * Fetch the latest sold unit price per product for a given customer.
     */
    public function apiCustomerLastPrices(Request $request)
    {
        $request->validate([
            'customer_id'      => 'required|integer|exists:users,id',
            'product_ids'      => 'nullable|array',
            'product_ids.*'    => 'integer',
            'exclude_order_id' => 'nullable|integer',
        ]);

        $customerId = intval($request->input('customer_id'));
        $productIds = array_values(array_unique(array_filter(
            array_map('intval', $request->input('product_ids', []))
        )));
        $excludeOrderId = $request->filled('exclude_order_id') ? intval($request->input('exclude_order_id')) : null;

        $query = DB::table('products_orders as po')
            ->join('orders as o', 'o.id', '=', 'po.order_id')
            ->where('o.user_id', $customerId)
            ->where(function ($q) {
                $q->whereNull('o.return_status')
                  ->orWhere('o.return_status', '!=', 'full');
            })
            ->where('o.status', '!=', 'cancelled');

        if ($excludeOrderId) {
            $query->where('o.id', '!=', $excludeOrderId);
        }

        if (!empty($productIds)) {
            $query->whereIn('po.product_id', $productIds);
        }

        $rows = $query
            ->select([
                'po.product_id',
                'po.price',
                'po.quantity',
                'o.id as order_id',
                'o.created_at as sold_at',
            ])
            ->orderByDesc('o.created_at')
            ->orderByDesc('po.id')
            ->get();

        $prices = [];
        foreach ($rows as $row) {
            $pid = (string) $row->product_id;
            if (isset($prices[$pid])) {
                continue;
            }
            $prices[$pid] = [
                'price'      => floatval($row->price),
                'quantity'   => floatval($row->quantity),
                'order_id'   => intval($row->order_id),
                'order_code' => '#ORD-' . str_pad($row->order_id, 4, '0', STR_PAD_LEFT),
                'sold_at'    => $row->sold_at ? \Carbon\Carbon::parse($row->sold_at)->format('Y-m-d') : null,
            ];
        }

        return response()->json([
            'success' => true,
            'prices'  => $prices,
        ]);
    }
}
