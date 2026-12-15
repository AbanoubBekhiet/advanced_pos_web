<?php

namespace App\Http\Controllers;

use Illuminate\Http\Request;
use App\Models\User;
use App\Models\Profile;
use App\Models\Product;
use App\Models\Category;
use Inertia\Inertia;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Log;
use App\Imports\SimpleArrayImport;
use Maatwebsite\Excel\Facades\Excel;
use App\Exports\CustomersExport;

class CustomersController extends Controller
{
    public static function getReportMeta(string $balanceType = 'all'): array
    {
        return match ($balanceType) {
            'owe' => [
                'type' => 'owe',
                'title' => 'تقرير العملاء اللي عليهم فلوس',
                'filename' => 'customers-owe-report.xlsx',
            ],
            'credit' => [
                'type' => 'credit',
                'title' => 'تقرير العملاء اللي ليهم فلوس',
                'filename' => 'customers-credit-report.xlsx',
            ],
            default => [
                'type' => 'all',
                'title' => 'تقرير كل العملاء',
                'filename' => 'customers-report.xlsx',
            ],
        };
    }

    public static function buildReportCustomers(array $regionIds = [], string $balanceType = 'all')
    {
        $query = User::where('role', 'customer')
            ->with(['profile.region'])
            ->orderBy('name');

        if (!empty($regionIds) && !in_array('all', $regionIds, true)) {
            $query->whereHas('profile', function ($q) use ($regionIds) {
                $q->whereIn('region_id', $regionIds);
            });
        }

        $balances = \App\Models\CustomerTransaction::selectRaw('user_id, SUM(amount) as total_balance')
            ->groupBy('user_id')
            ->pluck('total_balance', 'user_id');

        $customers = $query->get()->map(function ($user) use ($balances) {
            $user->balance = round(floatval($balances[$user->id] ?? 0), 2);
            return $user;
        });

        if ($balanceType === 'owe') {
            return $customers->filter(fn ($u) => $u->balance > 0)->sortByDesc('balance')->values();
        }

        if ($balanceType === 'credit') {
            return $customers->filter(fn ($u) => $u->balance < 0)->sortBy('balance')->values();
        }

        return $customers->values();
    }

    public function exportExcel(Request $request)
    {
        $regionIds = (array) $request->input('region_ids', ['all']);
        $balanceType = (string) $request->input('balance_type', 'all');
        $meta = self::getReportMeta($balanceType);

        return Excel::download(new CustomersExport($regionIds, $meta['type']), $meta['filename']);
    }

    public function printView(Request $request)
    {
        $regionIds = (array) $request->input('region_ids', ['all']);
        $balanceType = (string) $request->input('balance_type', 'all');
        $meta = self::getReportMeta($balanceType);
        $customers = self::buildReportCustomers($regionIds, $meta['type']);

        $totalOnCustomers = round($customers->filter(fn ($c) => $c->balance > 0)->sum('balance'), 2);
        $totalForCustomers = round($customers->filter(fn ($c) => $c->balance < 0)->sum(fn ($c) => abs($c->balance)), 2);

        return view('print.customers', [
            'customers'         => $customers,
            'balanceType'       => $meta['type'],
            'reportTitle'       => $meta['title'],
            'totalOnCustomers'  => $totalOnCustomers,
            'totalForCustomers' => $totalForCustomers,
        ]);
    }

