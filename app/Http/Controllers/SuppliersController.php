<?php

namespace App\Http\Controllers;

use Illuminate\Http\Request;
use App\Models\Supplier;
use App\Models\SupplierTransaction;
use App\Models\ReceivedOrder;
use App\Models\ReceivedOrderItem;
use App\Models\Product;
use Inertia\Inertia;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;
use Maatwebsite\Excel\Facades\Excel;
use App\Exports\SuppliersExport;

class SuppliersController extends Controller
{
    public static function getReportMeta(string $balanceType = 'all'): array
    {
        return match ($balanceType) {
            'owe' => [
                'type' => 'owe',
                'title' => 'تقرير الموردين اللي عليّ فلوس ليهم',
                'filename' => 'suppliers-owe-report.xlsx',
            ],
            'credit' => [
                'type' => 'credit',
                'title' => 'تقرير الموردين اللي ليّ فلوس عندهم',
                'filename' => 'suppliers-credit-report.xlsx',
            ],
            default => [
                'type' => 'all',
                'title' => 'تقرير كل الموردين',
                'filename' => 'suppliers-report.xlsx',
            ],
        };
    }

    public static function buildReportSuppliers(string $balanceType = 'all')
    {
        $balances = SupplierTransaction::selectRaw('supplier_id, SUM(amount) as total_balance')
            ->groupBy('supplier_id')
            ->pluck('total_balance', 'supplier_id');

        $suppliers = Supplier::orderBy('name')->get()->map(function ($supplier) use ($balances) {
            $supplier->balance = round(floatval($balances[$supplier->id] ?? 0), 2);
            return $supplier;
        });

        if ($balanceType === 'owe') {
            return $suppliers->filter(fn ($s) => $s->balance > 0)->sortByDesc('balance')->values();
        }

        if ($balanceType === 'credit') {
            return $suppliers->filter(fn ($s) => $s->balance < 0)->sortBy('balance')->values();
        }

        return $suppliers->values();
    }

    public function exportExcel(Request $request)
    {
        $balanceType = (string) $request->input('balance_type', 'all');
        $meta = self::getReportMeta($balanceType);

        return Excel::download(new SuppliersExport($meta['type']), $meta['filename']);
    }

    public function printView(Request $request)
    {
        $balanceType = (string) $request->input('balance_type', 'all');
        $meta = self::getReportMeta($balanceType);
        $suppliers = self::buildReportSuppliers($meta['type']);

        $totalOwed = round($suppliers->filter(fn ($s) => $s->balance > 0)->sum('balance'), 2);
        $totalCredit = round($suppliers->filter(fn ($s) => $s->balance < 0)->sum(fn ($s) => abs($s->balance)), 2);

        return view('print.suppliers', [
            'suppliers'   => $suppliers,
            'balanceType' => $meta['type'],
            'reportTitle' => $meta['title'],
            'totalOwed'   => $totalOwed,
            'totalCredit' => $totalCredit,
        ]);
    }
    public function index(Request $request)
    {
        $search = $request->input('search');

        $query = Supplier::withCount('receivedOrders')
            ->withSum('receivedOrders', 'total_price');

        if ($search) {
            $query->where(function ($q) use ($search) {
                $q->where('name', 'like', '%' . $search . '%')
                  ->orWhere('contact_name', 'like', '%' . $search . '%')
                  ->orWhere('phone', 'like', '%' . $search . '%');
            });
        }

        $paginator = $query->latest()->orderByDesc('id')->simplePaginate(15);

        $suppliers = collect($paginator->items())->map(fn($s) => [
            'id'                    => $s->id,
            'name'                  => $s->name,
            'contact_name'          => $s->contact_name ?? '—',
            'phone'                 => $s->phone ?? '—',
            'address'               => $s->address ?? '—',
            'received_orders_count' => $s->received_orders_count,
            'total_purchased'       => number_format($s->received_orders_sum_total_price ?? 0, 2),
        ]);

        $products = Product::visible()->select('id', 'name', 'stock', 'price', 'cost_price', 'unit')
            ->orderBy('name')
            ->get()
            ->map(fn($p) => [
                'id'         => $p->id,
                'name'       => $p->name,
                'stock'      => $p->stock,
                'unit'       => $p->unit ?? '',
                'price'      => floatval($p->price),
                'cost_price' => floatval($p->cost_price ?? 0),
            ]);

        return Inertia::render('suppliers/Index', [
            'suppliers' => [
                'data'         => $suppliers,
                'next_page'    => $paginator->hasMorePages() ? $paginator->currentPage() + 1 : null,
                'current_page' => $paginator->currentPage(),
            ],
            'products'  => $products,
            'filters'   => ['search' => $search],
        ]);
    }

    public function store(Request $request)
    {
        $data = $request->validate([
            'name'         => 'required|string|max:255',
            'contact_name' => 'nullable|string|max:255',
            'phone'        => 'nullable|string|max:50',
            'address'      => 'nullable|string|max:500',
        ]);

        Supplier::create($data);

        return back()->with('success', 'تم إضافة المورد بنجاح.');
    }

    public function update(Request $request, Supplier $supplier)
    {
        $data = $request->validate([
            'name'         => 'required|string|max:255',
            'contact_name' => 'nullable|string|max:255',
            'phone'        => 'nullable|string|max:50',
            'address'      => 'nullable|string|max:500',
        ]);

        $supplier->update($data);

        return back()->with('success', 'تم تحديث بيانات المورد.');
    }

