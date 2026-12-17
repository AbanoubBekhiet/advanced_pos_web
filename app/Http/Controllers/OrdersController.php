<?php

namespace App\Http\Controllers;

use Illuminate\Http\Request;
use App\Models\Order;
use App\Models\OrderReturn;
use App\Models\Product;
use App\Models\User;
use App\Models\CustomerTransaction;
use App\Models\Cart;
use App\Models\PendingCart;
use App\Models\PendingCartItem;
use Inertia\Inertia;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;

class OrdersController extends Controller
{
    public function index(Request $request)
    {
        $search = $request->input('search');
        $source = $request->input('source', 'all');

        $query = Order::with(['user.profile', 'products', 'returns'])
            ->latest();

        if ($source && $source !== 'all') {
            $query->where('source', $source);
        }

        if ($search) {
            $query->where(function ($q) use ($search) {
                $q->where('id', 'like', '%' . $search . '%')
                  ->orWhereHas('user', fn($uq) => $uq->where('name', 'like', '%' . $search . '%'))
                  ->orWhereHas('products', fn($pq) => $pq->where('name', 'like', '%' . $search . '%'));
            });
        }

        $paginator = $query->simplePaginate(15);

        $orders = collect($paginator->items())->map(fn($order) => $this->formatOrder($order, true));

        return Inertia::render('orders/Index', [
            'orders' => [
                'data'         => $orders,
                'next_page'    => $paginator->hasMorePages() ? $paginator->currentPage() + 1 : null,
                'current_page' => $paginator->currentPage(),
            ],
            'filters' => [
                'search' => $search,
                'source' => $source,
            ],
        ]);
    }

    /**
     * Return a single order's full details (for the details modal).
     */
    public function show($id)
    {
        $order = Order::with(['user.profile', 'products', 'returns.product'])->findOrFail($id);

        return response()->json([
            'order' => $this->formatOrder($order, true),
        ]);
    }

    /**
     * Apply a discount to an order.
     */
    public function applyDiscount(Request $request, $id)
    {
        $request->validate([
            'discount' => 'required|numeric|min:0',
        ]);

        $order = Order::findOrFail($id);

        if ($request->discount > floatval($order->total_price)) {
            return back()->withErrors(['discount' => 'الخصم لا يمكن أن يكون أكبر من إجمالي الطلب.']);
        }

        try {
            DB::beginTransaction();

            $oldDiscount = floatval($order->discount ?? 0);
            $newDiscount = floatval($request->discount);
            $discountDelta = $newDiscount - $oldDiscount;

            $order->load(['products', 'returns']);
            $newProfit = 0;
            foreach ($order->products as $p) {
                $returnedQty = $order->returns->where('product_id', $p->id)->sum('quantity');
                $netQty = max(0, $p->pivot->quantity - $returnedQty);
                $newProfit += ($p->pivot->price - floatval($p->cost_price)) * $netQty;
            }
            $newProfit -= $newDiscount;

            $order->update([
                'discount' => $newDiscount,
                'profit'   => $newProfit,
            ]);

            // Adjust Customer Balance/Debt if order belongs to a customer and discount changed
            if ($order->user_id && $discountDelta != 0) {
                $orderLabel = '#ORD-' . str_pad($order->id, 4, '0', STR_PAD_LEFT);
                $transactionAmount = -$discountDelta; // Negative reduces debt (or adds to credit), positive increases debt (or reduces credit)

                $description = $discountDelta > 0
                    ? "تطبيق/زيادة خصم بقيمة {$discountDelta} ج.م على طلب {$orderLabel}"
                    : "تخفيض الخصم بقيمة " . abs($discountDelta) . " ج.م على طلب {$orderLabel}";

                CustomerTransaction::create([
                    'user_id'     => $order->user_id,
                    'order_id'    => $order->id,
                    'amount'      => $transactionAmount,
                    'description' => $description,
                ]);
            }

            DB::commit();
            session()->flash('success', 'تم تطبيق وتعديل الخصم وتحديث حساب العميل بنجاح.');
        } catch (\Exception $e) {
            DB::rollBack();
            Log::error("Failed to apply discount on order {$id}: " . $e->getMessage());
            session()->flash('error', 'حدث خطأ أثناء تطبيق الخصم.');
        }

        return redirect()->route('orders');
    }