    public function index(Request $request)
    {
        $search = $request->input('search');
        $source = $request->input('source', 'all');
        
        $query = User::where('role', 'customer')->with(['profile.region', 'orders']);

        if ($source === 'app') {
            $query->whereNotNull('password');
        }
        
        if ($search) {
            $query->where(function($q) use ($search) {
                $q->where('name', 'like', '%' . $search . '%')
                  ->orWhere('email', 'like', '%' . $search . '%')
                  ->orWhereHas('profile', function($pq) use ($search) {
                      $pq->where('phone_number', 'like', '%' . $search . '%')
                        ->orWhere('shop_name', 'like', '%' . $search . '%')
                        ->orWhere('address', 'like', '%' . $search . '%');
                  });
            });
        }
        
        $paginator = $query->latest()->orderByDesc('id')->simplePaginate(15);
        
        $customers = collect($paginator->items())->map(function($user) {
            $fromApp       = !empty($user->password);

            // Calculate balance
            $aggregates = \App\Models\CustomerTransaction::where('user_id', $user->id)
                ->selectRaw('
                    SUM(CASE WHEN amount > 0 THEN amount ELSE 0 END) as total_debts,
                    SUM(CASE WHEN amount < 0 THEN ABS(amount) ELSE 0 END) as total_payments
                ')->first();
            $balance = round(floatval($aggregates->total_debts ?? 0) - floatval($aggregates->total_payments ?? 0), 2);

            return [
                'id'                   => $user->id,
                'name'                 => $user->name,
                'email'                => $user->email ?? '—',
                'phone'                => $user->profile?->phone_number ?? '—',
                'address'              => $user->profile?->address ?? '—',
                'shop_name'            => $user->profile?->shop_name ?? '—',
                'category_of_place'    => $user->profile?->category_of_place ?? '—',
                'region_id'            => $user->profile?->region_id,
                'region'               => $user->profile?->region?->name ?? '—',
                'orders_count'         => $user->orders->count(),
                'total_spent'          => number_format($user->orders->sum('total_price'), 2) . ' ج',
                'status'               => 'active',
                'joined'               => $user->created_at ? $user->created_at->translatedFormat('F Y') : '—',
                'registered_from_app'  => $fromApp,
                'balance'              => $balance,
            ];
        });

        return Inertia::render('customers/Index', [
            'customers' => [
                'data' => $customers,
                'next_page' => $paginator->hasMorePages() ? $paginator->currentPage() + 1 : null,
                'current_page' => $paginator->currentPage(),
            ],
            'filters' => ['search' => $search, 'source' => $source]
        ]);
    }

    public function store(Request $request)
    {
        $request->validate([
            'name' => 'required|string|max:255',
            'email' => 'nullable|email|unique:users,email|max:255',
            'phone_number' => 'nullable|string|max:255|unique:profiles,phone_number',
            'address' => 'nullable|string|max:255',
            'shop_name' => 'required|string|max:255',
            'category_of_place' => 'nullable|string|max:255',
            'region_id' => 'nullable|exists:regions,id',
        ], $this->arabicValidationMessages());

        DB::beginTransaction();
        try {
            $user = User::create([
                'name'  => $request->name,
                'email' => $request->email,
                'role'  => 'customer',
            ]);

            Profile::create([
                'user_id' => $user->id,
                'phone_number' => $request->phone_number,
                'address' => $request->address,
                'shop_name' => $request->shop_name,
                'category_of_place' => $request->category_of_place,
                'region_id' => $request->region_id,
            ]);

            DB::commit();
            session()->flash('success', 'تم إضافة العميل بنجاح!');
        } catch (\Exception $e) {
            DB::rollBack();
            Log::error("Failed to add customer: " . $e->getMessage());
            session()->flash('error', 'حدث خطأ أثناء إضافة العميل: ' . $e->getMessage());
        }

        return redirect()->route('customers');
    }

    public function update(Request $request, $id)
    {
        $user = User::findOrFail($id);
        $profileId = $user->profile ? $user->profile->id : 'NULL';
        
        $request->validate([
            'name' => 'required|string|max:255',
            'email' => 'nullable|email|unique:users,email,' . $user->id . '|max:255',
            'phone_number' => 'nullable|string|max:255|unique:profiles,phone_number,' . $profileId,
            'address' => 'nullable|string|max:255',
            'shop_name' => 'required|string|max:255',
            'category_of_place' => 'nullable|string|max:255',
            'region_id' => 'nullable|exists:regions,id',
            'password' => 'nullable|string|min:6|max:255',
        ], $this->arabicValidationMessages());

        DB::beginTransaction();
        try {
            $userData = [
                'name' => $request->name,
                'email' => $request->email,
            ];
            if ($request->filled('password')) {
                $userData['password'] = Hash::make($request->password);
            }
            $user->update($userData);

            $profile = Profile::updateOrCreate(
                ['user_id' => $user->id],
                [
                    'phone_number' => $request->phone_number,
                    'address' => $request->address,
                    'shop_name' => $request->shop_name,
                    'category_of_place' => $request->category_of_place,
                    'region_id' => $request->region_id,
                ]
            );

            DB::commit();
            session()->flash('success', 'تم تحديث بيانات العميل بنجاح!');
        } catch (\Exception $e) {
            DB::rollBack();
            Log::error("Failed to update customer {$id}: " . $e->getMessage());
            session()->flash('error', 'حدث خطأ أثناء تحديث بيانات العميل: ' . $e->getMessage());
        }

        return redirect()->route('customers');
    }

    public function destroy($id)
    {
        $user = User::findOrFail($id);
        try {
            // Check if user has orders
            if ($user->orders()->exists()) {
                session()->flash('error', 'لا يمكن حذف هذا العميل لوجود طلبات مسجلة باسمه!');
                return redirect()->route('customers');
            }
            
            $user->delete();
            session()->flash('success', 'تم حذف العميل بنجاح!');
        } catch (\Exception $e) {
            Log::error("Failed to delete customer {$id}: " . $e->getMessage());
            session()->flash('error', 'حدث خطأ أثناء حذف العميل: ' . $e->getMessage());
        }

        return redirect()->route('customers');
    }

    public function customerOrders(Request $request, $id)
    {
        $user = User::with('profile')->findOrFail($id);

        $paginator = \App\Models\Order::with(['products', 'returns'])
            ->where('user_id', $id)
            ->latest()
            ->orderByDesc('id')
            ->simplePaginate(15);

        $orders = collect($paginator->items())->map(function ($order) {
            $returnedMap = $order->returns->groupBy('product_id')->map(fn($r) => $r->sum('quantity'));
            return [
                'id'            => '#ORD-' . str_pad($order->id, 4, '0', STR_PAD_LEFT),
                'raw_id'        => $order->id,
                'items'         => $order->products->count(),
                'total'         => number_format(floatval($order->total_price), 2) . ' ج.م',
                'discount'      => floatval($order->discount ?? 0),
                'net_total'     => number_format(max(0, floatval($order->total_price) - floatval($order->discount ?? 0)), 2) . ' ج.م',
                'return_status' => $order->return_status,
                'payment_type'  => $order->payment_type ?? 'كاش',
                'profit'        => floatval($order->profit ?? 0),
                'date'          => $order->created_at ? $order->created_at->locale('ar')->translatedFormat('j F Y g:i a') : '—',
                'products'      => $order->products->map(function ($product) use ($returnedMap) {
                    $orderedQty  = $product->pivot->quantity;
                    $returnedQty = $returnedMap->get($product->id, 0);
                    return [
                        'id'           => $product->id,
                        'name'         => $product->name,
                        'unit'         => $product->unit ?? '',
                        'quantity'     => $orderedQty,
                        'price'        => floatval($product->pivot->price),
                        'total_price'  => floatval($product->pivot->total_price),
                        'returned_qty' => $returnedQty,
                        'available_qty'=> max(0, $orderedQty - $returnedQty),
                    ];
                })->values()->toArray(),
                'returns'       => $order->returns->map(fn($r) => [
                    'product_name'  => $r->product?->name ?? '—',
                    'quantity'      => $r->quantity,
                    'refund_amount' => floatval($r->refund_amount),
                    'reason'        => $r->reason,
                    'date'          => $r->created_at?->format('d M Y'),
                ])->values()->toArray(),
            ];
        });

        $stats = $this->buildCustomerStats($id);

        return Inertia::render('customers/CustomerOrders', [
            'customer' => [
                'id'       => $user->id,
                'name'     => $user->name,
                'phone'    => $user->profile?->phone_number ?? '—',
                'address'  => $user->profile?->address ?? '—',
                'shop_name'=> $user->profile?->shop_name ?? '—',
            ],
            'orders' => [
                'data'         => $orders,
                'next_page'    => $paginator->hasMorePages() ? $paginator->currentPage() + 1 : null,
                'current_page' => $paginator->currentPage(),
            ],
            'stats' => $stats,
        ]);
    }

    /** AJAX: Return stats for a custom date range for a specific customer. */
    public function customerStatsRange(Request $request, $id)
    {
        User::findOrFail($id);
        $request->validate([
            'from' => 'required|date',
            'to'   => 'required|date|after_or_equal:from',
        ]);
        return response()->json($this->buildCustomerStats($id, $request->from, $request->to));
    }

    /** Build today / month / total / (optional) range stats for one customer. */
    private function buildCustomerStats(int $id, $from = null, $to = null): array
    {
        $fmt = fn($v) => number_format((float)$v, 2) . ' ج.م';

        $salesQ = fn($s, $e) => (float) \App\Models\Order::where('user_id', $id)
            ->whereBetween('created_at', [\Carbon\Carbon::parse($s)->startOfDay(), \Carbon\Carbon::parse($e)->endOfDay()])
            ->selectRaw('SUM(total_price - COALESCE(discount,0)) as s')->value('s');

        $discountQ = fn($s, $e) => (float) \App\Models\Order::where('user_id', $id)
            ->whereBetween('created_at', [\Carbon\Carbon::parse($s)->startOfDay(), \Carbon\Carbon::parse($e)->endOfDay()])
            ->selectRaw('SUM(COALESCE(discount,0)) as d')->value('d');

        $ordersQ = fn($s, $e) => \App\Models\Order::where('user_id', $id)
            ->whereBetween('created_at', [\Carbon\Carbon::parse($s)->startOfDay(), \Carbon\Carbon::parse($e)->endOfDay()])
            ->count();

        $profitQ = function ($s, $e) use ($id) {
            $gross = (float) DB::table('products_orders')
                ->join('orders', 'orders.id', '=', 'products_orders.order_id')
                ->join('products', 'products.id', '=', 'products_orders.product_id')
                ->where('orders.user_id', $id)
                ->whereBetween('orders.created_at', [\Carbon\Carbon::parse($s)->startOfDay(), \Carbon\Carbon::parse($e)->endOfDay()])
                ->selectRaw('SUM((products_orders.price - products.cost_price) * products_orders.quantity) as p')->value('p');
            $returned = (float) DB::table('order_returns')
                ->join('orders', 'orders.id', '=', 'order_returns.order_id')
                ->join('products_orders', fn($j) => $j
                    ->on('products_orders.order_id', '=', 'order_returns.order_id')
                    ->on('products_orders.product_id', '=', 'order_returns.product_id'))
                ->join('products', 'products.id', '=', 'order_returns.product_id')
                ->where('orders.user_id', $id)
                ->whereBetween('orders.created_at', [\Carbon\Carbon::parse($s)->startOfDay(), \Carbon\Carbon::parse($e)->endOfDay()])
                ->selectRaw('SUM((products_orders.price - products.cost_price) * order_returns.quantity) as rp')->value('rp');
            return $gross - $returned;
        };

        $result = [
            'total' => [
                'orders_count'   => \App\Models\Order::where('user_id', $id)->count(),
                'total_sales'    => $fmt(\App\Models\Order::where('user_id', $id)->selectRaw('SUM(total_price - COALESCE(discount,0)) as s')->value('s') ?? 0),
                'total_discount' => $fmt(\App\Models\Order::where('user_id', $id)->selectRaw('SUM(COALESCE(discount,0)) as d')->value('d') ?? 0),
                'total_profit'   => $fmt($profitQ('2000-01-01', now()->endOfDay()->toDateTimeString())),
            ],
            'today' => [
                'sales'    => $fmt($salesQ(today(), today())),
                'profit'   => $fmt($profitQ(today(), today())),
                'orders'   => $ordersQ(today(), today()),
                'discount' => $fmt($discountQ(today(), today())),
            ],
            'month' => [
                'sales'    => $fmt($salesQ(now()->startOfMonth(), now()->endOfMonth())),
                'profit'   => $fmt($profitQ(now()->startOfMonth(), now()->endOfMonth())),
                'orders'   => $ordersQ(now()->startOfMonth(), now()->endOfMonth()),
                'discount' => $fmt($discountQ(now()->startOfMonth(), now()->endOfMonth())),
            ],
        ];

        if ($from && $to) {
            $result['range'] = [
                'sales'    => $fmt($salesQ($from, $to)),
                'profit'   => $fmt($profitQ($from, $to)),
                'orders'   => $ordersQ($from, $to),
                'discount' => $fmt($discountQ($from, $to)),
                'from'     => $from,
                'to'       => $to,
            ];
        }

        return $result;
    }

    public function import(Request $request)
    {
        $request->validate([
            'file' => 'required|file|max:5120',
        ]);

        $file = $request->file('file');
        $ext  = strtolower($file->getClientOriginalExtension());

        if (!in_array($ext, ['csv', 'xlsx', 'xls', 'txt'])) {
            session()->flash('error', 'امتداد الملف غير مدعوم. يرجى رفع ملف CSV أو Excel (xlsx/xls).');
            return redirect()->back();
        }

        try {
            // Remove time limit — large files can take longer than 30s
            set_time_limit(0);

            $import = new SimpleArrayImport();
            Excel::import($import, $file);
            $rows = $import->getData();
            if (empty($rows)) {
                session()->flash('error', 'ملف الاستيراد فارغ أو غير صالح!');
                return redirect()->back();
            }

            // Read header row
            $header = array_shift($rows);

            // Clean headers (remove BOM or spaces)
            $header = array_map(function($h) {
                return trim(preg_replace('/[\x00-\x1F\x7F-\x9F\xEF\xBB\xBF]/', '', $h));
            }, $header);

            $map = [];
            foreach ($header as $index => $col) {
                $colLower = strtolower($col);
                if ($colLower === 'name' || $col === 'الاسم') {
                    $map['name'] = $index;
                } elseif ($colLower === 'shop_name' || $col === 'المحل' || $col === 'اسم المحل') {
                    $map['shop_name'] = $index;
                } elseif ($colLower === 'email' || $col === 'البريد الالكتروني' || $col === 'البريد') {
                    $map['email'] = $index;
                } elseif ($colLower === 'phone' || $colLower === 'phone_number' || $col === 'الهاتف' || $col === 'رقم الهاتف') {
                    $map['phone_number'] = $index;
                } elseif ($colLower === 'address' || $col === 'العنوان') {
                    $map['address'] = $index;
                } elseif ($colLower === 'category' || $colLower === 'category_of_place' || $col === 'تصنيف المحل' || $col === 'الفئة') {
                    $map['category_of_place'] = $index;
                }
            }

            // Validate headers: name and shop_name are required
            if (!isset($map['name']) || !isset($map['shop_name'])) {
                session()->flash('error', 'تنسيق الملف غير صحيح! يجب أن يحتوي الملف على عمودين رئيسيين باسم "الاسم" و "اسم المحل".');
                return redirect()->back();
            }

            $imported = 0;
            $skipped  = 0;

            DB::beginTransaction();
            foreach ($rows as $row) {
                if (empty($row) || !isset($row[$map['name']]) || !isset($row[$map['shop_name']])) {
                    $skipped++;
                    continue;
                }

                $name     = trim($row[$map['name']]);
                $shopName = trim($row[$map['shop_name']]);

                if (!$name || !$shopName) {
                    $skipped++;
                    continue;
                }

                $email           = isset($map['email'])           ? (trim($row[$map['email']] ?? '') ?: null)           : null;
                $phone           = isset($map['phone_number'])    ? (trim($row[$map['phone_number']] ?? '') ?: null)    : null;
                $address         = isset($map['address'])         ? (trim($row[$map['address']] ?? '') ?: null)         : null;
                $categoryOfPlace = isset($map['category_of_place']) ? (trim($row[$map['category_of_place']] ?? '') ?: null) : null;

                // Skip duplicate emails
                if ($email && User::where('email', $email)->exists()) {
                    $email = null;
                }

                // No password needed — customers never log in
                $userId = DB::table('users')->insertGetId([
                    'name'       => $name,
                    'email'      => $email,
                    'role'       => 'customer',
                    'password'   => null,
                    'created_at' => now(),
                    'updated_at' => now(),
                ]);

                Profile::create([
                    'user_id'           => $userId,
                    'phone_number'      => $phone,
                    'address'           => $address,
                    'shop_name'         => $shopName,
                    'category_of_place' => $categoryOfPlace,
                ]);

                $imported++;
            }
            DB::commit();
            session()->flash('success', "تم استيراد {$imported} عميل بنجاح! تم تخطي {$skipped} عملاء بسبب بيانات غير مكتملة.");
        } catch (\Exception $e) {
            DB::rollBack();
            Log::error("Failed to import customers: " . $e->getMessage());
            session()->flash('error', 'حدث خطأ أثناء استيراد العملاء: ' . $e->getMessage());
        }

        return redirect()->route('customers');
    }

    /**
     * Compute global balance statistics across all customers.
     */
    private function getCustomerAccountsGlobalStats(): array
    {
        $balances = \App\Models\CustomerTransaction::selectRaw('user_id, SUM(amount) as balance')
            ->groupBy('user_id')
            ->get();

        $totalDebtsOnCustomers = 0; // الفلوس اللي على العملاء
        $totalDebtsForCustomers = 0; // الفلوس اللي للعملاء
        $customersWithDebt = 0;

        foreach ($balances as $b) {
            $bal = floatval($b->balance);
            if ($bal > 0) {
                $totalDebtsOnCustomers += $bal;
                $customersWithDebt++;
            } elseif ($bal < 0) {
                $totalDebtsForCustomers += abs($bal);
            }
        }

        return [
            'total_customers'           => User::where('role', 'customer')->count(),
            'total_debts_on_customers'  => round($totalDebtsOnCustomers, 2),
            'total_debts_for_customers' => round($totalDebtsForCustomers, 2),
            'customers_with_debt'       => $customersWithDebt,
        ];
    }

    /**
     * Build customer accounts query sorted by latest transaction activity first.
     */
    private function buildCustomerAccountsQuery(?string $search, array $relations)
    {
        $query = User::where('role', 'customer')
            ->select('users.*')
            ->with($relations)
            ->addSelect([
                'abs_balance' => \App\Models\CustomerTransaction::selectRaw('ABS(COALESCE(SUM(amount), 0))')
                    ->whereColumn('user_id', 'users.id'),
                'last_transaction_at' => \App\Models\CustomerTransaction::selectRaw("COALESCE(MAX(created_at), '1971-01-01 00:00:00')")
                    ->whereColumn('user_id', 'users.id'),
                'last_transaction_id' => \App\Models\CustomerTransaction::selectRaw('COALESCE(MAX(id), 0)')
                    ->whereColumn('user_id', 'users.id'),
            ]);

        if ($search) {
            $query->where(function ($q) use ($search) {
                $q->where('name', 'like', '%' . $search . '%')
                  ->orWhereHas('profile', function ($pq) use ($search) {
                      $pq->where('phone_number', 'like', '%' . $search . '%')
                        ->orWhere('shop_name', 'like', '%' . $search . '%');
                  });
            });
        }

        return $query
            ->orderByDesc('last_transaction_at')
            ->orderByDesc('last_transaction_id')
            ->orderByDesc('abs_balance')
            ->latest('users.id');
    }

    public function accountsIndex(Request $request)
    {
        $search = $request->input('search');
        $globalStats = $this->getCustomerAccountsGlobalStats();

        $paginator = $this->buildCustomerAccountsQuery($search, ['profile', 'transactions'])
            ->simplePaginate(20);

        $customers = collect($paginator->items())->map(function($user) {
            $balance = $user->transactions->sum('amount'); // positive = owes money

            return [
                'id'        => $user->id,
                'name'      => $user->name,
                'phone'     => $user->profile?->phone_number ?? '—',
                'shop_name' => $user->profile?->shop_name ?? '—',
                'address'   => $user->profile?->address ?? '—',
                'balance'   => round($balance, 2),
            ];
        });

        return Inertia::render('customers/Accounts', [
            'customers' => [
                'data'         => $customers,
                'next_page'    => $paginator->hasMorePages() ? $paginator->currentPage() + 1 : null,
                'current_page' => $paginator->currentPage(),
            ],
            'globalStats' => $globalStats,
            'filters'     => ['search' => $search],
        ]);
    }

    /**
     * Full page showing transaction history for a specific customer.
     */
    public function accountDetails(Request $request, $id)
    {
        $user = User::with('profile')->findOrFail($id);

        // Auto sync any customer order that does not have a corresponding CustomerTransaction entry
        $existingOrderIdsInTx = \App\Models\CustomerTransaction::where('user_id', $id)
            ->whereNotNull('order_id')
            ->pluck('order_id')
            ->toArray();

        $unlinkedOrders = \App\Models\Order::where('user_id', $id)
            ->whereNotIn('id', $existingOrderIdsInTx)
            ->where('payment_type', '!=', 'كاش')
            ->get();

        foreach ($unlinkedOrders as $ord) {
            $orderLabel = '#ORD-' . str_pad($ord->id, 4, '0', STR_PAD_LEFT);
            \App\Models\CustomerTransaction::create([
                'user_id'     => $id,
                'order_id'    => $ord->id,
                'amount'      => floatval($ord->total_price),
                'description' => "طلب {$orderLabel} بقيمة " . number_format($ord->total_price, 2) . ' ج.م',
                'created_at'  => $ord->created_at,
                'updated_at'  => $ord->updated_at,
            ]);
        }

        $paginator = $user->transactions()
            ->latest()
            ->orderByDesc('id')
            ->simplePaginate(20);

        $transactions = collect($paginator->items())->map(function ($t) use ($id) {
            $prevBalance = \App\Models\CustomerTransaction::where('user_id', $id)
                ->where(function($q) use ($t) {
                    $q->where('created_at', '<', $t->created_at)
                      ->orWhere(function($sub) use ($t) {
                          $sub->where('created_at', '=', $t->created_at)
                              ->where('id', '<', $t->id);
                      });
                })
                ->sum('amount');

            $amount = floatval($t->amount);
            $newBalance = floatval($prevBalance) + $amount;

            return [
                'id'               => $t->id,
                'amount'           => round($amount, 2),
                'previous_balance' => round(floatval($prevBalance), 2),
                'new_balance'      => round(floatval($newBalance), 2),
                'description'      => $t->description ?? '',
                'order_id'         => $t->order_id,
                'date'             => $t->created_at ? $t->created_at->locale('ar')->translatedFormat('j F Y g:i a') : '—',
            ];
        });

        // Compute global totals from DB
        $aggregates = \App\Models\CustomerTransaction::where('user_id', $id)
            ->selectRaw('
                SUM(CASE WHEN amount > 0 THEN amount ELSE 0 END) as total_debts,
                SUM(CASE WHEN amount < 0 THEN ABS(amount) ELSE 0 END) as total_payments
            ')->first();

        $totalDebts    = floatval($aggregates->total_debts ?? 0);
        $totalPayments = floatval($aggregates->total_payments ?? 0);
        $balance       = $totalDebts - $totalPayments;

        return Inertia::render('customers/AccountDetails', [
            'customer' => [
                'id'        => $user->id,
                'name'      => $user->name,
                'phone'     => $user->profile?->phone_number ?? '—',
                'shop_name' => $user->profile?->shop_name ?? '—',
                'address'   => $user->profile?->address ?? '—',
                'region'    => $user->profile?->region?->name ?? '—',
                'latitude'  => $user->profile?->latitude,
                'longitude' => $user->profile?->longitude,
            ],
            'transactions' => [
                'data'         => $transactions,
                'next_page'    => $paginator->hasMorePages() ? $paginator->currentPage() + 1 : null,
                'current_page' => $paginator->currentPage(),
            ],
            'balance'       => round($balance, 2),
            'total_debts'   => round($totalDebts, 2),
            'total_payments'=> round($totalPayments, 2),
        ]);
    }

    public function addTransaction(Request $request, $id)
    {
        $request->validate([
            'amount'      => 'required|numeric|not_in:0',
            'description' => 'nullable|string|max:500',
        ]);

        User::findOrFail($id);

        try {
            $isPayment = floatval($request->amount) < 0;

            \App\Models\CustomerTransaction::create([
                'user_id'     => $id,
                'order_id'    => null,
                'amount'      => $request->amount,
                'description' => $request->description ?? ($isPayment ? 'تسجيل دفع يدوي' : 'إضافة مبلغ يدوي'),
            ]);

            $absAmount = abs($request->amount);
            $label = $isPayment ? 'دفع' : 'إضافة مبلغ';

            session()->flash('success', "تم تسجيل {$label} بقيمة " . number_format($absAmount, 2) . " ج.م بنجاح");
        } catch (\Exception $e) {
            Log::error("Failed to add transaction for customer {$id}: " . $e->getMessage());
            session()->flash('error', 'حدث خطأ أثناء تسجيل المعاملة');
        }

        return redirect()->route('customers.account', $id);
    }

    public function apiIndex(Request $request)
    {
        $search = $request->input('search');
        $source = $request->input('source', $request->input('app_status', 'all'));
        $query = User::where('role', 'customer')->with(['profile.region', 'orders']);

        if ($source === 'app') {
            $query->whereNotNull('password');
        }
        
        if ($search) {
            $searchNorm = preg_replace('/[أإآا]/u', '_', $search);
            $searchNorm = preg_replace('/[ةه]/u', '_', $searchNorm);
            $searchNorm = preg_replace('/[يى]/u', '_', $searchNorm);

            $query->where(function ($q) use ($search, $searchNorm) {
                $q->where('name', 'like', '%' . $search . '%')
                  ->orWhere('name', 'like', '%' . $searchNorm . '%')
                  ->orWhere('email', 'like', '%' . $search . '%')
                  ->orWhereHas('profile', function ($pq) use ($search, $searchNorm) {
                      $pq->where('phone_number', 'like', '%' . $search . '%')
                        ->orWhere('shop_name', 'like', '%' . $search . '%')
                        ->orWhere('shop_name', 'like', '%' . $searchNorm . '%')
                        ->orWhere('address', 'like', '%' . $search . '%')
                        ->orWhere('address', 'like', '%' . $searchNorm . '%');
                  });
            });
        }
        
        $paginator = $query->latest()->orderByDesc('id')->simplePaginate(15);
        $customers = collect($paginator->items())->map(function ($user) {
            $fromApp     = !empty($user->password);

            $aggregates = \App\Models\CustomerTransaction::where('user_id', $user->id)
                ->selectRaw('
                    SUM(CASE WHEN amount > 0 THEN amount ELSE 0 END) as total_debts,
                    SUM(CASE WHEN amount < 0 THEN ABS(amount) ELSE 0 END) as total_payments
                ')->first();
            $balance = round(floatval($aggregates->total_debts ?? 0) - floatval($aggregates->total_payments ?? 0), 2);

            $cleanEmail = ($user->email && !str_ends_with($user->email, '@pos.local')) ? $user->email : '—';
            return [
                'id'                  => $user->id,
                'name'                => $user->name,
                'email'               => $cleanEmail,
                'phone'               => $user->profile?->phone_number ?? '—',
                'address'             => $user->profile?->address ?? '—',
                'latitude'            => $user->profile?->latitude,
                'longitude'           => $user->profile?->longitude,
                'shop_name'           => $user->profile?->shop_name ?? '—',
                'category_of_place'   => $user->profile?->category_of_place ?? '—',
                'region_id'           => $user->profile?->region_id,
                'region'              => $user->profile?->region?->name ?? '—',
                'orders_count'        => $user->orders->count(),
                'total_spent'         => number_format($user->orders->sum('total_price'), 2) . ' ج',
                'status'              => 'active',
                'joined'              => $user->created_at ? $user->created_at->translatedFormat('F Y') : '—',
                'registered_from_app' => $fromApp,
                'balance'             => $balance,
            ];
        });

        return response()->json([
            'customers' => [
                'data'         => $customers,
                'next_page'    => $paginator->hasMorePages() ? $paginator->currentPage() + 1 : null,
                'current_page' => $paginator->currentPage(),
            ],
            'filters' => ['search' => $search, 'source' => $source]
        ]);
    }

    public function apiStore(Request $request)
    {
        if ($request->has('region_id') && empty($request->region_id)) {
            $request->merge(['region_id' => null]);
        }
        if ($request->has('phone') && trim((string) $request->phone) === '') {
            $request->merge(['phone' => null]);
        }
        if ($request->has('phone_number') && trim((string) $request->phone_number) === '') {
            $request->merge(['phone_number' => null]);
        }

        $request->validate([
            'name'              => 'required|string|max:255',
            'email'             => 'nullable|email|unique:users,email|max:255',
            'phone'             => 'nullable|string|max:30|unique:profiles,phone_number',
            'phone_number'      => 'nullable|string|max:30|unique:profiles,phone_number',
            'address'           => 'nullable|string|max:255',
            'shop_name'         => 'nullable|string|max:255',
            'category_of_place' => 'nullable|string|max:255',
            'region_id'         => 'nullable|exists:regions,id',
            'latitude'          => 'nullable|numeric',
            'longitude'         => 'nullable|numeric',
            'location_url'      => 'nullable|string',
            'password'          => 'nullable|string|min:6|max:255',
        ], $this->arabicValidationMessages());

        $latitude = $request->filled('latitude') ? floatval($request->latitude) : null;
        $longitude = $request->filled('longitude') ? floatval($request->longitude) : null;
        $locationUrl = $request->input('location_url', $request->input('maps_link'));
        if ((empty($latitude) || empty($longitude)) && !empty($locationUrl)) {
            $parsed = self::parseCoordinatesFromUrlOrText($locationUrl);
            if ($parsed) {
                $latitude = $parsed['lat'];
                $longitude = $parsed['lng'];
            }
        }

        DB::beginTransaction();
        try {
            $user = User::create([
                'name'     => $request->name,
                'email'    => $request->filled('email') ? $request->email : null,
                'password' => null,
                'role'     => 'customer',
            ]);

            $phone = $request->phone_number ?: $request->phone;

            Profile::create([
                'user_id'           => $user->id,
                'phone_number'      => $phone,
                'address'           => $request->address,
                'shop_name'         => $request->shop_name,
                'category_of_place' => $request->category_of_place,
                'region_id'         => $request->filled('region_id') ? $request->region_id : null,
                'latitude'          => $latitude,
                'longitude'         => $longitude,
            ]);

            DB::commit();
            return response()->json(['success' => true, 'message' => 'تم إضافة العميل بنجاح!', 'customer' => $user]);
        } catch (\Exception $e) {
            DB::rollBack();
            return response()->json(['success' => false, 'message' => 'حدث خطأ أثناء إضافة العميل: ' . $e->getMessage()], 500);
        }
    }

    public function apiUpdate(Request $request, $id)
    {
        $user = User::where('role', 'customer')->findOrFail($id);
        $profileId = $user->profile ? $user->profile->id : 'NULL';

        if ($request->has('region_id') && empty($request->region_id)) {
            $request->merge(['region_id' => null]);
        }
        if ($request->has('phone') && trim((string) $request->phone) === '') {
            $request->merge(['phone' => null]);
        }
        if ($request->has('phone_number') && trim((string) $request->phone_number) === '') {
            $request->merge(['phone_number' => null]);
        }

        $request->validate([
            'name'              => 'required|string|max:255',
            'email'             => 'nullable|email|unique:users,email,' . $user->id . '|max:255',
            'phone'             => 'nullable|string|max:30|unique:profiles,phone_number,' . $profileId,
            'phone_number'      => 'nullable|string|max:30|unique:profiles,phone_number,' . $profileId,
            'address'           => 'nullable|string|max:255',
            'shop_name'         => 'nullable|string|max:255',
            'category_of_place' => 'nullable|string|max:255',
            'region_id'         => 'nullable|exists:regions,id',
            'latitude'          => 'nullable|numeric',
            'longitude'         => 'nullable|numeric',
            'location_url'      => 'nullable|string',
            'password'          => 'nullable|string|min:6|max:255',
        ], $this->arabicValidationMessages());

        $latitude = $request->filled('latitude') ? floatval($request->latitude) : null;
        $longitude = $request->filled('longitude') ? floatval($request->longitude) : null;
        $locationUrl = $request->input('location_url', $request->input('maps_link'));
        if ((empty($latitude) || empty($longitude)) && !empty($locationUrl)) {
            $parsed = self::parseCoordinatesFromUrlOrText($locationUrl);
            if ($parsed) {
                $latitude = $parsed['lat'];
                $longitude = $parsed['lng'];
            }
        }

        DB::beginTransaction();
        try {
            $userData = ['name' => $request->name];
            if ($request->has('email')) {
                $userData['email'] = $request->filled('email') ? $request->email : null;
            }
            if ($request->filled('password')) {
                $userData['password'] = Hash::make($request->password);
            }
            $user->update($userData);

            $phone = $request->phone_number ?: $request->phone;

            $profileData = [
                'phone_number'      => $phone,
                'address'           => $request->address,
                'shop_name'         => $request->shop_name,
                'category_of_place' => $request->category_of_place,
                'region_id'         => $request->filled('region_id') ? $request->region_id : null,
            ];

            if ($latitude !== null && $longitude !== null) {
                $profileData['latitude'] = $latitude;
                $profileData['longitude'] = $longitude;
            } elseif ($request->has('latitude') && $request->latitude === null) {
                $profileData['latitude'] = null;
                $profileData['longitude'] = null;
            }

            $user->profile()->updateOrCreate(
                ['user_id' => $user->id],
                $profileData
            );

            DB::commit();
            $user->load('profile.region');

            return response()->json([
                'success' => true,
                'message' => 'تم تحديث بيانات العميل بنجاح!',
                'customer' => [
                    'id'                => $user->id,
                    'name'              => $user->name,
                    'email'             => $user->email,
                    'phone'             => $user->profile?->phone_number ?? '—',
                    'shop_name'         => $user->profile?->shop_name ?? '—',
                    'address'           => $user->profile?->address ?? '—',
                    'latitude'          => $user->profile?->latitude ? floatval($user->profile->latitude) : null,
                    'longitude'         => $user->profile?->longitude ? floatval($user->profile->longitude) : null,
                    'region_id'         => $user->profile?->region_id,
                    'region'            => $user->profile?->region?->name ?? '—',
                    'category_of_place' => $user->profile?->category_of_place ?? '—',
                ]
            ]);
        } catch (\Exception $e) {
            DB::rollBack();
            return response()->json(['success' => false, 'message' => 'حدث خطأ أثناء تحديث بيانات العميل: ' . $e->getMessage()], 500);
        }
    }

    public function apiDestroy($id)
    {
        $user = User::where('role', 'customer')->findOrFail($id);

        if ($user->orders()->exists()) {
            return response()->json(['success' => false, 'message' => 'لا يمكن حذف العميل لأنه مرتبط بطلبات مسجلة!'], 422);
        }

        try {
            $user->delete();
            return response()->json(['success' => true, 'message' => 'تم حذف العميل بنجاح!']);
        } catch (\Exception $e) {
            return response()->json(['success' => false, 'message' => 'حدث خطأ أثناء حذف العميل.'], 500);
        }
    }

    /**
     * Resolve Google Maps URL or text to coordinates [lat, lng].
     */
    public static function parseCoordinatesFromUrlOrText($input)
    {
        if (empty($input)) return null;
        $input = trim($input);

        // 1. Direct lat,lng: "30.0444, 31.2357"
        if (preg_match('/^(-?\d{1,2}\.\d+),\s*(-?\d{1,3}\.\d+)$/', $input, $m)) {
            return ['lat' => floatval($m[1]), 'lng' => floatval($m[2])];
        }

        // 2. Query param q=lat,lng or query=lat,lng or ll=lat,lng or center=lat,lng
        if (preg_match('/[?&](?:q|query|ll|center|sll)=(-?\d{1,2}\.\d+),(-?\d{1,3}\.\d+)/', $input, $m)) {
            return ['lat' => floatval($m[1]), 'lng' => floatval($m[2])];
        }

        // 3. @lat,lng e.g. @30.0444,31.2357,17z
        if (preg_match('/@(-?\d{1,2}\.\d+),(-?\d{1,3}\.\d+)/', $input, $m)) {
            return ['lat' => floatval($m[1]), 'lng' => floatval($m[2])];
        }

        // 4. !3dlat!4dlng (Google Maps place data)
        if (preg_match('/!3d(-?\d{1,2}\.\d+).*?!4d(-?\d{1,3}\.\d+)/', $input, $m)) {
            return ['lat' => floatval($m[1]), 'lng' => floatval($m[2])];
        }

        // 5. If it is a URL (especially shortened like maps.app.goo.gl or goo.gl/maps), follow redirects
        if (filter_var($input, FILTER_VALIDATE_URL) || str_starts_with($input, 'http://') || str_starts_with($input, 'https://')) {
            try {
                $ch = curl_init($input);
                curl_setopt($ch, CURLOPT_FOLLOWLOCATION, true);
                curl_setopt($ch, CURLOPT_RETURNTRANSFER, true);
                curl_setopt($ch, CURLOPT_NOBODY, true);
                curl_setopt($ch, CURLOPT_USERAGENT, 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36');
                curl_setopt($ch, CURLOPT_TIMEOUT, 6);
                curl_setopt($ch, CURLOPT_SSL_VERIFYPEER, false);
                curl_exec($ch);
                $effectiveUrl = curl_getinfo($ch, CURLINFO_EFFECTIVE_URL);
                curl_close($ch);

                if ($effectiveUrl && $effectiveUrl !== $input) {
                    if (preg_match('/[?&](?:q|query|ll|center|sll)=(-?\d{1,2}\.\d+),(-?\d{1,3}\.\d+)/', $effectiveUrl, $m)) {
                        return ['lat' => floatval($m[1]), 'lng' => floatval($m[2])];
                    }
                    if (preg_match('/@(-?\d{1,2}\.\d+),(-?\d{1,3}\.\d+)/', $effectiveUrl, $m)) {
                        return ['lat' => floatval($m[1]), 'lng' => floatval($m[2])];
                    }
                    if (preg_match('/!3d(-?\d{1,2}\.\d+).*?!4d(-?\d{1,3}\.\d+)/', $effectiveUrl, $m)) {
                        return ['lat' => floatval($m[1]), 'lng' => floatval($m[2])];
                    }
                }
            } catch (\Throwable $e) {
                \Log::warning('Failed resolving maps URL: ' . $e->getMessage());
            }
        }

        return null;
    }

    /**
     * API: Resolve a Google Maps URL or coordinates text to lat/lng.
     */
    public function apiResolveMapsUrl(Request $request)
    {
        $request->validate([
            'url' => 'required|string',
        ]);

        $coords = self::parseCoordinatesFromUrlOrText($request->url);
        if (!$coords) {
            return response()->json([
                'success' => false,
                'message' => 'تعذر استخراج إحداثيات الموقع من هذا الرابط. يرجى التأكد من صحة الرابط أو إدخال الإحداثيات مباشرة.',
            ], 422);
        }

        return response()->json([
            'success'   => true,
            'latitude'  => $coords['lat'],
            'longitude' => $coords['lng'],
            'message'   => 'تم استخراج الإحداثيات بنجاح!',
        ]);
    }

    public function apiCustomerOrders(Request $request, $id)
    {
        $user = User::with('profile')->findOrFail($id);

        $paginator = \App\Models\Order::with(['products', 'returns'])
            ->where('user_id', $id)
            ->latest()
            ->orderByDesc('id')
            ->simplePaginate(15);

        $orders = collect($paginator->items())->map(function ($order) {
            $returnedMap = $order->returns->groupBy('product_id')->map(fn($r) => $r->sum('quantity'));
            return [
                'id'            => '#ORD-' . str_pad($order->id, 4, '0', STR_PAD_LEFT),
                'raw_id'        => $order->id,
                'items'         => $order->products->count(),
                'total'         => number_format(floatval($order->total_price), 2) . ' ج.م',
                'discount'      => floatval($order->discount ?? 0),
                'net_total'     => number_format(max(0, floatval($order->total_price) - floatval($order->discount ?? 0)), 2) . ' ج.م',
                'return_status' => $order->return_status,
                'payment_type'  => $order->payment_type ?? 'كاش',
                'profit'        => floatval($order->profit ?? 0),
                'date'          => $order->created_at ? $order->created_at->locale('ar')->translatedFormat('j F Y g:i a') : '—',
                'products'      => $order->products->map(function ($product) use ($returnedMap) {
                    $orderedQty  = $product->pivot->quantity;
                    $returnedQty = $returnedMap->get($product->id, 0);
                    $media = $product->getFirstMedia('products');
                    $imageUrl = $media ? route('app-storage.show', ['id' => $media->id, 'filename' => $media->file_name]) : null;
                    return [
                        'id'           => $product->id,
                        'name'         => $product->name,
                        'image_url'    => $imageUrl,
                        'unit'         => $product->unit ?? '',
                        'quantity'     => $orderedQty,
                        'price'        => floatval($product->pivot->price),
                        'total_price'  => floatval($product->pivot->total_price),
                        'returned_qty' => $returnedQty,
                        'available_qty'=> max(0, $orderedQty - $returnedQty),
                    ];
                })->values()->toArray(),
                'returns'       => $order->returns->map(fn($r) => [
                    'product_name'  => $r->product?->name ?? '—',
                    'quantity'      => $r->quantity,
                    'refund_amount' => floatval($r->refund_amount),
                    'reason'        => $r->reason,
                    'date'          => $r->created_at?->format('d M Y'),
                ])->values()->toArray(),
            ];
        });

        $stats = $this->buildCustomerStats($id);

        return response()->json([
            'customer' => [
                'id'        => $user->id,
                'name'      => $user->name,
                'phone'     => $user->profile?->phone_number ?? '—',
                'address'   => $user->profile?->address ?? '—',
                'shop_name' => $user->profile?->shop_name ?? '—',
                'latitude'  => $user->profile?->latitude,
                'longitude' => $user->profile?->longitude,
            ],
            'orders' => [
                'data'         => $orders,
                'next_page'    => $paginator->hasMorePages() ? $paginator->currentPage() + 1 : null,
                'current_page' => $paginator->currentPage(),
            ],
            'stats' => $stats,
        ]);
    }

    public function apiCustomerStatsRange(Request $request, $id)
    {
        return $this->customerStatsRange($request, $id);
    }

    public function apiAccountsIndex(Request $request)
    {
        $search = $request->input('search');
        $globalStats = $this->getCustomerAccountsGlobalStats();

        $paginator = $this->buildCustomerAccountsQuery($search, ['profile.region', 'transactions'])
            ->simplePaginate(20);

        $customers = collect($paginator->items())->map(function ($user) {
            $balance = floatval($user->transactions->sum('amount'));
            return [
                'id'                => $user->id,
                'name'              => $user->name,
                'phone'             => $user->profile?->phone_number ?? '—',
                'shop_name'         => $user->profile?->shop_name ?? '—',
                'address'           => $user->profile?->address ?? '—',
                'latitude'          => $user->profile?->latitude ? floatval($user->profile->latitude) : null,
                'longitude'         => $user->profile?->longitude ? floatval($user->profile->longitude) : null,
                'region_id'         => $user->profile?->region_id,
                'region'            => $user->profile?->region?->name ?? '—',
                'category_of_place' => $user->profile?->category_of_place ?? '—',
                'balance'           => round($balance, 2),
            ];
        });

        return response()->json([
            'customers' => [
                'data'         => $customers,
                'next_page'    => $paginator->hasMorePages() ? $paginator->currentPage() + 1 : null,
                'current_page' => $paginator->currentPage(),
            ],
            'globalStats' => $globalStats,
            'filters'     => ['search' => $search],
        ]);
    }

    public function apiAccountDetails(Request $request, $id)
    {
        $user = User::with('profile.region')->findOrFail($id);

        // Auto sync any customer order that does not have a corresponding CustomerTransaction entry
        $existingOrderIdsInTx = \App\Models\CustomerTransaction::where('user_id', $id)
            ->whereNotNull('order_id')
            ->pluck('order_id')
            ->toArray();

        $unlinkedOrders = \App\Models\Order::where('user_id', $id)
            ->whereNotIn('id', $existingOrderIdsInTx)
            ->where('payment_type', '!=', 'كاش')
            ->get();

        foreach ($unlinkedOrders as $ord) {
            $orderLabel = '#ORD-' . str_pad($ord->id, 4, '0', STR_PAD_LEFT);
            \App\Models\CustomerTransaction::create([
                'user_id'     => $id,
                'order_id'    => $ord->id,
                'amount'      => floatval($ord->total_price),
                'description' => "طلب {$orderLabel} بقيمة " . number_format($ord->total_price, 2) . ' ج.م',
                'created_at'  => $ord->created_at,
                'updated_at'  => $ord->updated_at,
            ]);
        }

        $paginator = $user->transactions()
            ->latest()
            ->orderByDesc('id')
            ->simplePaginate(20);

        $transactions = collect($paginator->items())->map(function ($t) use ($id) {
            $prevBalance = \App\Models\CustomerTransaction::where('user_id', $id)
                ->where(function($q) use ($t) {
                    $q->where('created_at', '<', $t->created_at)
                      ->orWhere(function($sub) use ($t) {
                          $sub->where('created_at', '=', $t->created_at)
                              ->where('id', '<', $t->id);
                      });
                })
                ->sum('amount');

            $amount = floatval($t->amount);
            $newBalance = floatval($prevBalance) + $amount;

            return [
                'id'               => $t->id,
                'amount'           => round($amount, 2),
                'previous_balance' => round(floatval($prevBalance), 2),
                'new_balance'      => round(floatval($newBalance), 2),
                'description'      => $t->description ?? '',
                'order_id'         => $t->order_id,
                'date'             => $t->created_at ? $t->created_at->locale('ar')->translatedFormat('j F Y g:i a') : '—',
            ];
        });

        $aggregates = \App\Models\CustomerTransaction::where('user_id', $id)
            ->selectRaw('
                SUM(CASE WHEN amount > 0 THEN amount ELSE 0 END) as total_debts,
                SUM(CASE WHEN amount < 0 THEN ABS(amount) ELSE 0 END) as total_payments
            ')->first();

        $totalDebts    = floatval($aggregates->total_debts ?? 0);
        $totalPayments = floatval($aggregates->total_payments ?? 0);
        $balance       = $totalDebts - $totalPayments;

        return response()->json([
            'customer' => [
                'id'                => $user->id,
                'name'              => $user->name,
                'email'             => $user->email,
                'phone'             => $user->profile?->phone_number ?? '—',
                'shop_name'         => $user->profile?->shop_name ?? '—',
                'address'           => $user->profile?->address ?? '—',
                'latitude'          => $user->profile?->latitude ? floatval($user->profile->latitude) : null,
                'longitude'         => $user->profile?->longitude ? floatval($user->profile->longitude) : null,
                'region_id'         => $user->profile?->region_id,
                'region'            => $user->profile?->region?->name ?? '—',
                'category_of_place' => $user->profile?->category_of_place ?? '—',
            ],
            'transactions' => [
                'data'         => $transactions->values()->all(),
                'next_page'    => $paginator->hasMorePages() ? $paginator->currentPage() + 1 : null,
                'current_page' => $paginator->currentPage(),
            ],
            'balance'       => round($balance, 2),
            'total_debts'   => round($totalDebts, 2),
            'total_payments'=> round($totalPayments, 2),
        ]);
    }

    public function apiAddTransaction(Request $request, $id)
    {
        $request->validate([
            'amount'      => 'required|numeric|not_in:0',
            'description' => 'nullable|string|max:500',
        ]);

        User::findOrFail($id);

        try {
            $isPayment = floatval($request->amount) < 0;

            \App\Models\CustomerTransaction::create([
                'user_id'     => $id,
                'order_id'    => null,
                'amount'      => $request->amount,
                'description' => $request->description ?? ($isPayment ? 'تسجيل دفع يدوي' : 'إضافة مبلغ يدوي'),
            ]);

            $absAmount = abs($request->amount);
            $label = $isPayment ? 'دفع' : 'إضافة مبلغ';

            return response()->json([
                'success' => true,
                'message' => "تم تسجيل {$label} بقيمة " . number_format($absAmount, 2) . " ج.م بنجاح",
            ]);
        } catch (\Exception $e) {
            return response()->json(['success' => false, 'message' => 'حدث خطأ أثناء تسجيل المعاملة'], 500);
        }
    }

    // --- App Users (Admin Mobile App Features) ---

    public function apiAppUsersIndex(Request $request)
    {
        $search = $request->input('search');

        $query = User::where('role', 'customer')
            ->whereNotNull('password') // registered from app
            ->with(['profile.region']);

        if ($search) {
            $query->where(function($q) use ($search) {
                $q->where('name', 'like', '%' . $search . '%')
                  ->orWhere('email', 'like', '%' . $search . '%')
                  ->orWhereHas('profile', function($pq) use ($search) {
                      $pq->where('phone_number', 'like', '%' . $search . '%');
                  });
            });
        }

        $paginator = $query->latest()->orderByDesc('id')->simplePaginate(15);

        $users = collect($paginator->items())->map(function($user) {
            return [
                'id'         => $user->id,
                'name'       => $user->name,
                'email'      => $user->email,
                'phone'      => $user->profile?->phone_number ?? '—',
                'shop_name'  => $user->profile?->shop_name ?? '—',
                'address'           => $user->profile?->address ?? '—',
                'region_id'         => $user->profile?->region_id,
                'region'            => $user->profile?->region?->name ?? '—',
                'category_of_place' => $user->profile?->category_of_place ?? '—',
                'latitude'          => $user->profile?->latitude ? floatval($user->profile->latitude) : null,
                'longitude'         => $user->profile?->longitude ? floatval($user->profile->longitude) : null,
                'created_at'        => $user->created_at ? $user->created_at->format('Y-m-d H:i') : '—',
            ];
        });

        return response()->json([
            'users' => [
                'data'         => $users,
                'next_page'    => $paginator->hasMorePages() ? $paginator->currentPage() + 1 : null,
                'current_page' => $paginator->currentPage(),
            ],
        ]);
    }

    public function apiAppUserCart(Request $request, $id)
    {
        $paginator = \App\Models\CustomerCart::with('product')
            ->where('user_id', $id)
            ->latest()
            ->orderByDesc('id')
            ->simplePaginate(15);

        $items = collect($paginator->items())->map(function($cart) {
            $product = $cart->product;
            if (!$product || $product->is_hidden) return null;
            
            $offer = $product->activeOffer;
            $price = $offer ? $offer->offer_price : floatval($product->price);

            $media = $product->getFirstMedia('products');
            $imageUrl = $media ? route('app-storage.show', ['id' => $media->id, 'filename' => $media->file_name]) : null;
            
            return [
                'id'                     => $product->id,
                'name'                   => $product->name,
                'price'                  => floatval($price),
                'image_url'              => $imageUrl,
                'unit'                   => $product->unit,
                'quantity'               => $cart->quantity,
            ];
        })->filter()->values();

        return response()->json([
            'cart' => [
                'data'         => $items,
                'next_page'    => $paginator->hasMorePages() ? $paginator->currentPage() + 1 : null,
                'current_page' => $paginator->currentPage(),
            ],
        ]);
    }

    public function apiAppUserCartDelete(Request $request, $id, $productId)
    {
        $deleted = \App\Models\CustomerCart::where('user_id', $id)
            ->where('product_id', $productId)
            ->delete();

        if ($deleted) {
            return response()->json(['success' => true, 'message' => 'تم حذف المنتج من السلة بنجاح']);
        }
        return response()->json(['success' => false, 'message' => 'لم يتم العثور على المنتج في السلة'], 404);
    }

    public function apiAppUserCartUpdate(Request $request, $id, $productId)
    {
        $request->validate([
            'quantity' => 'nullable|numeric|min:0',
            'delta' => 'nullable|numeric',
        ]);

        $product = \App\Models\Product::visible()->find($productId);
        if (!$product) {
            return response()->json(['success' => false, 'message' => 'المنتج غير موجود أو مخفي'], 404);
        }

        $cart = \App\Models\CustomerCart::where('user_id', $id)->where('product_id', $productId)->first();
        $currentQty = $cart ? floatval($cart->quantity) : 0;

        if ($request->has('delta')) {
            $quantity = $currentQty + floatval($request->delta);
        } elseif ($request->has('quantity')) {
            $quantity = floatval($request->quantity);
        } else {
            $quantity = $currentQty + 1;
        }

        if ($quantity <= 0) {
            if ($cart) {
                $cart->delete();
            }
            return response()->json(['success' => true, 'message' => 'تم حذف المنتج من السلة']);
        }

        if ($product->stock < $quantity) {
            return response()->json([
                'success' => false, 
                'message' => "الكمية المطلوبة ({$quantity}) غير متوفرة في المخزن، المتاح فقط {$product->stock}"
            ], 422);
        }

        if (!$cart) {
            $cart = \App\Models\CustomerCart::create([
                'user_id' => $id,
                'product_id' => $productId,
                'quantity' => $quantity,
            ]);
        } else {
            $cart->update(['quantity' => $quantity]);
        }

        return response()->json([
            'success' => true,
            'message' => 'تم تحديث السلة بنجاح',
            'quantity' => $cart->quantity
        ]);
    }

    public function apiAppUserCartCheckout(Request $request, $id)
    {
        $user = User::with(['profile.region', 'customerCarts.product.activeOffer'])->find($id);
        if (!$user) {
            return response()->json(['success' => false, 'message' => 'العميل غير موجود'], 404);
        }

        $cartItems = $user->customerCarts;
        if ($cartItems->isEmpty()) {
            return response()->json(['success' => false, 'message' => 'سلة العميل فارغة'], 422);
        }

        DB::beginTransaction();
        try {
            $totalPrice = 0;
            $totalProfit = 0;
            $orderProducts = [];

            foreach ($cartItems as $cart) {
                $product = $cart->product;
                if (!$product || $product->is_hidden) continue;

                $qty = floatval($cart->quantity);
                if ($qty <= 0) continue;

                if ($product->stock < $qty) {
                    DB::rollBack();
                    return response()->json([
                        'success' => false,
                        'message' => "الكمية المطلوبة من المنتج '{$product->name}' غير متوفرة بالمخزن، المتاح فقط {$product->stock}"
                    ], 422);
                }

                $offer = $product->activeOffer;
                $unitPrice = $offer ? floatval($offer->offer_price) : $product->getEffectiveAppPrice();
                $itemTotal = $unitPrice * $qty;
                $costPrice = floatval($product->cost_price ?? 0);
                $itemProfit = ($unitPrice - $costPrice) * $qty;

                $totalPrice += $itemTotal;
                $totalProfit += $itemProfit;

                $orderProducts[] = [
                    'product' => $product,
                    'quantity' => $qty,
                    'unit_price' => $unitPrice,
                    'total_price' => $itemTotal,
                ];
            }

            if (empty($orderProducts)) {
                DB::rollBack();
                return response()->json(['success' => false, 'message' => 'لا توجد منتجات صالحة في السلة'], 422);
            }

            $firstProduct = $orderProducts[0]['product'];
            $previousBalance = \App\Models\CustomerTransaction::where('user_id', $user->id)->sum('amount');

            $order = \App\Models\Order::create([
                'user_id'          => $user->id,
                'product_id'       => $firstProduct->id,
                'total_price'      => $totalPrice,
                'status'           => 'pending',
                'profit'           => $totalProfit,
                'payment_type'     => 'آجل',
                'paid_amount'      => 0,
                'notes'            => 'تم إتمام الطلب من إدارة النظام (السلال النشطة)',
                'source'           => 'app',
                'previous_balance' => $previousBalance,
            ]);

            foreach ($orderProducts as $item) {
                $p = $item['product'];
                $qty = $item['quantity'];

                DB::table('products_orders')->insert([
                    'order_id'    => $order->id,
                    'product_id'  => $p->id,
                    'quantity'    => $qty,
                    'price'       => $item['unit_price'],
                    'total_price' => $item['total_price'],
                    'created_at'  => now(),
                    'updated_at'  => now(),
                ]);

                $p->decrement('stock', $qty);
                if ($p->stock <= 0) {
                    $p->update(['is_available_on_app' => false]);
                }
            }

            // Customer transaction (debt)
            $orderLabel = '#ORD-' . str_pad($order->id, 4, '0', STR_PAD_LEFT);
            \App\Models\CustomerTransaction::create([
                'user_id'     => $user->id,
                'order_id'    => $order->id,
                'amount'      => $totalPrice,
                'description' => "طلب من السلة النشطة عبر لوحة الإدارة {$orderLabel} - دين بقيمة " . number_format($totalPrice, 2) . ' ج.م',
            ]);

            // Clear the customer's cart
            \App\Models\CustomerCart::where('user_id', $user->id)->delete();

            DB::commit();

            return response()->json([
                'success' => true,
                'message' => 'تم إتمام الطلب بنجاح ونقله إلى صفحة الطلبات برقم ' . $orderLabel,
                'order_id' => $order->id,
            ]);
        } catch (\Exception $e) {
            DB::rollBack();
            Log::error("Failed to checkout cart for user {$id}: " . $e->getMessage());
            return response()->json(['success' => false, 'message' => 'حدث خطأ أثناء إتمام الطلب: ' . $e->getMessage()], 500);
        }
    }

    public function apiAppUserCartClear(Request $request, $id)
    {
        \App\Models\CustomerCart::where('user_id', $id)->delete();
        return response()->json(['success' => true, 'message' => 'تم تفريغ السلة بنجاح']);
    }

    public function apiAppUserWishlist(Request $request, $id)
    {
        $paginator = \App\Models\Wishlist::where('user_id', $id)
            ->whereHas('product', function ($q) {
                $q->where('is_available_on_app', true)->where('is_hidden', false);
            })
            ->with('product')
            ->latest()
            ->orderByDesc('id')
            ->simplePaginate(15);

        $items = collect($paginator->items())->map(function($wishlist) {
            $product = $wishlist->product;
            if (!$product) return null;

            $price = $product->price;

            $media = $product->getFirstMedia('products');
            $imageUrl = $media ? route('app-storage.show', ['id' => $media->id, 'filename' => $media->file_name]) : null;

            return [
                'id'                     => $product->id,
                'name'                   => $product->name,
                'price'                  => floatval($price),
                'image_url'              => $imageUrl,
                'unit'                   => $product->unit,
            ];
        })->filter()->values();

        return response()->json([
            'wishlist' => [
                'data'         => $items,
                'next_page'    => $paginator->hasMorePages() ? $paginator->currentPage() + 1 : null,
                'current_page' => $paginator->currentPage(),
            ],
        ]);
    }
    public function apiActiveCarts(Request $request)
    {
        // Get all users who have at least one cart item
        // Group by user, order by the latest cart item updated_at descending
        $query = User::whereHas('customerCarts')
            ->with(['profile.region', 'customerCarts' => function($q) {
                $q->orderBy('updated_at', 'desc');
            }, 'customerCarts.product.media', 'customerCarts.product.activeOffer'])
            ->select('users.*');

        if ($regionId = $request->input('region_id')) {
            if ($regionId !== 'all') {
                $query->whereHas('profile', function($pq) use ($regionId) {
                    $pq->where('region_id', $regionId);
                });
            }
        }

        if ($search = $request->input('search')) {
            $query->where(function($q) use ($search) {
                $q->where('name', 'like', "%{$search}%")
                  ->orWhere('email', 'like', "%{$search}%")
                  ->orWhereHas('profile', function($pq) use ($search) {
                      $pq->where('phone_number', 'like', "%{$search}%")
                        ->orWhere('shop_name', 'like', "%{$search}%")
                        ->orWhere('address', 'like', "%{$search}%")
                        ->orWhereHas('region', function($rq) use ($search) {
                            $rq->where('name', 'like', "%{$search}%");
                        });
                  });
            });
        }

        $query->orderByDesc(
            \App\Models\CustomerCart::select('updated_at')
                ->whereColumn('user_id', 'users.id')
                ->orderByDesc('updated_at')
                ->limit(1)
        );

        $readyStatus = $request->input('ready_status', 'all');

        $allUsers = $query->get();

        $activeCarts = $allUsers->map(function($user) {
            $latestCartItemDate = $user->customerCarts->first()?->updated_at;

            $items = $user->customerCarts->map(function($cart) {
                $product = $cart->product;
                if (!$product || $product->is_hidden) return null;

                $offer = $product->activeOffer;
                $price = $offer ? floatval($offer->offer_price) : $product->getEffectiveAppPrice();
                $costPrice = floatval($product->cost_price ?? 0);

                $media = $product->getFirstMedia('products');
                $imageUrl = $media ? route('app-storage.show', ['id' => $media->id, 'filename' => $media->file_name]) : null;

                $quantity = floatval($cart->quantity);
                $subtotal = round($price * $quantity, 2);
                $profit = round(($price - $costPrice) * $quantity, 2);

                return [
                    'id' => $product->id,
                    'name' => $product->name,
                    'price' => $price,
                    'cost_price' => $costPrice,
                    'original_price' => $product->getEffectiveAppPrice(),
                    'has_offer' => $offer !== null,
                    'image_url' => $imageUrl,
                    'quantity' => $cart->quantity,
                    'unit' => $product->unit,
                    'subtotal' => $subtotal,
                    'profit' => $profit,
                ];
            })->filter()->values();

            $totalQuantity = $items->sum(function($item) {
                return floatval($item['quantity']);
            });

            $totalPrice = round($items->sum(function($item) {
                return floatval($item['subtotal']);
            }), 2);

            $totalProfit = round($items->sum(function($item) {
                return floatval($item['profit']);
            }), 2);

            // Region limits calculation
            $region = $user->profile?->region;
            if (!$region && $user->profile?->address) {
                $addressText = $user->profile->address;
                $region = \App\Models\Region::all()->first(function($r) use ($addressText) {
                    return str_contains($addressText, $r->name);
                });
            }

            $minOrderTotal = $region ? floatval($region->min_order_total) : 0;
            $minProductsCount = $region ? intval($region->min_products_count) : 0;

            $remainingTotal = max(0, $minOrderTotal - $totalPrice);
            $remainingProductsCount = max(0, $minProductsCount - $items->count());
            $isLimitMet = ($minOrderTotal <= 0 || $totalPrice >= $minOrderTotal) && 
                          ($minProductsCount <= 0 || $items->count() >= $minProductsCount);
            
            return [
                'user' => [
                    'id' => $user->id,
                    'name' => $user->name,
                    'email' => $user->email ?? '—',
                    'phone' => $user->profile?->phone_number ?? '—',
                    'shop_name' => $user->profile?->shop_name ?? '—',
                    'address' => $user->profile?->address ?? '—',
                    'region' => $region?->name ?? '—',
                    'region_id' => $region?->id ?? $user->profile?->region_id,
                    'category_of_place' => $user->profile?->category_of_place ?? '—',
                    'registered_from_app' => !empty($user->password),
                ],
                'region_limits' => [
                    'region_name' => $region?->name ?? 'غير محددة',
                    'min_order_total' => $minOrderTotal,
                    'min_products_count' => $minProductsCount,
                    'remaining_total' => round($remainingTotal, 2),
                    'remaining_products_count' => $remainingProductsCount,
                    'is_limit_met' => $isLimitMet,
                    'has_limits' => ($minOrderTotal > 0 || $minProductsCount > 0),
                ],
                'last_added_date' => $latestCartItemDate ? $latestCartItemDate->locale('ar')->translatedFormat('j F Y g:i a') : '—',
                'items_count' => $items->count(),
                'total_quantity' => $totalQuantity,
                'total_price' => $totalPrice,
                'total_profit' => $totalProfit,
                'items' => $items,
            ];
        })->filter(fn($c) => $c['items_count'] > 0)->values();

        $totalAll = $activeCarts->count();
        $totalReady = $activeCarts->filter(fn($c) => !empty($c['region_limits']['is_limit_met']))->count();
        $totalNotReady = $totalAll - $totalReady;

        if ($readyStatus === 'ready') {
            $filteredCarts = $activeCarts->filter(fn($c) => !empty($c['region_limits']['is_limit_met']))->values();
        } elseif ($readyStatus === 'not_ready') {
            $filteredCarts = $activeCarts->filter(fn($c) => empty($c['region_limits']['is_limit_met']))->values();
        } else {
            $filteredCarts = $activeCarts;
        }

        $perPage = intval($request->input('per_page', 15));
        if ($perPage <= 0 || $perPage > 100) {
            $perPage = 15;
        }

        $page = intval($request->input('page', 1));
        if ($page < 1) $page = 1;

        $itemsForPage = $filteredCarts->slice(($page - 1) * $perPage, $perPage)->values();
        $hasNextPage = ($page * $perPage) < $filteredCarts->count();
        $nextPage = $hasNextPage ? $page + 1 : null;

        return response()->json([
            'active_carts' => [
                'data' => $itemsForPage,
                'next_page' => $nextPage,
                'current_page' => $page,
                'has_more' => $hasNextPage,
                'total_count' => $filteredCarts->count(),
            ],
            'counts' => [
                'all' => $totalAll,
                'ready' => $totalReady,
                'not_ready' => $totalNotReady,
            ],
            'total_count' => $filteredCarts->count(),
        ]);
    }
}