    public function destroy(Supplier $supplier)
    {
        if ($supplier->receivedOrders()->exists()) {
            return back()->with('error', 'لا يمكن حذف هذا المورد لأنه يملك طلبات استلام مسجلة!');
        }

        $supplier->delete();
        return back()->with('success', 'تم حذف المورد.');
    }

    // ── Received Orders ──────────────────────────────────────────────────────

    public function supplierOrdersPage(Request $request, Supplier $supplier)
    {
        $paginator = $supplier->receivedOrders()
            ->with('items.product')
            ->latest()
            ->orderByDesc('id')
            ->simplePaginate(15);

        $orders = collect($paginator->items())->map(fn($o) => [
            'id'           => $o->id,
            'total_price'  => floatval($o->total_price),
            'notes'        => $o->notes,
            'payment_type' => $o->payment_type ?? 'cash',
            'created_at'   => $o->created_at->translatedFormat('d M Y'),
            'created_at_input' => $o->created_at ? $o->created_at->format('Y-m-d\TH:i') : null,
            'items'        => $o->items->map(fn($item) => [
                'id'           => $item->id,
                'product_id'   => $item->product_id,
                'product_name' => $item->product->name ?? '—',
                'quantity'     => $item->quantity,
                'price'        => floatval($item->price),
                'total_price'  => floatval($item->total_price),
            ]),
        ]);

        $stats = $this->buildSupplierStats($supplier->id);

        return \Inertia\Inertia::render('suppliers/SupplierOrders', [
            'supplier' => [
                'id'           => $supplier->id,
                'name'         => $supplier->name,
                'contact_name' => $supplier->contact_name ?? '—',
                'phone'        => $supplier->phone ?? '—',
                'address'      => $supplier->address ?? '—',
            ],
            'orders' => [
                'data'         => $orders,
                'next_page'    => $paginator->hasMorePages() ? $paginator->currentPage() + 1 : null,
                'current_page' => $paginator->currentPage(),
            ],
            'stats' => $stats,
        ]);
    }

    /** AJAX: Return stats for a custom date range for a specific supplier. */
    public function supplierStatsRange(Request $request, Supplier $supplier)
    {
        $request->validate([
            'from' => 'required|date',
            'to'   => 'required|date|after_or_equal:from',
        ]);
        return response()->json($this->buildSupplierStats($supplier->id, $request->from, $request->to));
    }

    /** Build today / month / total / (optional) range stats for one supplier. */
    private function buildSupplierStats(int $id, $from = null, $to = null): array
    {
        $fmt = fn($v) => number_format((float)$v, 2) . ' ج.م';

        $spentQ = fn($s, $e) => (float) \App\Models\ReceivedOrder::where('supplier_id', $id)
            ->whereBetween('created_at', [\Carbon\Carbon::parse($s)->startOfDay(), \Carbon\Carbon::parse($e)->endOfDay()])
            ->sum('total_price');

        $ordersQ = fn($s, $e) => \App\Models\ReceivedOrder::where('supplier_id', $id)
            ->whereBetween('created_at', [\Carbon\Carbon::parse($s)->startOfDay(), \Carbon\Carbon::parse($e)->endOfDay()])
            ->count();

        $itemsQ = fn($s, $e) => (int) DB::table('received_order_items')
            ->join('received_orders', 'received_orders.id', '=', 'received_order_items.received_order_id')
            ->where('received_orders.supplier_id', $id)
            ->whereBetween('received_orders.created_at', [\Carbon\Carbon::parse($s)->startOfDay(), \Carbon\Carbon::parse($e)->endOfDay()])
            ->sum('received_order_items.quantity');

        $totalOrders   = \App\Models\ReceivedOrder::where('supplier_id', $id)->count();
        $totalSpent    = \App\Models\ReceivedOrder::where('supplier_id', $id)->sum('total_price');
        $totalItems    = (int) DB::table('received_order_items')
            ->join('received_orders', 'received_orders.id', '=', 'received_order_items.received_order_id')
            ->where('received_orders.supplier_id', $id)
            ->sum('received_order_items.quantity');
        $avgOrderValue = $totalOrders > 0 ? $totalSpent / $totalOrders : 0;

        $result = [
            'total' => [
                'orders_count'    => $totalOrders,
                'total_spent'     => $fmt($totalSpent),
                'total_items'     => $totalItems,
                'avg_order_value' => $fmt($avgOrderValue),
            ],
            'today' => [
                'spent'  => $fmt($spentQ(today(), today())),
                'orders' => $ordersQ(today(), today()),
                'items'  => $itemsQ(today(), today()),
            ],
            'month' => [
                'spent'  => $fmt($spentQ(now()->startOfMonth(), now()->endOfMonth())),
                'orders' => $ordersQ(now()->startOfMonth(), now()->endOfMonth()),
                'items'  => $itemsQ(now()->startOfMonth(), now()->endOfMonth()),
            ],
        ];

        if ($from && $to) {
            $result['range'] = [
                'spent'  => $fmt($spentQ($from, $to)),
                'orders' => $ordersQ($from, $to),
                'items'  => $itemsQ($from, $to),
                'from'   => $from,
                'to'     => $to,
            ];
        }

        return $result;
    }