    /**
     * Return one or more items (or the whole order).
     * Restores stock for returned quantities.
     */
    public function returnItems(Request $request, $id)
    {
        $request->validate([
            'items'          => 'required|array|min:1',
            'items.*.product_id' => 'required|exists:products,id',
            'items.*.quantity'   => 'required|numeric|min:0',
            'reason'         => 'nullable|string|max:500',
        ]);

        $order = Order::with('products')->findOrFail($id);

        DB::beginTransaction();
        try {
            $totalRefund = 0;

            foreach ($request->items as $item) {
                // Find the pivot record to verify quantity
                $pivot = $order->products->firstWhere('id', $item['product_id']);

                if (!$pivot) {
                    throw new \Exception("المنتج غير موجود في هذا الطلب.");
                }

                $orderedQty = $pivot->pivot->quantity;

                // Check already returned quantity for this product
                $alreadyReturned = OrderReturn::where('order_id', $order->id)
                    ->where('product_id', $item['product_id'])
                    ->sum('quantity');

                $available = $orderedQty - $alreadyReturned;

                if ($item['quantity'] > $available) {
                    throw new \Exception("الكمية المطلوبة للمرتجع أكبر من الكمية المتاحة للمنتج.");
                }

                $unitPrice = floatval($pivot->pivot->price);
                $refund = $unitPrice * $item['quantity'];
                $totalRefund += $refund;

                // Create return record
                OrderReturn::create([
                    'order_id'      => $order->id,
                    'product_id'    => $item['product_id'],
                    'quantity'      => $item['quantity'],
                    'refund_amount' => $refund,
                    'reason'        => $request->reason,
                ]);

                // Restore stock
                Product::where('id', $item['product_id'])->increment('stock', $item['quantity']);
            }

            // Determine if the order is fully or partially returned
            $order->refresh()->load('products', 'returns');
            $isFullReturn = $order->products->every(function ($product) use ($order) {
                $orderedQty = $product->pivot->quantity;
                $returnedQty = $order->returns->where('product_id', $product->id)->sum('quantity');
                return $returnedQty >= $orderedQty;
            });

            $newProfit = 0;
            foreach ($order->products as $p) {
                $returnedQty = $order->returns->where('product_id', $p->id)->sum('quantity');
                $netQty = max(0, $p->pivot->quantity - $returnedQty);
                $newProfit += ($p->pivot->price - floatval($p->cost_price)) * $netQty;
            }
            $newProfit -= floatval($order->discount ?? 0);

            $order->update([
                'return_status' => $isFullReturn ? 'full' : 'partial',
                'profit'        => $newProfit,
            ]);

            if ($order->user_id && $totalRefund > 0) {
                $orderLabel = '#ORD-' . str_pad($order->id, 4, '0', STR_PAD_LEFT);
                \App\Models\CustomerTransaction::create([
                    'user_id'     => $order->user_id,
                    'order_id'    => $order->id,
                    'amount'      => -$totalRefund, // Negative for refund (reduces debt)
                    'description' => "استرجاع منتجات من الطلب {$orderLabel} - استرداد بقيمة " . number_format($totalRefund, 2) . ' ج.م',
                ]);
            }

            DB::commit();
            session()->flash('success', 'تم تسجيل المرتجع بنجاح. مبلغ الاسترداد: ' . number_format($totalRefund, 2) . ' ج.م');
        } catch (\Exception $e) {
            DB::rollBack();
            Log::error("Failed to return items for order {$id}: " . $e->getMessage());
            session()->flash('error', $e->getMessage() ?: 'حدث خطأ أثناء تسجيل المرتجع.');
        }

        return redirect()->route('orders');
    }

    public function store(Request $request)
    {
        $request->validate([
            'user_id'     => 'required|exists:users,id',
            'product_id'  => 'required|exists:products,id',
            'total_price' => 'required|numeric|min:0',
        ]);

        DB::beginTransaction();
        try {
            $product = Product::findOrFail($request->product_id);
            $profit = floatval($request->total_price) - floatval($product->cost_price);

            $order = Order::create([
                'user_id'     => $request->user_id,
                'product_id'  => $request->product_id,
                'total_price' => $request->total_price,
                'status'      => 'pending',
                'profit'      => $profit,
            ]);

            DB::commit();
            session()->flash('success', 'تم إنشاء الطلب بنجاح!');
        } catch (\Exception $e) {
            DB::rollBack();
            Log::error("Failed to create order: " . $e->getMessage());
            session()->flash('error', 'حدث خطأ أثناء إنشاء الطلب.');
        }

        return redirect()->route('orders');
    }

    public function update(Request $request, $id)
    {
        $request->validate([
            'status' => 'required|in:pending,processing,completed,delivered,cancelled',
        ]);

        $order = Order::findOrFail($id);
        try {
            $order->update(['status' => $request->status]);
            session()->flash('success', 'تم تحديث حالة الطلب بنجاح!');
        } catch (\Exception $e) {
            Log::error("Failed to update order {$id}: " . $e->getMessage());
            session()->flash('error', 'حدث خطأ أثناء تحديث الطلب.');
        }

        return redirect()->route('orders');
    }

    public function destroy($id)
    {
        $order = Order::findOrFail($id);
        try {
            $order->delete();
            session()->flash('success', 'تم حذف الطلب بنجاح!');
        } catch (\Exception $e) {
            Log::error("Failed to delete order {$id}: " . $e->getMessage());
            session()->flash('error', 'حدث خطأ أثناء حذف الطلب.');
        }

        return redirect()->route('orders');
    }

    // ── Private helper ─────────────────────────────────────────────────────

    private function formatOrder(Order $order, bool $withProducts = false): array
    {
        $status = $order->status ?? 'pending';
        $statusLabels = [
            'pending'    => 'قيد الانتظار',
            'confirmed'  => 'تم التأكيد',
            'completed'  => 'تم التأكيد',
            'processing' => 'جاري التحضير',
            'shipped'    => 'تم الشحن',
            'delivered'  => 'تم التوصيل',
            'cancelled'  => 'ملغي',
        ];

        $base = [
            'id'               => '#ORD-' . str_pad($order->id, 4, '0', STR_PAD_LEFT),
            'raw_id'           => $order->id,
            'customer'         => $order->user?->name ?? 'غير معروف',
            'customer_address' => $order->user?->profile?->address ?? '',
            'customer_phone'   => $order->user?->profile?->phone_number ?? '',
            'customer_latitude' => $order->user?->profile?->latitude,
            'customer_longitude'=> $order->user?->profile?->longitude,
            'items'            => $order->products->count(),
            'total'            => number_format(floatval($order->total_price), 2) . ' ج.م',
            'total_amount'     => floatval($order->total_price),
            'discount'         => floatval($order->discount ?? 0),
            'net_total'        => number_format(max(0, floatval($order->total_price) - floatval($order->discount ?? 0)), 2) . ' ج.م',
            'status'           => $status,
            'status_label'     => $statusLabels[$status] ?? 'قيد الانتظار',
            'return_status'    => $order->return_status,
            'payment_type'     => $order->payment_type ?? 'كاش',
            'paid_amount'      => floatval($order->paid_amount ?? 0),
            'date'             => $order->created_at ? $order->created_at->locale('ar')->translatedFormat('j F Y g:i a') : '—',
            'created_at_input' => $order->created_at ? $order->created_at->format('Y-m-d\TH:i') : null,
            'previous_balance' => floatval($order->previous_balance ?? 0),
            'credit_used'      => floatval($order->credit_used ?? 0),
            'notes'            => $order->notes ?? '',
            'source'           => $order->source ?? 'pos',
        ];

        if (request()->user()?->isAdmin()) {
            $base['profit'] = floatval($order->profit ?? 0);
        }

        if ($withProducts) {
            $returnedMap = $order->returns->groupBy('product_id')->map(fn($r) => $r->sum('quantity'));

            $base['products'] = $order->products->map(function ($product) use ($returnedMap) {
                $orderedQty  = $product->pivot->quantity;
                $returnedQty = $returnedMap->get($product->id, 0);
                
                $media = $product->getFirstMedia('products');
                $imageUrl = $media ? route('app-storage.show', ['id' => $media->id, 'filename' => $media->file_name]) : null;

                return [
                    'id'                     => $product->id,
                    'name'                   => $product->name,
                    'unit'                   => $product->unit ?? '',
                    'image_url'              => $imageUrl,
                    'number_of_items_in_unit'=> intval($product->number_of_items_in_unit),
                    'quantity'               => $orderedQty,
                    'price'                  => floatval($product->pivot->price),
                    'total_price'            => floatval($product->pivot->total_price),
                    'returned_qty'           => $returnedQty,
                    'available_qty'          => max(0, $orderedQty - $returnedQty),
                ];
            })->values()->toArray();

            $base['returns'] = $order->returns->map(fn($r) => [
                'product_name'  => $r->product?->name ?? '—',
                'quantity'      => $r->quantity,
                'refund_amount' => floatval($r->refund_amount),
                'reason'        => $r->reason,
                'date'          => $r->created_at?->format('d M Y'),
            ])->values()->toArray();
        }

        return $base;
    }