    public function receivePage(Request $request, ?Supplier $supplier = null)
    {
        if (!$supplier && $request->has('supplier_id')) {
            $supplier = Supplier::find($request->input('supplier_id'));
        }

        $suppliers = Supplier::orderBy('name')->get()->map(fn($s) => [
            'id'           => $s->id,
            'name'         => $s->name,
            'contact_name' => $s->contact_name ?? '—',
            'phone'        => $s->phone ?? '—',
            'address'      => $s->address ?? '—',
            'balance'      => floatval($s->balance ?? 0),
        ]);

        $products = Product::visible()->select('id', 'name', 'stock', 'price', 'cost_price', 'unit')
            ->orderBy('name')
            ->get()
            ->map(fn($p) => [
                'id'         => $p->id,
                'name'       => $p->name,
                'stock'      => $p->stock,
                'unit'       => $p->unit ?? '',
                'price'      => floatval($p->price),
                'cost_price' => floatval($p->cost_price ?? 0),
            ]);

        return Inertia::render('suppliers/ReceiveOrder', [
            'selectedSupplier' => $supplier ? [
                'id'           => $supplier->id,
                'name'         => $supplier->name,
                'contact_name' => $supplier->contact_name ?? '—',
                'phone'        => $supplier->phone ?? '—',
                'address'      => $supplier->address ?? '—',
                'balance'      => floatval($supplier->balance ?? 0),
            ] : null,
            'suppliers' => $suppliers,
            'products'  => $products,
        ]);
    }

    public function receivedOrders(Supplier $supplier)
    {
        $orders = $supplier->receivedOrders()
            ->with('items.product')
            ->latest()
            ->get()
            ->map(fn($o) => [
                'id'           => $o->id,
                'total_price'  => floatval($o->total_price),
                'notes'        => $o->notes,
                'payment_type' => $o->payment_type ?? 'cash',
                'created_at'   => $o->created_at->translatedFormat('d M Y'),
                'items'        => $o->items->map(fn($item) => [
                    'id'           => $item->id,
                    'product_id'   => $item->product_id,
                    'product_name' => $item->product->name ?? '—',
                    'quantity'     => $item->quantity,
                    'price'        => floatval($item->price),
                    'total_price'  => floatval($item->total_price),
                ]),
            ]);

        return response()->json(['orders' => $orders]);
    }

    public function storeReceivedOrder(Request $request, Supplier $supplier)
    {
        $data = $request->validate([
            'notes'              => 'nullable|string',
            'payment_type'       => 'required|in:cash,credit',
            'items'              => 'required|array|min:1',
            'items.*.product_id' => 'required|exists:products,id',
            'items.*.quantity'   => 'required|numeric|min:0',
            'items.*.price'      => 'required|numeric|min:0',
        ]);

        DB::beginTransaction();
        try {
            $totalPrice = 0;
            foreach ($data['items'] as $item) {
                $totalPrice += $item['quantity'] * $item['price'];
            }

            $order = ReceivedOrder::create([
                'supplier_id'  => $supplier->id,
                'total_price'  => $totalPrice,
                'notes'        => $data['notes'] ?? null,
                'payment_type' => $data['payment_type'],
            ]);

            foreach ($data['items'] as $item) {
                ReceivedOrderItem::create([
                    'received_order_id' => $order->id,
                    'product_id'        => $item['product_id'],
                    'quantity'          => $item['quantity'],
                    'price'             => $item['price'],
                    'total_price'       => $item['quantity'] * $item['price'],
                ]);

                $product = Product::find($item['product_id']);
                if (!$product || $product->is_hidden) {
                    throw new \RuntimeException('لا يمكن توريد منتج مخفي');
                }
                $product->increment('stock', $item['quantity']);
                
                $updateData = ['cost_price' => $item['price']];
                if ($product->stock > 0 && !$product->is_available_on_app) {
                    $updateData['is_available_on_app'] = true;
                }
                
                $product->update($updateData);
                if ($product->price < $item['price']) {
                    $product->update(['price' => $item['price']]);
                }
            }

            // If credit (آجل) => create a supplier transaction (debt owed)
            if ($data['payment_type'] === 'credit') {
                SupplierTransaction::create([
                    'supplier_id'       => $supplier->id,
                    'received_order_id' => $order->id,
                    'amount'            => $totalPrice,
                    'description'       => 'فاتورة شراء آجل #' . $order->id,
                ]);
            }

            DB::commit();
            return back()->with('success', 'تم تسجيل الطلب الوارد وتحديث المخزون بنجاح.');
        } catch (\Exception $e) {
            DB::rollBack();
            return back()->withErrors(['error' => 'حدث خطأ أثناء تسجيل الطلب: ' . $e->getMessage()]);
        }
    }

    // ── Supplier Accounts (حسابات الموردين) ──────────────────────────────────