    public function apiIndex(Request $request)
    {
        $search = $request->input('search');
        $source = $request->input('source', 'all');

        $query = Order::with(['user.profile', 'products', 'returns'])
            ->latest();

        if ($request->user() && ($request->user()->isCustomer() || $request->boolean('my_orders'))) {
            $query->where('user_id', $request->user()->id);
        }

        if ($request->filled('status') && $request->status !== 'all') {
            if ($request->status === 'confirmed') {
                $query->whereIn('status', ['confirmed', 'completed']);
            } else {
                $query->where('status', $request->status);
            }
        }

        if ($source && $source !== 'all') {
            $query->where('source', $source);
        }

        if ($search) {
            $query->where(function ($q) use ($search) {
                $q->where('id', 'like', '%' . $search . '%')
                  ->orWhereHas('user', fn($uq) => $uq->where('name', 'like', '%' . $search . '%'))
                  ->orWhereHas('products', fn($pq) => $pq->where('name', 'like', '%' . $search . '%'));
            });
        }

        $paginator = $query->simplePaginate(15);
        $orders = collect($paginator->items())->map(fn($order) => $this->formatOrder($order, true));

        return response()->json([
            'orders' => [
                'data'         => $orders,
                'next_page'    => $paginator->hasMorePages() ? $paginator->currentPage() + 1 : null,
                'current_page' => $paginator->currentPage(),
            ],
            'filters' => [
                'search' => $search,
                'source' => $source,
            ],
        ]);
    }

    public function apiShow($id)
    {
        $order = Order::with(['user.profile', 'products', 'returns.product'])->findOrFail($id);

        return response()->json([
            'order' => $this->formatOrder($order, true),
        ]);
    }

    public function apiApplyDiscount(Request $request, $id)
    {
        $request->validate([
            'discount' => 'required|numeric|min:0',
        ]);

        $order = Order::findOrFail($id);

        if ($request->discount > floatval($order->total_price)) {
            return response()->json(['success' => false, 'message' => 'الخصم لا يمكن أن يكون أكبر من إجمالي الطلب.'], 422);
        }

        try {
            DB::beginTransaction();

            $oldDiscount = floatval($order->discount ?? 0);
            $newDiscount = floatval($request->discount);
            $discountDelta = $newDiscount - $oldDiscount;

            $order->load(['products', 'returns']);
            $newProfit = 0;
            foreach ($order->products as $p) {
                $returnedQty = $order->returns->where('product_id', $p->id)->sum('quantity');
                $netQty = max(0, $p->pivot->quantity - $returnedQty);
                $newProfit += ($p->pivot->price - floatval($p->cost_price)) * $netQty;
            }
            $newProfit -= $newDiscount;

            $order->update([
                'discount' => $newDiscount,
                'profit'   => $newProfit,
            ]);

            if ($order->user_id && $discountDelta != 0) {
                $orderLabel = '#ORD-' . str_pad($order->id, 4, '0', STR_PAD_LEFT);
                $transactionAmount = -$discountDelta;

                $description = $discountDelta > 0
                    ? "تطبيق/زيادة خصم بقيمة {$discountDelta} ج.م على طلب {$orderLabel}"
                    : "تخفيض الخصم بقيمة " . abs($discountDelta) . " ج.م على طلب {$orderLabel}";

                CustomerTransaction::create([
                    'user_id'     => $order->user_id,
                    'order_id'    => $order->id,
                    'amount'      => $transactionAmount,
                    'description' => $description,
                ]);
            }

            DB::commit();
            return response()->json([
                'success' => true,
                'message' => 'تم تطبيق وتعديل الخصم وتحديث حساب العميل بنجاح.',
                'order'   => $this->formatOrder($order->fresh(), true),
            ]);
        } catch (\Exception $e) {
            DB::rollBack();
            return response()->json(['success' => false, 'message' => 'حدث خطأ أثناء تطبيق الخصم: ' . $e->getMessage()], 500);
        }
    }