    public function accountsIndex(Request $request)
    {
        $search = $request->input('search');

        $balances = SupplierTransaction::selectRaw('supplier_id, SUM(amount) as balance')
            ->groupBy('supplier_id')
            ->get();

        $totalOwed = 0; // total I owe to suppliers
        $totalPaid = 0; // total I have paid
        $suppliersWithDebt = 0;

        foreach ($balances as $b) {
            $bal = floatval($b->balance);
            if ($bal > 0) {
                $totalOwed += $bal;
                $suppliersWithDebt++;
            } elseif ($bal < 0) {
                $totalPaid += abs($bal);
            }
        }

        $globalStats = [
            'total_suppliers'       => Supplier::count(),
            'total_owed'            => round($totalOwed, 2),
            'total_paid'            => round($totalPaid, 2),
            'suppliers_with_debt'   => $suppliersWithDebt,
        ];

        // Suppliers with debts (ordered by balance desc)
        $suppliersWithDebtList = Supplier::with('transactions')
            ->get()
            ->map(function ($s) {
                $balance = $s->transactions->sum('amount');
                return [
                    'id'      => $s->id,
                    'name'    => $s->name,
                    'phone'   => $s->phone ?? '—',
                    'balance' => round($balance, 2),
                ];
            })
            ->filter(fn($s) => $s['balance'] > 0)
            ->sortByDesc('balance')
            ->values()
            ->take(5);

        // Paginated list
        $query = Supplier::select('suppliers.*')
            ->with(['transactions'])
            ->addSelect([
                'abs_balance' => SupplierTransaction::selectRaw('ABS(COALESCE(SUM(amount), 0))')
                    ->whereColumn('supplier_id', 'suppliers.id')
            ]);

        if ($search) {
            $query->where(function ($q) use ($search) {
                $q->where('name', 'like', '%' . $search . '%')
                  ->orWhere('phone', 'like', '%' . $search . '%')
                  ->orWhere('contact_name', 'like', '%' . $search . '%');
            });
        }

        $paginator = $query->orderByDesc('suppliers.updated_at')->orderByDesc('suppliers.id')->simplePaginate(20);

        $suppliers = collect($paginator->items())->map(function ($s) {
            $balance = $s->transactions->sum('amount');
            return [
                'id'           => $s->id,
                'name'         => $s->name,
                'phone'        => $s->phone ?? '—',
                'contact_name' => $s->contact_name ?? '—',
                'balance'      => round($balance, 2),
            ];
        });

        return Inertia::render('suppliers/SupplierAccounts', [
            'suppliers' => [
                'data'         => $suppliers,
                'next_page'    => $paginator->hasMorePages() ? $paginator->currentPage() + 1 : null,
                'current_page' => $paginator->currentPage(),
            ],
            'globalStats'           => $globalStats,
            'suppliersWithDebtList' => $suppliersWithDebtList,
            'filters'               => ['search' => $search],
        ]);
    }