    public function apiReturnItems(Request $request, $id)
    {
        $request->validate([
            'items'              => 'required|array|min:1',
            'items.*.product_id' => 'required|exists:products,id',
            'items.*.quantity'   => 'required|numeric|min:0',
            'reason'             => 'nullable|string|max:500',
        ]);

        $order = Order::with('products')->findOrFail($id);

        DB::beginTransaction();
        try {
            $totalRefund = 0;

            foreach ($request->items as $item) {
                $pivot = $order->products->firstWhere('id', $item['product_id']);

                if (!$pivot) {
                    throw new \Exception("المنتج غير موجود في هذا الطلب.");
                }

                $orderedQty = $pivot->pivot->quantity;
                $alreadyReturned = OrderReturn::where('order_id', $order->id)
                    ->where('product_id', $item['product_id'])
                    ->sum('quantity');

                $available = $orderedQty - $alreadyReturned;

                if ($item['quantity'] > $available) {
                    throw new \Exception("الكمية المطلوبة للمرتجع أكبر من الكمية المتاحة للمنتج.");
                }

                $unitPrice = floatval($pivot->pivot->price);
                $refund = $unitPrice * $item['quantity'];
                $totalRefund += $refund;

                OrderReturn::create([
                    'order_id'      => $order->id,
                    'product_id'    => $item['product_id'],
                    'quantity'      => $item['quantity'],
                    'refund_amount' => $refund,
                    'reason'        => $request->reason,
                ]);

                Product::where('id', $item['product_id'])->increment('stock', $item['quantity']);
            }

            $order->refresh()->load('products', 'returns');
            $isFullReturn = $order->products->every(function ($product) use ($order) {
                $orderedQty = $product->pivot->quantity;
                $returnedQty = $order->returns->where('product_id', $product->id)->sum('quantity');
                return $returnedQty >= $orderedQty;
            });

            $newProfit = 0;
            foreach ($order->products as $p) {
                $returnedQty = $order->returns->where('product_id', $p->id)->sum('quantity');
                $netQty = max(0, $p->pivot->quantity - $returnedQty);
                $newProfit += ($p->pivot->price - floatval($p->cost_price)) * $netQty;
            }
            $newProfit -= floatval($order->discount ?? 0);

            $order->update([
                'return_status' => $isFullReturn ? 'full' : 'partial',
                'profit'        => $newProfit,
            ]);

            if ($order->user_id && $totalRefund > 0) {
                $orderLabel = '#ORD-' . str_pad($order->id, 4, '0', STR_PAD_LEFT);
                \App\Models\CustomerTransaction::create([
                    'user_id'     => $order->user_id,
                    'order_id'    => $order->id,
                    'amount'      => -$totalRefund, // Negative for refund (reduces debt)
                    'description' => "استرجاع منتجات من الطلب {$orderLabel} - استرداد بقيمة " . number_format($totalRefund, 2) . ' ج.م',
                ]);
            }

            DB::commit();
            return response()->json([
                'success' => true,
                'message' => 'تم تسجيل المرتجع بنجاح. مبلغ الاسترداد: ' . number_format($totalRefund, 2) . ' ج.م',
                'order'   => $this->formatOrder($order->fresh(), true),
            ]);
        } catch (\Exception $e) {
            DB::rollBack();
            return response()->json(['success' => false, 'message' => $e->getMessage() ?: 'حدث خطأ أثناء تسجيل المرتجع.'], 422);
        }
    }

    public function apiStore(Request $request)
    {
        // Support mobile app multi-item checkout payload: { items: [{ product_id, quantity, unit_price }], notes: '...' }
        if ($request->has('items') && is_array($request->items)) {
            $request->validate([
                'items'              => 'required|array|min:1',
                'items.*.product_id' => 'required|exists:products,id',
                'items.*.quantity'   => 'required|numeric|min:0',
                'items.*.unit_price' => 'nullable|numeric|min:0',
                'items.*.is_offer'   => 'nullable|boolean',
                'notes'              => 'nullable|string|max:500',
            ]);

            // Determine customer ID (authenticated user or fallback to first customer / admin)
            $userId = $request->user() ? $request->user()->id : ($request->input('user_id') ?: User::where('role', 'customer')->value('id') ?: User::value('id'));

            DB::beginTransaction();
            try {
                $totalPrice = 0;
                $totalProfit = 0;
                $totalItemsCount = 0;
                $resolvedItems = [];

                // Determine if the requesting user is an admin/sub-admin (no limits apply)
                $requestingUser = $request->user();
                $isAdmin = $requestingUser && in_array(
                    strtolower($requestingUser->role ?? ''),
                    ['admin', 'sub_admin']
                );

                // Validate stock, limits, and resolve authoritative unit prices for all items
                foreach ($request->items as $item) {
                    $product = Product::where('id', $item['product_id'])->lockForUpdate()->firstOrFail();
                    if ($product->is_hidden) {
                        DB::rollBack();
                        return response()->json([
                            'success' => false,
                            'message' => "المنتج '{$product->name}' مخفي ولا يمكن طلبه"
                        ], 422);
                    }
                    $qty = floatval($item['quantity']);

                    $activeOffer = \App\Models\Offer::where('product_id', $product->id)
                        ->where('is_active', true)
                        ->where('expires_at', '>', now())
                        ->latest()
                        ->first();

                    $maxAllowed = $activeOffer && $activeOffer->offer_max_quantity !== null
                        ? $activeOffer->offer_max_quantity
                        : $product->max_app_order_quantity;

                    if (!$isAdmin && $maxAllowed !== null && $qty > $maxAllowed) {
                        DB::rollBack();
                        return response()->json([
                            'success' => false,
                            'message' => "الكمية المطلوبة من المنتج '{$product->name}' تتجاوز الأقصى المسموح ({$maxAllowed})"
                        ], 422);
                    }

                    if ($product->stock < $qty) {
                        DB::rollBack();
                        return response()->json([
                            'success' => false,
                            'message' => "الكمية المطلوبة من المنتج '{$product->name}' غير متوفرة بالمخزن، المتاح فقط {$product->stock}"
                        ], 422);
                    }

                    $basePrice = $isAdmin ? floatval($product->wholesale_price ?? $product->price) : $product->getEffectiveAppPrice();
                    $requestedUnitPrice = isset($item['unit_price']) ? floatval($item['unit_price']) : $basePrice;

                    if ($activeOffer) {
                        $unitPrice = floatval($activeOffer->offer_price);
                    } elseif ($requestedUnitPrice < $basePrice) {
                        $unitPrice = $basePrice;
                    } else {
                        $unitPrice = $requestedUnitPrice;
                    }

                    $lineTotal = $unitPrice * $qty;
                    $totalPrice += $lineTotal;
                    $totalProfit += ($unitPrice - floatval($product->cost_price)) * $qty;
                    $totalItemsCount += $qty;

                    $resolvedItems[] = [
                        'product'     => $product,
                        'quantity'    => $qty,
                        'unit_price'  => $unitPrice,
                        'total_price' => $lineTotal,
                    ];
                }

                // Enforce Region limits for app customers
                if (!$isAdmin && $requestingUser && $requestingUser->profile && $requestingUser->profile->region_id) {
                    $region = $requestingUser->profile->region;
                    if ($region) {
                        if ($region->min_order_total > 0 && $totalPrice < $region->min_order_total) {
                            DB::rollBack();
                            return response()->json([
                                'success' => false,
                                'message' => "الحد الأدنى لقيمة الطلب لمنطقتك ({$region->name}) هو {$region->min_order_total} ج.م"
                            ], 422);
                        }

                        if ($region->min_products_count > 0 && count($request->items) < $region->min_products_count) {
                            DB::rollBack();
                            return response()->json([
                                'success' => false,
                                'message' => "الحد الأدنى لعدد المنتجات لمنطقتك ({$region->name}) هو {$region->min_products_count} صنف"
                            ], 422);
                        }
                    }
                }

                $firstItem = $resolvedItems[0];

                // Fetch customer's current balance to record as previous_balance
                $previousBalance = CustomerTransaction::where('user_id', $userId)->sum('amount');

                $order = Order::create([
                    'user_id'          => $userId,
                    'product_id'       => $firstItem['product']->id,
                    'total_price'      => $totalPrice,
                    'status'           => 'pending',
                    'profit'           => $totalProfit,
                    'payment_type'     => 'آجل',
                    'paid_amount'      => 0,
                    'notes'            => $request->notes ?? 'طلب عبر تطبيق الموبايل',
                    'source'           => 'app',
                    'previous_balance' => $previousBalance,
                ]);

                foreach ($resolvedItems as $resolved) {
                    $product = $resolved['product'];
                    $qty = $resolved['quantity'];

                    DB::table('products_orders')->insert([
                        'order_id'    => $order->id,
                        'product_id'  => $product->id,
                        'quantity'    => $qty,
                        'price'       => $resolved['unit_price'],
                        'total_price' => $resolved['total_price'],
                        'created_at'  => now(),
                        'updated_at'  => now(),
                    ]);

                    // Deduct stock
                    $product->decrement('stock', $qty);
                    if ($product->stock <= 0) {
                        \App\Models\Product::where('id', $product->id)->update(['is_available_on_app' => false]);
                    }
                }

                // Record the order total as a debt (ديون) in customer transactions
                $orderLabel = '#ORD-' . str_pad($order->id, 4, '0', STR_PAD_LEFT);
                CustomerTransaction::create([
                    'user_id'     => $userId,
                    'order_id'    => $order->id,
                    'amount'      => $totalPrice, // positive = debt
                    'description' => "طلب عبر التطبيق {$orderLabel} - دين بقيمة " . number_format($totalPrice, 2) . ' ج.م',
                ]);

                DB::commit();
                return response()->json([
                    'success'  => true,
                    'message'  => 'تم تقديم طلبك بنجاح وسنقوم بالتواصل معك لتسليمه!',
                    'order_id' => $order->id,
                ]);
            } catch (\Exception $e) {
                DB::rollBack();
                Log::error("Failed to create mobile order: " . $e->getMessage());
                return response()->json(['success' => false, 'message' => 'حدث خطأ أثناء إنشاء الطلب: ' . $e->getMessage()], 500);
            }
        }

        // Single product fallback
        $request->validate([
            'user_id'     => 'required|exists:users,id',
            'product_id'  => 'required|exists:products,id',
            'total_price' => 'required|numeric|min:0',
        ]);

        DB::beginTransaction();
        try {
            $product = Product::findOrFail($request->product_id);
            $profit = floatval($request->total_price) - floatval($product->cost_price);

            $order = Order::create([
                'user_id'     => $request->user_id,
                'product_id'  => $request->product_id,
                'total_price' => $request->total_price,
                'status'      => 'pending',
                'profit'      => $profit,
            ]);

            DB::commit();
            return response()->json(['success' => true, 'message' => 'تم إنشاء الطلب بنجاح!', 'order' => $order]);
        } catch (\Exception $e) {
            DB::rollBack();
            return response()->json(['success' => false, 'message' => 'حدث خطأ أثناء إنشاء الطلب.'], 500);
        }
    }