    public function accountDetails(Request $request, Supplier $supplier)
    {
        $paginator = SupplierTransaction::where('supplier_id', $supplier->id)
            ->with('receivedOrder')
            ->latest()
            ->orderByDesc('id')
            ->simplePaginate(20);

        $transactions = collect($paginator->items())->map(function ($t) {
            return [
                'id'                => $t->id,
                'amount'            => round(floatval($t->amount), 2),
                'description'       => $t->description ?? '',
                'received_order_id' => $t->received_order_id,
                'date'              => $t->created_at ? $t->created_at->locale('ar')->translatedFormat('j F Y g:i a') : '—',
            ];
        });

        $aggregates = SupplierTransaction::where('supplier_id', $supplier->id)
            ->selectRaw('
                SUM(CASE WHEN amount > 0 THEN amount ELSE 0 END) as total_debts,
                SUM(CASE WHEN amount < 0 THEN ABS(amount) ELSE 0 END) as total_payments
            ')->first();

        $totalDebts    = floatval($aggregates->total_debts ?? 0);
        $totalPayments = floatval($aggregates->total_payments ?? 0);
        $balance       = $totalDebts - $totalPayments;

        return Inertia::render('suppliers/SupplierAccountDetails', [
            'supplier' => [
                'id'           => $supplier->id,
                'name'         => $supplier->name,
                'phone'        => $supplier->phone ?? '—',
                'contact_name' => $supplier->contact_name ?? '—',
                'address'      => $supplier->address ?? '—',
            ],
            'transactions' => [
                'data'         => $transactions,
                'next_page'    => $paginator->hasMorePages() ? $paginator->currentPage() + 1 : null,
                'current_page' => $paginator->currentPage(),
            ],
            'balance'        => round($balance, 2),
            'total_debts'    => round($totalDebts, 2),
            'total_payments' => round($totalPayments, 2),
        ]);
    }

    public function addTransaction(Request $request, Supplier $supplier)
    {
        $request->validate([
            'amount'      => 'required|numeric|not_in:0',
            'description' => 'nullable|string|max:500',
        ]);

        try {
            $isPayment = floatval($request->amount) < 0;

            SupplierTransaction::create([
                'supplier_id'       => $supplier->id,
                'received_order_id' => null,
                'amount'            => $request->amount,
                'description'       => $request->description ?? ($isPayment ? 'سداد يدوي للمورد' : 'إضافة مبلغ يدوي'),
            ]);

            $absAmount = abs($request->amount);
            $label = $isPayment ? 'سداد' : 'إضافة مبلغ';

            session()->flash('success', "تم تسجيل {$label} بقيمة " . number_format($absAmount, 2) . " ج.م بنجاح");
        } catch (\Exception $e) {
            Log::error("Failed to add transaction for supplier {$supplier->id}: " . $e->getMessage());
            session()->flash('error', 'حدث خطأ أثناء تسجيل المعاملة');
        }

        return redirect()->route('suppliers.account', $supplier->id);
    }

    public function apiIndex(Request $request)
    {
        $search = $request->input('search');
        $query = Supplier::withCount('receivedOrders');

        if ($search) {
            $query->where(function ($q) use ($search) {
                $q->where('name', 'like', '%' . $search . '%')
                  ->orWhere('contact_name', 'like', '%' . $search . '%')
                  ->orWhere('phone', 'like', '%' . $search . '%');
            });
        }

        $paginator = $query->latest()->orderByDesc('id')->simplePaginate(15);
        $suppliers = collect($paginator->items())->map(fn($s) => [
            'id'                   => $s->id,
            'name'                 => $s->name,
            'contact_name'         => $s->contact_name ?? '—',
            'phone'                => $s->phone ?? '—',
            'address'              => $s->address ?? '—',
            'received_orders_count'=> $s->received_orders_count,
            'date'                 => $s->created_at ? $s->created_at->translatedFormat('F Y') : '—',
        ]);

        return response()->json([
            'suppliers' => [
                'data'         => $suppliers,
                'next_page'    => $paginator->hasMorePages() ? $paginator->currentPage() + 1 : null,
                'current_page' => $paginator->currentPage(),
            ],
            'filters' => ['search' => $search],
        ]);
    }

    public function apiStore(Request $request)
    {
        $request->validate([
            'name'         => 'required|string|max:255',
            'contact_name' => 'nullable|string|max:255',
            'phone'        => 'nullable|string|max:20',
            'address'      => 'nullable|string|max:255',
        ]);

        $supplier = Supplier::create([
            'name'         => $request->name,
            'contact_name' => $request->contact_name,
            'phone'        => $request->phone,
            'address'      => $request->address,
        ]);

        return response()->json(['success' => true, 'message' => 'تم إضافة المورد بنجاح!', 'supplier' => $supplier]);
    }

    public function apiUpdate(Request $request, Supplier $supplier)
    {
        $request->validate([
            'name'         => 'required|string|max:255',
            'contact_name' => 'nullable|string|max:255',
            'phone'        => 'nullable|string|max:20',
            'address'      => 'nullable|string|max:255',
        ]);

        $supplier->update([
            'name'         => $request->name,
            'contact_name' => $request->contact_name,
            'phone'        => $request->phone,
            'address'      => $request->address,
        ]);

        return response()->json(['success' => true, 'message' => 'تم تحديث بيانات المورد بنجاح!']);
    }

    public function apiDestroy(Supplier $supplier)
    {
        if ($supplier->receivedOrders()->exists()) {
            return response()->json(['success' => false, 'message' => 'لا يمكن حذف المورد لأنه مرتبط بطلبات استلام مسجلة!'], 422);
        }

        try {
            $supplier->delete();
            return response()->json(['success' => true, 'message' => 'تم حذف المورد بنجاح!']);
        } catch (\Exception $e) {
            return response()->json(['success' => false, 'message' => 'حدث خطأ أثناء حذف المورد.'], 500);
        }
    }

    public function apiSupplierOrdersPage(Request $request, Supplier $supplier)
    {
        $paginator = $supplier->receivedOrders()
            ->with('items.product')
            ->latest()
            ->orderByDesc('id')
            ->simplePaginate(15);

        $orders = collect($paginator->items())->map(fn($o) => [
            'id'           => $o->id,
            'total_price'  => floatval($o->total_price),
            'notes'        => $o->notes,
            'payment_type' => $o->payment_type ?? 'cash',
            'created_at'   => $o->created_at->translatedFormat('d M Y'),
            'created_at_input' => $o->created_at ? $o->created_at->format('Y-m-d\TH:i') : null,
            'items'        => $o->items->map(fn($item) => [
                'id'           => $item->id,
                'product_id'   => $item->product_id,
                'product_name' => $item->product->name ?? '—',
                'quantity'     => $item->quantity,
                'price'        => floatval($item->price),
                'total_price'  => floatval($item->total_price),
            ]),
        ]);

        $stats = $this->buildSupplierStats($supplier->id);

        return response()->json([
            'supplier' => [
                'id'           => $supplier->id,
                'name'         => $supplier->name,
                'contact_name' => $supplier->contact_name ?? '—',
                'phone'        => $supplier->phone ?? '—',
                'address'      => $supplier->address ?? '—',
            ],
            'orders' => [
                'data'         => $orders,
                'next_page'    => $paginator->hasMorePages() ? $paginator->currentPage() + 1 : null,
                'current_page' => $paginator->currentPage(),
            ],
            'stats' => $stats,
        ]);
    }

    public function apiSupplierStatsRange(Request $request, Supplier $supplier)
    {
        $request->validate([
            'from' => 'required|date',
            'to'   => 'required|date|after_or_equal:from',
        ]);
        return response()->json($this->buildSupplierStats($supplier->id, $request->from, $request->to));
    }

    public function apiReceivedOrders(Supplier $supplier)
    {
        return $this->receivedOrders($supplier);
    }

    public function apiStoreReceivedOrder(Request $request, Supplier $supplier)
    {
        $data = $request->validate([
            'notes'              => 'nullable|string',
            'payment_type'       => 'required|in:cash,credit',
            'created_at'         => 'nullable|date',
            'items'              => 'required|array|min:1',
            'items.*.product_id' => 'required|exists:products,id',
            'items.*.quantity'   => 'required|numeric|min:0',
            'items.*.price'      => 'required|numeric|min:0',
        ]);

        DB::beginTransaction();
        try {
            $totalPrice = 0;
            foreach ($data['items'] as $item) {
                $totalPrice += $item['quantity'] * $item['price'];
            }

            $orderDate = !empty($data['created_at'])
                ? \Carbon\Carbon::parse($data['created_at'])
                : now();

            $order = ReceivedOrder::create([
                'supplier_id'  => $supplier->id,
                'total_price'  => $totalPrice,
                'notes'        => $data['notes'] ?? null,
                'payment_type' => $data['payment_type'],
                'created_at'   => $orderDate,
            ]);

            foreach ($data['items'] as $item) {
                ReceivedOrderItem::create([
                    'received_order_id' => $order->id,
                    'product_id'        => $item['product_id'],
                    'quantity'          => $item['quantity'],
                    'price'             => $item['price'],
                    'total_price'       => $item['quantity'] * $item['price'],
                    'created_at'        => $orderDate,
                ]);

                $product = Product::find($item['product_id']);
                if (!$product || $product->is_hidden) {
                    throw new \RuntimeException('لا يمكن توريد منتج مخفي');
                }
                $product->increment('stock', $item['quantity']);

                $updateData = ['cost_price' => $item['price']];
                if ($product->stock > 0 && !$product->is_available_on_app) {
                    $updateData['is_available_on_app'] = true;
                }
                
                $product->update($updateData);
                if ($product->price < $item['price']) {
                    $product->update(['price' => $item['price']]);
                }
            }

            if ($data['payment_type'] === 'credit') {
                SupplierTransaction::create([
                    'supplier_id'       => $supplier->id,
                    'received_order_id' => $order->id,
                    'amount'            => $totalPrice,
                    'description'       => 'فاتورة شراء آجل #' . $order->id,
                    'created_at'        => $orderDate,
                ]);
            }

            DB::commit();
            return response()->json([
                'success' => true,
                'message' => 'تم تسجيل الشحنة الواردة بنجاح وتحديث مخزون المنتجات!',
                'order'   => $order,
            ]);
        } catch (\Exception $e) {
            DB::rollBack();
            return response()->json([
                'success' => false,
                'message' => 'حدث خطأ أثناء تسجيل الشحنة الواردة: ' . $e->getMessage(),
            ], 500);
        }
    }

    public function apiAccountsIndex(Request $request)
    {
        $search = $request->input('search');

        $balances = SupplierTransaction::selectRaw('supplier_id, SUM(amount) as balance')
            ->groupBy('supplier_id')
            ->get();

        $totalOwed = 0;
        $totalPaid = 0;
        $suppliersWithDebt = 0;

        foreach ($balances as $b) {
            $bal = floatval($b->balance);
            if ($bal > 0) {
                $totalOwed += $bal;
                $suppliersWithDebt++;
            } elseif ($bal < 0) {
                $totalPaid += abs($bal);
            }
        }

        $globalStats = [
            'total_suppliers'       => Supplier::count(),
            'total_owed'            => round($totalOwed, 2),
            'total_paid'            => round($totalPaid, 2),
            'suppliers_with_debt'   => $suppliersWithDebt,
        ];

        $suppliersWithDebtList = Supplier::with('transactions')
            ->get()
            ->map(function ($s) {
                $balance = $s->transactions->sum('amount');
                return [
                    'id'      => $s->id,
                    'name'    => $s->name,
                    'phone'   => $s->phone ?? '—',
                    'balance' => round($balance, 2),
                ];
            })
            ->filter(fn($s) => $s['balance'] > 0)
            ->sortByDesc('balance')
            ->values()
            ->take(5);

        $query = Supplier::select('suppliers.*')
            ->with(['transactions'])
            ->addSelect([
                'abs_balance' => SupplierTransaction::selectRaw('ABS(COALESCE(SUM(amount), 0))')
                    ->whereColumn('supplier_id', 'suppliers.id')
            ]);

        if ($search) {
            $query->where(function ($q) use ($search) {
                $q->where('name', 'like', '%' . $search . '%')
                  ->orWhere('phone', 'like', '%' . $search . '%')
                  ->orWhere('contact_name', 'like', '%' . $search . '%');
            });
        }

        $paginator = $query->orderByDesc('suppliers.updated_at')->orderByDesc('suppliers.id')->simplePaginate(20);

        $suppliers = collect($paginator->items())->map(function ($s) {
            $balance = floatval($s->transactions->sum('amount'));
            return [
                'id'           => $s->id,
                'name'         => $s->name,
                'phone'        => $s->phone ?? '—',
                'contact_name' => $s->contact_name ?? '—',
                'balance'      => round($balance, 2),
            ];
        });

        return response()->json([
            'suppliers' => [
                'data'         => $suppliers,
                'next_page'    => $paginator->hasMorePages() ? $paginator->currentPage() + 1 : null,
                'current_page' => $paginator->currentPage(),
            ],
            'globalStats'           => $globalStats,
            'suppliersWithDebtList' => $suppliersWithDebtList,
            'filters'               => ['search' => $search],
        ]);
    }

    public function apiAccountDetails(Request $request, Supplier $supplier)
    {
        $paginator = SupplierTransaction::where('supplier_id', $supplier->id)
            ->latest()
            ->orderByDesc('id')
            ->simplePaginate(20);

        $transactions = collect($paginator->items())->map(function ($t) {
            return [
                'id'                => $t->id,
                'amount'            => round(floatval($t->amount), 2),
                'description'       => $t->description ?? '',
                'received_order_id' => $t->received_order_id,
                'date'              => $t->created_at ? $t->created_at->locale('ar')->translatedFormat('j F Y g:i a') : '—',
            ];
        });

        $aggregates = SupplierTransaction::where('supplier_id', $supplier->id)
            ->selectRaw('
                SUM(CASE WHEN amount > 0 THEN amount ELSE 0 END) as total_debts,
                SUM(CASE WHEN amount < 0 THEN ABS(amount) ELSE 0 END) as total_payments
            ')->first();

        $totalDebts    = floatval($aggregates->total_debts ?? 0);
        $totalPayments = floatval($aggregates->total_payments ?? 0);
        $balance       = $totalDebts - $totalPayments;

        return response()->json([
            'supplier' => [
                'id'           => $supplier->id,
                'name'         => $supplier->name,
                'phone'        => $supplier->phone ?? '—',
                'contact_name' => $supplier->contact_name ?? '—',
                'address'      => $supplier->address ?? '—',
            ],
            'transactions' => [
                'data'         => $transactions,
                'next_page'    => $paginator->hasMorePages() ? $paginator->currentPage() + 1 : null,
                'current_page' => $paginator->currentPage(),
            ],
            'balance'        => round($balance, 2),
            'total_debts'    => round($totalDebts, 2),
            'total_payments' => round($totalPayments, 2),
        ]);
    }

    public function apiAddTransaction(Request $request, Supplier $supplier)
    {
        $request->validate([
            'amount'      => 'required|numeric|not_in:0',
            'description' => 'nullable|string|max:500',
        ]);

        try {
            $isPayment = floatval($request->amount) < 0;

            SupplierTransaction::create([
                'supplier_id'       => $supplier->id,
                'received_order_id' => null,
                'amount'            => $request->amount,
                'description'       => $request->description ?? ($isPayment ? 'سداد يدوي للمورد' : 'إضافة مبلغ يدوي'),
            ]);

            $absAmount = abs($request->amount);
            $label = $isPayment ? 'سداد' : 'إضافة مبلغ';

            return response()->json([
                'success' => true,
                'message' => "تم تسجيل {$label} بقيمة " . number_format($absAmount, 2) . " ج.م بنجاح",
            ]);
        } catch (\Exception $e) {
            return response()->json(['success' => false, 'message' => 'حدث خطأ أثناء تسجيل المعاملة'], 500);
        }
    }

    /**
     * Format a ReceivedOrder consistently for the all-supplier-orders index, details modal, and print view.
     */
    private function formatReceivedOrder(ReceivedOrder $order, bool $withProducts = true): array
    {
        $paymentTypeRaw = $order->payment_type ?? 'cash';
        $paymentLabel = $paymentTypeRaw === 'credit' ? 'آجل' : 'كاش';

        $base = [
            'id'               => '#SUP-' . str_pad($order->id, 4, '0', STR_PAD_LEFT),
            'raw_id'           => $order->id,
            'supplier_id'      => $order->supplier_id,
            'supplier'         => $order->supplier?->name ?? 'مورد غير معروف',
            'supplier_phone'   => $order->supplier?->phone ?? '',
            'supplier_address' => $order->supplier?->address ?? '',
            'supplier_contact' => $order->supplier?->contact_name ?? '',
            'items'            => $order->items->count(),
            'total'            => number_format(floatval($order->total_price), 2) . ' ج.م',
            'total_amount'     => floatval($order->total_price),
            'payment_type'     => $paymentLabel,
            'payment_type_raw' => $paymentTypeRaw,
            'paid_amount'      => $paymentTypeRaw === 'credit' ? 0.0 : floatval($order->total_price),
            'date'             => $order->created_at ? $order->created_at->locale('ar')->translatedFormat('j F Y g:i a') : '—',
            'created_at_input' => $order->created_at ? $order->created_at->format('Y-m-d\TH:i') : null,
            'notes'            => $order->notes ?? '',
        ];

        if ($withProducts) {
            $base['products'] = $order->items->map(function ($item) {
                $product = $item->product;
                $media = $product ? $product->getFirstMedia('products') : null;
                $imageUrl = $media ? route('app-storage.show', ['id' => $media->id, 'filename' => $media->file_name]) : null;

                return [
                    'id'          => $item->product_id,
                    'item_id'     => $item->id,
                    'name'        => $product?->name ?? 'منتج محذوف',
                    'unit'        => $product?->unit ?? '',
                    'image_url'   => $imageUrl,
                    'quantity'    => floatval($item->quantity),
                    'price'       => floatval($item->price),
                    'total_price' => floatval($item->total_price),
                ];
            })->values()->toArray();
        }

        return $base;
    }

    /**
     * API: Paginated list of all supplier received orders across all suppliers.
     */
    public function apiAllOrdersIndex(Request $request)
    {
        $search = trim((string) $request->input('search', ''));
        $paymentType = $request->input('payment_type', 'all');
        $supplierId = $request->input('supplier_id', 'all');

        $query = ReceivedOrder::with(['supplier', 'items.product.media'])
            ->latest()
            ->orderByDesc('id');

        if ($paymentType && $paymentType !== 'all' && in_array($paymentType, ['cash', 'credit'], true)) {
            $query->where('payment_type', $paymentType);
        }

        if ($supplierId && $supplierId !== 'all') {
            $query->where('supplier_id', intval($supplierId));
        }

        if ($search !== '') {
            $numericSearch = ltrim(preg_replace('/^#?(SUP-)?/i', '', $search), '0');
            $query->where(function ($q) use ($search, $numericSearch) {
                $q->where('id', 'like', '%' . $search . '%')
                  ->orWhere('notes', 'like', '%' . $search . '%')
                  ->orWhereHas('supplier', function ($sq) use ($search) {
                      $sq->where('name', 'like', '%' . $search . '%')
                         ->orWhere('phone', 'like', '%' . $search . '%');
                  })
                  ->orWhereHas('items.product', function ($pq) use ($search) {
                      $pq->where('name', 'like', '%' . $search . '%');
                  });

                if ($numericSearch !== '' && ctype_digit($numericSearch)) {
                    $q->orWhere('id', intval($numericSearch));
                }
            });
        }

        $paginator = $query->simplePaginate(15);
        $orders = collect($paginator->items())->map(fn ($o) => $this->formatReceivedOrder($o, true));

        $suppliers = Supplier::orderBy('name')->get(['id', 'name']);

        return response()->json([
            'orders' => [
                'data'         => $orders,
                'next_page'    => $paginator->hasMorePages() ? $paginator->currentPage() + 1 : null,
                'current_page' => $paginator->currentPage(),
            ],
            'suppliers' => $suppliers,
        ]);
    }

    /**
     * API: Full details for a single supplier received order.
     */
    public function apiAllOrderShow($id)
    {
        $order = ReceivedOrder::with(['supplier', 'items.product.media'])->findOrFail($id);

        return response()->json([
            'order' => $this->formatReceivedOrder($order, true),
        ]);
    }

    /**
     * API: Update a supplier received order and atomically re-sync stock & supplier transactions.
     */
    public function apiUpdateReceivedOrder(Request $request, $id)
    {
        $data = $request->validate([
            'supplier_id'        => 'required|exists:suppliers,id',
            'notes'              => 'nullable|string|max:1000',
            'payment_type'       => 'required|in:cash,credit',
            'created_at'         => 'nullable|date',
            'items'              => 'required|array|min:1',
            'items.*.product_id' => 'required|exists:products,id',
            'items.*.quantity'   => 'required|numeric|gt:0',
            'items.*.price'      => 'required|numeric|min:0',
        ]);

        DB::beginTransaction();
        try {
            $order = ReceivedOrder::with('items')->lockForUpdate()->findOrFail($id);
            $orderDate = !empty($data['created_at'])
                ? \Carbon\Carbon::parse($data['created_at'])
                : ($order->created_at ?? now());

            // Reverse previous stock additions
            foreach ($order->items as $oldItem) {
                $oldProduct = Product::where('id', $oldItem->product_id)->lockForUpdate()->first();
                if ($oldProduct) {
                    $restoredStock = max(0, floatval($oldProduct->stock) - floatval($oldItem->quantity));
                    $oldProduct->update([
                        'stock' => $restoredStock,
                        'is_available_on_app' => $restoredStock > 0 ? $oldProduct->is_available_on_app : false,
                    ]);
                }
            }

            // Clear old items & financial transactions
            SupplierTransaction::where('received_order_id', $order->id)->delete();
            $order->items()->delete();

            // Apply updated items & totals
            $totalPrice = 0;
            foreach ($data['items'] as $item) {
                $totalPrice += floatval($item['quantity']) * floatval($item['price']);
            }

            $order->update([
                'supplier_id'  => intval($data['supplier_id']),
                'total_price'  => $totalPrice,
                'notes'        => $data['notes'] ?? null,
                'payment_type' => $data['payment_type'],
                'created_at'   => $orderDate,
            ]);

            foreach ($data['items'] as $item) {
                $qty = floatval($item['quantity']);
                $price = floatval($item['price']);

                ReceivedOrderItem::create([
                    'received_order_id' => $order->id,
                    'product_id'        => $item['product_id'],
                    'quantity'          => $qty,
                    'price'             => $price,
                    'total_price'       => $qty * $price,
                    'created_at'        => $orderDate,
                ]);

                $product = Product::where('id', $item['product_id'])->lockForUpdate()->first();
                if ($product) {
                    $product->increment('stock', $qty);
                    $updateData = ['cost_price' => $price];
                    if ($product->stock > 0 && !$product->is_available_on_app) {
                        $updateData['is_available_on_app'] = true;
                    }
                    if ($product->price < $price) {
                        $updateData['price'] = $price;
                    }
                    $product->update($updateData);
                }
            }

            if ($data['payment_type'] === 'credit') {
                SupplierTransaction::create([
                    'supplier_id'       => intval($data['supplier_id']),
                    'received_order_id' => $order->id,
                    'amount'            => $totalPrice,
                    'description'       => 'فاتورة شراء آجل #' . $order->id,
                    'created_at'        => $orderDate,
                ]);
            }

            DB::commit();

            $order->load(['supplier', 'items.product.media']);

            return response()->json([
                'success' => true,
                'message' => 'تم تعديل طلب المورد وتحديث المخزون والحسابات بنجاح!',
                'order'   => $this->formatReceivedOrder($order, true),
            ]);
        } catch (\Exception $e) {
            DB::rollBack();
            Log::error("Failed to update received order {$id}: " . $e->getMessage());
            return response()->json([
                'success' => false,
                'message' => 'حدث خطأ أثناء تعديل طلب المورد: ' . $e->getMessage(),
            ], 500);
        }
    }

    /**
     * API: Delete a supplier received order and reverse its stock and supplier transaction.
     */
    public function apiDestroyReceivedOrder($id)
    {
        DB::beginTransaction();
        try {
            $order = ReceivedOrder::with('items')->lockForUpdate()->findOrFail($id);

            foreach ($order->items as $item) {
                $product = Product::where('id', $item->product_id)->lockForUpdate()->first();
                if ($product) {
                    $newStock = max(0, floatval($product->stock) - floatval($item->quantity));
                    $product->update([
                        'stock' => $newStock,
                        'is_available_on_app' => $newStock > 0 ? $product->is_available_on_app : false,
                    ]);
                }
            }

            SupplierTransaction::where('received_order_id', $order->id)->delete();
            $order->items()->delete();
            $order->delete();

            DB::commit();
            return response()->json([
                'success' => true,
                'message' => 'تم حذف طلب المورد وتحديث المخزون وحساب المورد بنجاح!',
            ]);
        } catch (\Exception $e) {
            DB::rollBack();
            Log::error("Failed to delete received order {$id}: " . $e->getMessage());
            return response()->json([
                'success' => false,
                'message' => 'حدث خطأ أثناء حذف طلب المورد.',
            ], 500);
        }
    }
}