    public function apiUpdate(Request $request, $id)
    {
        $request->validate([
            'status'     => 'sometimes|required|in:pending,confirmed,processing,shipped,delivered,completed,cancelled',
            'created_at' => 'sometimes|nullable|date',
        ]);

        if (!$request->has('status') && !$request->filled('created_at')) {
            return response()->json(['success' => false, 'message' => 'لا توجد بيانات للتحديث'], 422);
        }

        $order = Order::findOrFail($id);
        DB::beginTransaction();
        try {
            $updateFields = [];
            if ($request->has('status')) {
                $updateFields['status'] = $request->status;
            }
            if ($request->filled('created_at')) {
                $newDate = \Carbon\Carbon::parse($request->created_at);
                $updateFields['created_at'] = $newDate;
                DB::table('products_orders')
                    ->where('order_id', $order->id)
                    ->update(['created_at' => $newDate]);
                CustomerTransaction::where('order_id', $order->id)
                    ->update(['created_at' => $newDate]);
            }

            if (!empty($updateFields)) {
                $order->update($updateFields);
            }

            DB::commit();
            $order->load(['user.profile', 'products', 'returns']);
            return response()->json([
                'success' => true,
                'message' => 'تم تحديث الطلب بنجاح!',
                'order'   => $this->formatOrder($order, true),
            ]);
        } catch (\Exception $e) {
            DB::rollBack();
            return response()->json(['success' => false, 'message' => 'حدث خطأ أثناء تحديث الطلب.'], 500);
        }
    }

    public function apiDestroy($id)
    {
        $order = Order::findOrFail($id);
        try {
            $order->delete();
            return response()->json(['success' => true, 'message' => 'تم حذف الطلب بنجاح!']);
        } catch (\Exception $e) {
            return response()->json(['success' => false, 'message' => 'حدث خطأ أثناء حذف الطلب.'], 500);
        }
    }

    /**
     * Open an existing order in POS for re-editing / re-doing from scratch.
     * Parks existing POS cart items (if any) as a pending cart.
     * Restores stock and reverses customer transactions for this order.
     * Inserts the order items and customer into active carts table.
     * Deletes the original order.
     */
    public function apiEditInPos(Request $request, $id)
    {
        $userId = $request->user()?->id ?? auth()->id();
        if (!$userId) {
            return response()->json(['success' => false, 'message' => 'غير مصرح'], 401);
        }

        $order = Order::with(['products', 'returns', 'user'])->findOrFail($id);

        DB::beginTransaction();
        try {
            // 1. Check if the cashier currently has items in the active POS cart (carts table)
            $currentCartRows = Cart::where('user_id', $userId)->get();
            $itemsToPark = $currentCartRows->whereNotNull('product_id')->where('quantity', '>', 0);

            if ($itemsToPark->isNotEmpty()) {
                // Find existing customer or fallback to any customer
                $existingCustomerId = $currentCartRows->firstWhere('customer_id', '!=', null)?->customer_id;
                if (!$existingCustomerId) {
                    $existingCustomerId = User::where('role', 'customer')->value('id') ?? User::first()?->id;
                }

                $total = 0;
                $itemsCount = 0;
                foreach ($itemsToPark as $cItem) {
                    $total += floatval($cItem->price) * floatval($cItem->quantity);
                    $itemsCount += floatval($cItem->quantity);
                }

                $pendingCart = PendingCart::create([
                    'customer_id' => $existingCustomerId,
                    'total'       => round($total, 2),
                    'items_count' => intval(round($itemsCount)),
                ]);

                foreach ($itemsToPark as $cItem) {
                    PendingCartItem::create([
                        'pending_cart_id' => $pendingCart->id,
                        'product_id'      => $cItem->product_id,
                        'quantity'        => $cItem->quantity,
                        'price'           => $cItem->price,
                        'total_price'     => $cItem->price * $cItem->quantity,
                    ]);
                }
            }

            // Clear current working cart in database
            Cart::where('user_id', $userId)->delete();

            // 2. Prepare items from the order to be restored into POS
            $returnedMap = $order->returns->groupBy('product_id')->map(fn($r) => $r->sum('quantity'));
            $orderCustomerId = $order->user_id;
            $now = now();
            $cartInsertData = [];

            foreach ($order->products as $product) {
                $orderedQty = floatval($product->pivot->quantity);
                $returnedQty = floatval($returnedMap->get($product->id, 0));
                $netQty = max(0, $orderedQty - $returnedQty);

                if ($netQty > 0) {
                    // Restore stock back to the product inventory so it is available for re-selling/editing
                    Product::where('id', $product->id)->increment('stock', $netQty);

                    $unitPrice = floatval($product->pivot->price);
                    $cartInsertData[] = [
                        'user_id'     => $userId,
                        'customer_id' => $orderCustomerId,
                        'product_id'  => $product->id,
                        'quantity'    => $netQty,
                        'price'       => $unitPrice,
                        'total_price' => $netQty * $unitPrice,
                        'created_at'  => $now,
                        'updated_at'  => $now,
                    ];
                }
            }

            // If order had items, insert them into carts table; if no items, still retain customer
            if (!empty($cartInsertData)) {
                Cart::insert($cartInsertData);
            } elseif ($orderCustomerId) {
                Cart::create([
                    'user_id'     => $userId,
                    'customer_id' => $orderCustomerId,
                    'product_id'  => null,
                    'quantity'    => 0,
                    'price'       => 0,
                    'total_price' => 0,
                ]);
            }

            // 3. Remove customer transactions associated with this order so customer balance is restored
            CustomerTransaction::where('order_id', $order->id)->delete();

            // 4. Record original order attributes before delete to preserve ID & created_at
            $orderLabel = '#ORD-' . str_pad($order->id, 4, '0', STR_PAD_LEFT);
            $originalOrderId = $order->id;
            $originalCreatedAt = $order->created_at ? $order->created_at->toIso8601String() : null;

            $order->returns()->delete();
            $order->products()->detach();
            $order->delete();

            DB::commit();

            $redirectUrl = '/pos?editing_order=' . urlencode($orderLabel)
                . '&original_order_id=' . $originalOrderId
                . ($originalCreatedAt ? '&original_created_at=' . urlencode($originalCreatedAt) : '');

            return response()->json([
                'success'             => true,
                'message'             => "تم فتح الطلب {$orderLabel} في شاشة المبيعات للتعديل بنجاح",
                'redirect_url'        => $redirectUrl,
                'order_label'         => $orderLabel,
                'original_order_id'   => $originalOrderId,
                'original_created_at' => $originalCreatedAt,
            ]);
        } catch (\Exception $e) {
            DB::rollBack();
            Log::error("Failed to edit order {$id} in POS: " . $e->getMessage());
            return response()->json([
                'success' => false,
                'message' => 'حدث خطأ أثناء فتح الطلب في شاشة المبيعات: ' . $e->getMessage(),
            ], 500);
        }
    }

    /**
     * Cancel and fully return an order as if it never happened.
     * Restores stock to products inventory.
     * Reverses customer financial transactions.
     * Deletes the order completely.
     */
    public function apiFullReturn(Request $request, $id)
    {
        $userId = $request->user()?->id ?? auth()->id();
        if (!$userId) {
            return response()->json(['success' => false, 'message' => 'غير مصرح'], 401);
        }

        $order = Order::with(['products', 'returns', 'user'])->findOrFail($id);

        DB::beginTransaction();
        try {
            $returnedMap = $order->returns->groupBy('product_id')->map(fn($r) => $r->sum('quantity'));

            foreach ($order->products as $product) {
                $orderedQty = floatval($product->pivot->quantity);
                $returnedQty = floatval($returnedMap->get($product->id, 0));
                $netQty = max(0, $orderedQty - $returnedQty);

                if ($netQty > 0) {
                    Product::where('id', $product->id)->increment('stock', $netQty);
                }
            }

            // Remove all customer transactions for this order
            CustomerTransaction::where('order_id', $order->id)->delete();

            $orderLabel = '#ORD-' . str_pad($order->id, 4, '0', STR_PAD_LEFT);
            $order->returns()->delete();
            $order->products()->detach();
            $order->delete();

            DB::commit();

            return response()->json([
                'success' => true,
                'message' => "تم إرجاع الطلب {$orderLabel} بالكامل واستعادة الكميات للمخزن وضبط الحساب بنجاح.",
            ]);
        } catch (\Exception $e) {
            DB::rollBack();
            Log::error("Failed to fully return order {$id}: " . $e->getMessage());
            return response()->json([
                'success' => false,
                'message' => 'حدث خطأ أثناء إرجاع الطلب: ' . $e->getMessage(),
            ], 500);
        }
    }
}
