<?php

namespace App\Http\Controllers;

use Illuminate\Http\Request;
use App\Models\Product;
use App\Models\Category;
use App\Models\Cart;
use App\Models\CustomerCart;
use App\Models\Offer;
use App\Models\PendingCart;
use App\Models\PendingCartItem;
use App\Models\Wishlist;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;
use Inertia\Inertia;
use App\Imports\SimpleArrayImport;
use Maatwebsite\Excel\Facades\Excel;
use App\Exports\ProductsExport;

class ProductsController extends Controller
{
    private function parseExportColumns($rawColumns): array
    {
        $defaultColumns = [
            'id'           => true,
            'name'         => true,
            'category'     => true,
            'cost_price'   => true,
            'price'        => true,
            'stock'        => true,
            'unit'         => false,
            'stock_status' => true,
            'app_status'   => true,
        ];

        if (empty($rawColumns)) {
            return $defaultColumns;
        }

        if (is_array($rawColumns)) {
            if (array_is_list($rawColumns)) {
                $columns = [];
                foreach ($defaultColumns as $key => $val) {
                    $columns[$key] = in_array($key, $rawColumns);
                }
                return $columns;
            } else {
                return array_merge($defaultColumns, array_map('boolval', $rawColumns));
            }
        }

        return $defaultColumns;
    }

    public function exportExcel(Request $request)
    {
        $categoryIds = $request->input('category_ids', []);
        $stockStatus = $request->input('stock_status', 'all');
        $appStatus = $request->input('app_status', 'all');
        $columns = $this->parseExportColumns($request->input('columns'));

        return Excel::download(
            new ProductsExport($categoryIds, $stockStatus, $appStatus, $columns),
            'products-report.xlsx'
        );
    }

    public function printView(Request $request)
    {
        $categoryIds = $request->input('category_ids', []);
        $stockStatus = $request->input('stock_status', 'all');
        $appStatus = $request->input('app_status', 'all');
        $columns = $this->parseExportColumns($request->input('columns'));

        $query = Product::visible()->with('category')->orderBy('id', 'asc');
        
        if (!empty($categoryIds) && $categoryIds[0] !== 'all') {
            $validIds = array_filter($categoryIds, fn($id) => $id !== 'all' && is_numeric($id));
            if (!empty($validIds)) {
                $query->whereIn('category_id', $validIds);
            }
        }

        if ($stockStatus === 'out_of_stock') {
            $query->where('stock', '<=', 0);
        } elseif ($stockStatus === 'in_stock') {
            $query->where('stock', '>', 0);
        }

        if ($appStatus === 'available') {
            $query->where('is_available_on_app', 1);
        } elseif ($appStatus === 'unavailable') {
            $query->where(function($q) {
                $q->where('is_available_on_app', 0)->orWhereNull('is_available_on_app');
            });
        }

        $products = $query->get();
        $groupedProducts = $products->groupBy(function($product) {
            return $product->category ? $product->category->name : 'بدون تصنيف';
        });

        return view('print.products', compact('products', 'groupedProducts', 'columns', 'stockStatus', 'appStatus'));
    }

    private function formatProduct(Product $product, bool $isAppRequest = false): array
    {
        $media = $product->getFirstMedia('products');
        $imageUrl = $media ? route('app-storage.show', ['id' => $media->id, 'filename' => $media->file_name]) : null;
        $activeOffer = $product->relationLoaded('activeOffer') ? $product->activeOffer : null;
        $pricing = $product->toPricingArray();

        $data = [
            'id'                      => $product->id,
            'name'                    => $product->name,
            'barcode'                 => $product->barcode,
            'price'                   => $isAppRequest ? $product->getEffectiveAppPrice() : $pricing['wholesale_price'],
            'wholesale_price'         => $pricing['wholesale_price'],
            'retail_price'            => $pricing['retail_price'],
            'super_wholesale_price'   => $pricing['super_wholesale_price'],
            'app_price'               => $pricing['app_price'],
            'min_price'               => $pricing['min_price'],
            'cost_price'              => floatval($product->cost_price),
            'description'             => $product->description,
            'is_available_on_app'     => (bool) $product->is_available_on_app,
            'is_hidden'               => (bool) $product->is_hidden,
            'max_app_order_quantity'  => $product->max_app_order_quantity !== null ? intval($product->max_app_order_quantity) : null,
            'stock'                   => floatval($product->stock),
            'unit'                    => $product->unit,
            'number_of_items_in_unit' => intval($product->number_of_items_in_unit),
            'category_id'             => $product->category_id,
            'category_name'           => $product->category ? $product->category->name : 'بدون قسم',
            'image_url'               => $imageUrl,
        ];

        if ($product->relationLoaded('activeOffer')) {
            $data['active_offer'] = $activeOffer ? [
                'id'                  => $activeOffer->id,
                'offer_price'         => floatval($activeOffer->offer_price),
                'original_price'      => floatval($activeOffer->original_price),
                'discount_percentage' => $activeOffer->original_price > 0 ? round((1 - $activeOffer->offer_price / $activeOffer->original_price) * 100) : 0,
                'expires_at'          => $activeOffer->expires_at->toIso8601String(),
                'offer_max_quantity'  => $activeOffer->offer_max_quantity,
            ] : null;
        }

        return $data;
    }

    public function index(Request $request){
        $search = $request->input('search');
        $categoryId = $request->input('category_id');
        
        $query = Product::visible()->with(['category', 'media']);
        
        if ($search) {
            $normalizedSearch = Product::normalizeBarcode($search) ?? $search;
            $query->where(function($q) use ($search, $normalizedSearch) {
                $q->where('name', 'like', '%' . $search . '%')
                  ->orWhere('description', 'like', '%' . $search . '%')
                  ->orWhere('barcode', 'like', '%' . $normalizedSearch . '%');
            });
        }
        
        if ($categoryId && $categoryId !== 'all' && $categoryId !== 'الكل') {
            if (is_numeric($categoryId)) {
                $query->where('category_id', $categoryId);
            } else {
                $query->whereHas('category', function($q) use ($categoryId) {
                    $q->where('name', $categoryId);
                });
            }
        }
        
        $paginator = $query->simplePaginate(18);
        
        $products = collect($paginator->items())->map(fn($product) => $this->formatProduct($product));
        
        $categories = Category::all(['id', 'name']);
        
        return Inertia::render('products/Index', [
            'products' => [
                'data'         => $products,
                'next_page'    => $paginator->hasMorePages() ? $paginator->currentPage() + 1 : null,
                'current_page' => $paginator->currentPage(),
            ],
            'total_count' => Product::visible()->count(),
            'categories'  => $categories,
            'filters'     => [
                'search'      => $search,
                'category_id' => $categoryId
            ]
        ]);
    }

    private function findBelowCostPriceErrors(float $costPrice, array $prices): array
    {
        if ($costPrice <= 0) {
            return [];
        }

        $labels = [
            'wholesale_price'       => 'سعر الجملة (الافتراضي)',
            'retail_price'          => 'سعر التجزئة',
            'super_wholesale_price' => 'جملة الجملة',
            'app_price'             => 'سعر التطبيق',
            'min_price'             => 'الحد الأدنى',
        ];

        $errors = [];
        foreach ($labels as $field => $label) {
            if (!array_key_exists($field, $prices) || $prices[$field] === null || $prices[$field] === '') {
                continue;
            }
            $val = floatval($prices[$field]);
            if ($val < $costPrice - 0.0001) {
                $loss = number_format($costPrice - $val, 2, '.', '');
                $costFmt = number_format($costPrice, 2, '.', '');
                $valFmt = number_format($val, 2, '.', '');
                $msg = "{$label} ({$valFmt} ج.م) أقل من سعر التكلفة ({$costFmt} ج.م) بخسارة {$loss} ج.م!";
                $errors[$field] = $msg;
                if ($field === 'wholesale_price') {
                    $errors['price'] = $msg;
                }
            }
        }

        return $errors;
    }

    public function store(Request $request){
        $request->validate([
            'name'                   => 'required|string|max:255',
            'price'                  => 'required_without:wholesale_price|nullable|numeric|min:0',
            'wholesale_price'        => 'required_without:price|nullable|numeric|min:0',
            'retail_price'           => 'nullable|numeric|min:0',
            'super_wholesale_price'  => 'nullable|numeric|min:0',
            'app_price'              => 'nullable|numeric|min:0',
            'min_price'              => 'nullable|numeric|min:0',
            'cost_price'             => 'nullable|numeric|min:0',
            'stock'                  => 'required|numeric|min:0',
            'unit'                   => 'required|exists:units,name',
            'number_of_items_in_unit'=> 'required|integer|min:1',
            'category_id'            => 'required|exists:categories,id',
            'description'            => 'nullable|string',
            'image'                  => 'nullable',
        ]);
        if($request->cost_price == 0){
            session()->flash('error', 'سعر التكلفة يجب أن يكون أكبر من 0!');
            return redirect()->back();
        }
        $wholesalePrice = $request->filled('wholesale_price') ? floatval($request->wholesale_price) : floatval($request->price);
        $costPrice = floatval($request->cost_price ?? 0);
        $belowCostErrors = $this->findBelowCostPriceErrors($costPrice, [
            'wholesale_price'       => $wholesalePrice,
            'retail_price'          => $request->filled('retail_price') ? floatval($request->retail_price) : null,
            'super_wholesale_price' => $request->filled('super_wholesale_price') ? floatval($request->super_wholesale_price) : null,
            'app_price'             => $request->filled('app_price') ? floatval($request->app_price) : null,
            'min_price'             => $request->filled('min_price') ? floatval($request->min_price) : null,
        ]);
        if (!empty($belowCostErrors)) {
            throw \Illuminate\Validation\ValidationException::withMessages($belowCostErrors);
        }
        $product = Product::create([
            'name'                   => $request->name,
            'price'                  => $wholesalePrice,
            'wholesale_price'        => $wholesalePrice,
            'retail_price'           => $request->filled('retail_price') ? floatval($request->retail_price) : null,
            'super_wholesale_price'  => $request->filled('super_wholesale_price') ? floatval($request->super_wholesale_price) : null,
            'app_price'              => $request->filled('app_price') ? floatval($request->app_price) : null,
            'min_price'              => $request->filled('min_price') ? floatval($request->min_price) : null,
            'cost_price'             => $request->cost_price ?? 0,
            'stock'                  => $request->stock,
            'unit'                   => $request->unit,
            'number_of_items_in_unit'=> $request->number_of_items_in_unit,
            'category_id'            => $request->category_id,
            'description'            => $request->description,
        ]);
        
        if ($request->hasFile('image')) {
            $product->addMediaFromRequest('image')->toMediaCollection('products');
        }
        
        session()->flash('success', 'تم إضافة المنتج بنجاح!');
        return redirect()->route('products');
    }

    public function update(Request $request, $id){
        $request->validate([
            'name'                   => 'required|string|max:255',
            'price'                  => 'required_without:wholesale_price|nullable|numeric|min:0',
            'wholesale_price'        => 'required_without:price|nullable|numeric|min:0',
            'retail_price'           => 'nullable|numeric|min:0',
            'super_wholesale_price'  => 'nullable|numeric|min:0',
            'app_price'              => 'nullable|numeric|min:0',
            'min_price'              => 'nullable|numeric|min:0',
            'cost_price'             => 'nullable|numeric|min:0',
            'stock'                  => 'required|numeric|min:0',
            'unit'                   => 'required|exists:units,name',
            'number_of_items_in_unit'=> 'required|integer|min:1',
            'category_id'            => 'required|exists:categories,id',
            'description'            => 'nullable|string',
            'image'                  => 'nullable',
        ]);
        
        $product = Product::findOrFail($id);
        $wholesalePrice = $request->filled('wholesale_price') ? floatval($request->wholesale_price) : floatval($request->price);
        $costPrice = floatval($request->cost_price ?? 0);
        $belowCostErrors = $this->findBelowCostPriceErrors($costPrice, [
            'wholesale_price'       => $wholesalePrice,
            'retail_price'          => $request->filled('retail_price') ? floatval($request->retail_price) : null,
            'super_wholesale_price' => $request->filled('super_wholesale_price') ? floatval($request->super_wholesale_price) : null,
            'app_price'             => $request->filled('app_price') ? floatval($request->app_price) : null,
            'min_price'             => $request->filled('min_price') ? floatval($request->min_price) : null,
        ]);
        if (!empty($belowCostErrors)) {
            throw \Illuminate\Validation\ValidationException::withMessages($belowCostErrors);
        }
        $product->update([
            'name'                   => $request->name,
            'price'                  => $wholesalePrice,
            'wholesale_price'        => $wholesalePrice,
            'retail_price'           => $request->filled('retail_price') ? floatval($request->retail_price) : null,
            'super_wholesale_price'  => $request->filled('super_wholesale_price') ? floatval($request->super_wholesale_price) : null,
            'app_price'              => $request->filled('app_price') ? floatval($request->app_price) : null,
            'min_price'              => $request->filled('min_price') ? floatval($request->min_price) : null,
            'cost_price'             => $request->cost_price ?? 0,
            'stock'                  => $request->stock,
            'unit'                   => $request->unit,
            'number_of_items_in_unit'=> $request->number_of_items_in_unit,
            'category_id'            => $request->category_id,
            'description'            => $request->description,
        ]);
        
        if ($request->hasFile('image')) {
            $product->clearMediaCollection('products');
            $product->addMediaFromRequest('image')->toMediaCollection('products');
        }
        
        session()->flash('success', 'تم تحديث المنتج بنجاح!');
        return redirect()->route('products');
    }

    public function destroy($id){
        $product = Product::findOrFail($id);

        // Block deletion if the product exists in any sales order
        $inOrders = \Illuminate\Support\Facades\DB::table('products_orders')
            ->where('product_id', $id)->exists();
        if ($inOrders) {
            session()->flash('error', 'لا يمكن حذف هذا المنتج لأنه مرتبط بطلبات مبيعات مسجلة!');
            return redirect()->route('products');
        }

        // Block deletion if the product exists in any supplier received order
        $inReceivedOrders = \Illuminate\Support\Facades\DB::table('received_order_items')
            ->where('product_id', $id)->exists();
        if ($inReceivedOrders) {
            session()->flash('error', 'لا يمكن حذف هذا المنتج لأنه مرتبط بطلبات استلام من موردين!');
            return redirect()->route('products');
        }

        try {
            $product->clearMediaCollection('products');
            $product->delete();
            session()->flash('success', 'تم حذف المنتج بنجاح!');
        } catch (\Exception $e) {
            \Log::error("Failed to delete product {$id}: " . $e->getMessage());
            session()->flash('error', 'حدث خطأ أثناء حذف المنتج: ' . $e->getMessage());
        }
        return redirect()->route('products');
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
            set_time_limit(0);
            $import = new SimpleArrayImport();
            Excel::import($import, $file);
            $rows = $import->getData();
            if (empty($rows)) {
                session()->flash('error', 'الملف فارغ أو غير صالح!');
                return redirect()->back();
            }

            $header = array_shift($rows);
            $header = array_map(function($h) {
                return trim(preg_replace('/[\x00-\x1F\x7F-\x9F\xEF\xBB\xBF]/', '', $h ?? ''));
            }, $header);

            $map = [];
            foreach ($header as $index => $col) {
                $colLower = strtolower($col);
                if ($colLower === 'name' || $col === 'الاسم' || $col === 'اسم المنتج') {
                    $map['name'] = $index;
                } elseif ($colLower === 'barcode' || $col === 'الباركود' || $col === 'كود المنتج' || $col === 'باركود') {
                    $map['barcode'] = $index;
                } elseif ($colLower === 'price' || $col === 'السعر' || $col === 'سعر البيع') {
                    $map['price'] = $index;
                } elseif ($colLower === 'cost_price' || $col === 'سعر التكلفة' || $col === 'تكلفة' || $col === 'سعر الشراء') {
                    $map['cost_price'] = $index;
                } elseif ($colLower === 'category' || $col === 'التصنيف' || $col === 'القسم') {
                    $map['category'] = $index;
                } elseif ($colLower === 'stock' || $col === 'المخزون' || $col === 'الكمية') {
                    $map['stock'] = $index;
                } elseif ($colLower === 'unit' || $col === 'الوحدة') {
                    $map['unit'] = $index;
                } elseif ($colLower === 'number_of_items_in_unit' || $colLower === 'items_in_unit' || $col === 'القطع داخل الوحدة' || $col === 'عدد القطع') {
                    $map['number_of_items_in_unit'] = $index;
                } elseif ($colLower === 'description' || $col === 'الوصف' || $col === 'تفاصيل') {
                    $map['description'] = $index;
                }
            }

            if (!isset($map['name']) || !isset($map['price']) || !isset($map['category'])) {
                session()->flash('error', 'تنسيق الملف غير صحيح! يجب أن يحتوي الملف على الأعمدة المطلوبة: "name", "price", "category" (أو بالعربية: "الاسم"، "السعر"، "التصنيف").');
                return redirect()->back();
            }

            $imported = 0;
            $skipped  = 0;
            $defaultUnit = \App\Models\Unit::query()->value('name') ?: 'علبة';
            $seenBarcodes = array_flip(
                Product::whereNotNull('barcode')->pluck('barcode')->all()
            );

            \Illuminate\Support\Facades\DB::beginTransaction();
            foreach ($rows as $row) {
                if (empty($row) || !isset($row[$map['name']]) || !isset($row[$map['price']]) || !isset($row[$map['category']])) {
                    $skipped++;
                    continue;
                }

                $name         = trim($row[$map['name']] ?? '');
                $priceInput   = trim($row[$map['price']] ?? '');
                $price        = floatval($priceInput);
                $categoryName = trim($row[$map['category']] ?? '');

                if (!$name || !$priceInput || !$categoryName) {
                    $skipped++;
                    continue;
                }

                $rawBarcode     = isset($map['barcode']) && isset($row[$map['barcode']]) ? (string) $row[$map['barcode']] : null;
                $barcode        = Product::normalizeBarcode($rawBarcode);
                if ($barcode !== null && isset($seenBarcodes[$barcode])) {
                    $barcode = null;
                }
                if ($barcode === null) {
                    $barcode = Product::generateUniqueBarcode();
                    while (isset($seenBarcodes[$barcode])) {
                        $barcode = Product::buildInternalEan13((int) substr($barcode, 2, 10) + 1);
                    }
                }
                $seenBarcodes[$barcode] = true;

                $costPrice      = isset($map['cost_price']) && isset($row[$map['cost_price']]) ? floatval(trim($row[$map['cost_price']] ?? '0')) : 0;
                $stock          = isset($map['stock']) && isset($row[$map['stock']]) ? floatval(trim($row[$map['stock']] ?? '0')) : 0;
                $unit           = isset($map['unit']) && isset($row[$map['unit']]) ? trim($row[$map['unit']] ?? '') : $defaultUnit;
                if ($unit === '') { $unit = $defaultUnit; }
                \App\Models\Unit::firstOrCreate(['name' => $unit]);
                $numberOfItems  = isset($map['number_of_items_in_unit']) && isset($row[$map['number_of_items_in_unit']]) ? intval(trim($row[$map['number_of_items_in_unit']] ?? '1')) : 1;
                $description    = isset($map['description']) && isset($row[$map['description']]) ? trim($row[$map['description']] ?? '') : null;

                $category = Category::firstOrCreate(['name' => $categoryName]);

                Product::create([
                    'name'                   => $name,
                    'barcode'                => $barcode,
                    'price'                  => $price,
                    'cost_price'             => $costPrice,
                    'stock'                  => $stock,
                    'unit'                   => $unit,
                    'number_of_items_in_unit'=> $numberOfItems,
                    'category_id'            => $category->id,
                    'description'            => $description,
                ]);

                $imported++;
            }
            \Illuminate\Support\Facades\DB::commit();
            session()->flash('success', "تم استيراد {$imported} منتج بنجاح! تم تخطي {$skipped} منتجات بسبب بيانات غير مكتملة.");
        } catch (\Exception $e) {
            \Illuminate\Support\Facades\DB::rollBack();
            \Log::error("Failed to import products: " . $e->getMessage());
            session()->flash('error', 'حدث خطأ أثناء استيراد المنتجات: ' . $e->getMessage());
        }

        return redirect()->route('products');
    }

    private function applyProductFilters($query, Request $request, bool $forAppOrCustomer = false): void
    {
        $search = $request->input('search');
        $categoryId = $request->input('category_id');
        $stockStatus = $request->input('stock_status');
        $appStatus = $request->input('app_status');
        $sortBy = $request->input('sort_by', 'latest');

        if ($forAppOrCustomer) {
            $query->where('is_available_on_app', 1);
        } elseif ($appStatus === 'available') {
            $query->where('is_available_on_app', 1);
        } elseif ($appStatus === 'unavailable') {
            $query->where('is_available_on_app', 0);
        }

        if ($stockStatus === 'out_of_stock') {
            $query->where('stock', '<=', 0);
        } elseif ($stockStatus === 'low_stock') {
            $query->where('stock', '>', 0)->where('stock', '<=', 5);
        } elseif ($stockStatus === 'in_stock') {
            $query->where('stock', '>', 0);
        } elseif ($stockStatus === 'stock_desc') {
            $sortBy = 'stock_desc';
        }

        if ($search) {
            $normalizedSearch = Product::normalizeBarcode($search) ?? $search;
            $query->where(function ($q) use ($search, $normalizedSearch) {
                $q->where('name', 'like', '%' . $search . '%')
                  ->orWhere('description', 'like', '%' . $search . '%')
                  ->orWhere('barcode', 'like', '%' . $normalizedSearch . '%');
            });
        }

        if ($categoryId && $categoryId !== 'all' && $categoryId !== 'الكل') {
            if (is_numeric($categoryId)) {
                $query->where('category_id', $categoryId);
            } else {
                $query->whereHas('category', function ($q) use ($categoryId) {
                    $q->where('name', $categoryId);
                });
            }
        }

        if ($request->has('ids')) {
            $rawIds = $request->input('ids');
            $ids = is_array($rawIds) ? $rawIds : explode(',', $rawIds);
            $query->whereIn('id', array_filter(array_map('intval', $ids)));
        }

        if ($sortBy === 'stock_desc') {
            $query->orderByDesc('stock')->latest();
        } elseif ($sortBy === 'stock_asc') {
            $query->orderBy('stock')->latest();
        } else {
            $query->latest();
        }
    }

    public function apiIndex(Request $request)
    {
        $search = $request->input('search');
        $categoryId = $request->input('category_id');
        $forApp = $request->boolean('for_app');

        $query = Product::visible()->with(['category', 'media', 'activeOffer']);
        $isAppRequest = $forApp || ($request->user() && $request->user()->isCustomer());

        $this->applyProductFilters($query, $request, $isAppRequest);

        $visibleCount = Product::visible()->count();
        $hiddenCount = Product::hidden()->count();

        if ($request->boolean('all') || $request->has('ids')) {
            $itemsList = $query->get();
            $products = collect($itemsList)->map(fn($product) => $this->formatProduct($product, $isAppRequest));

            return response()->json([
                'products' => [
                    'data'         => $products,
                    'next_page'    => null,
                    'current_page' => 1,
                ],
                'total_count'  => $visibleCount,
                'hidden_count' => $hiddenCount,
                'categories'   => Category::all(['id', 'name']),
                'filters'      => ['search' => $search, 'category_id' => $categoryId]
            ]);
        }

        $paginator = $query->simplePaginate(18);
        $products = collect($paginator->items())->map(fn($product) => $this->formatProduct($product, $isAppRequest));

        return response()->json([
            'products' => [
                'data'         => $products,
                'next_page'    => $paginator->hasMorePages() ? $paginator->currentPage() + 1 : null,
                'current_page' => $paginator->currentPage(),
            ],
            'total_count'  => $visibleCount,
            'hidden_count' => $hiddenCount,
            'categories'   => Category::all(['id', 'name']),
            'filters'      => [
                'search'      => $search,
                'category_id' => $categoryId
            ]
        ]);
    }

    public function apiHidden(Request $request)
    {
        $search = $request->input('search');
        $categoryId = $request->input('category_id');

        $query = Product::hidden()->with(['category', 'media']);
        $this->applyProductFilters($query, $request, false);

        $paginator = $query->simplePaginate(18);
        $products = collect($paginator->items())->map(fn($product) => $this->formatProduct($product, false));

        return response()->json([
            'products' => [
                'data'         => $products,
                'next_page'    => $paginator->hasMorePages() ? $paginator->currentPage() + 1 : null,
                'current_page' => $paginator->currentPage(),
            ],
            'total_count' => Product::hidden()->count(),
            'categories'  => Category::all(['id', 'name']),
            'filters'     => [
                'search'      => $search,
                'category_id' => $categoryId,
            ]
        ]);
    }

    public function apiHide($id)
    {
        $product = Product::findOrFail($id);

        DB::transaction(function () use ($product) {
            $product->is_hidden = true;
            $product->is_available_on_app = false;
            $product->save();

            Offer::where('product_id', $product->id)->where('is_active', true)->update(['is_active' => false]);
            Cart::where('product_id', $product->id)->delete();
            CustomerCart::where('product_id', $product->id)->delete();
            Wishlist::where('product_id', $product->id)->delete();

            $affectedCartIds = PendingCartItem::where('product_id', $product->id)->pluck('pending_cart_id')->unique();
            if ($affectedCartIds->isNotEmpty()) {
                PendingCartItem::where('product_id', $product->id)->delete();
                foreach ($affectedCartIds as $pendingCartId) {
                    $remaining = PendingCartItem::where('pending_cart_id', $pendingCartId)->get();
                    if ($remaining->isEmpty()) {
                        PendingCart::where('id', $pendingCartId)->delete();
                    } else {
                        PendingCart::where('id', $pendingCartId)->update([
                            'total'       => $remaining->sum(fn($i) => floatval($i->price) * floatval($i->quantity)),
                            'items_count' => $remaining->count(),
                        ]);
                    }
                }
            }
        });

        return response()->json([
            'success' => true,
            'message' => 'تم إخفاء المنتج ونقله إلى صفحة المنتجات المخفية بنجاح!',
        ]);
    }

    public function apiRestore($id)
    {
        $product = Product::findOrFail($id);
        $product->is_hidden = false;
        $product->save();

        return response()->json([
            'success' => true,
            'message' => 'تم استعادة المنتج وإظهاره بنجاح!',
        ]);
    }

    public function generateBarcode()
    {
        return response()->json([
            'barcode' => Product::generateUniqueBarcode(),
        ]);
    }

    public function apiFilter(Request $request)
    {
        return $this->apiIndex($request);
    }

    public function apiStore(Request $request)
    {
        $normalizedBarcode = Product::normalizeBarcode($request->input('barcode'));
        $request->merge(['barcode' => $normalizedBarcode]);

        $request->validate([
            'name'                   => 'required|string|max:255',
            'barcode'                => ['nullable', 'string', 'max:100', Rule::unique('products', 'barcode')],
            'price'                  => 'required_without:wholesale_price|nullable|numeric|min:0',
            'wholesale_price'        => 'required_without:price|nullable|numeric|min:0',
            'retail_price'           => 'nullable|numeric|min:0',
            'super_wholesale_price'  => 'nullable|numeric|min:0',
            'app_price'              => 'nullable|numeric|min:0',
            'min_price'              => 'nullable|numeric|min:0',
            'cost_price'             => 'nullable|numeric|min:0',
            'stock'                  => 'required|numeric|min:0',
            'unit'                   => 'required|exists:units,name',
            'number_of_items_in_unit'=> 'required|integer|min:1',
            'category_id'            => 'required|exists:categories,id',
            'description'            => 'nullable|string',
            'is_available_on_app'    => 'nullable',
            'max_app_order_quantity' => 'nullable|integer|min:1',
            'image'                  => 'nullable',
        ], [
            'barcode.unique' => 'هذا الباركود مستخدم بالفعل لمنتج آخر!',
        ]);

        if ($request->cost_price == 0) {
            return response()->json([
                'success' => false,
                'message' => 'سعر التكلفة يجب أن يكون أكبر من 0!'
            ], 422);
        }

        $wholesalePrice = $request->filled('wholesale_price') ? floatval($request->wholesale_price) : floatval($request->price);
        $costPrice = floatval($request->cost_price ?? 0);
        $belowCostErrors = $this->findBelowCostPriceErrors($costPrice, [
            'wholesale_price'       => $wholesalePrice,
            'retail_price'          => $request->filled('retail_price') ? floatval($request->retail_price) : null,
            'super_wholesale_price' => $request->filled('super_wholesale_price') ? floatval($request->super_wholesale_price) : null,
            'app_price'             => $request->filled('app_price') ? floatval($request->app_price) : null,
            'min_price'             => $request->filled('min_price') ? floatval($request->min_price) : null,
        ]);
        if (!empty($belowCostErrors)) {
            return response()->json([
                'success' => false,
                'message' => implode(' — ', array_unique(array_values($belowCostErrors))),
                'errors'  => $belowCostErrors,
            ], 422);
        }

        $product = Product::create([
            'name'                   => $request->name,
            'barcode'                => $normalizedBarcode,
            'price'                  => $wholesalePrice,
            'wholesale_price'        => $wholesalePrice,
            'retail_price'           => $request->filled('retail_price') ? floatval($request->retail_price) : null,
            'super_wholesale_price'  => $request->filled('super_wholesale_price') ? floatval($request->super_wholesale_price) : null,
            'app_price'              => $request->filled('app_price') ? floatval($request->app_price) : null,
            'min_price'              => $request->filled('min_price') ? floatval($request->min_price) : null,
            'cost_price'             => $request->cost_price ?? 0,
            'stock'                  => $request->stock,
            'unit'                   => $request->unit,
            'number_of_items_in_unit'=> $request->number_of_items_in_unit,
            'category_id'            => $request->category_id,
            'description'            => $request->description,
            'is_available_on_app'    => $request->boolean('is_available_on_app', true),
            'max_app_order_quantity' => $request->filled('max_app_order_quantity') ? intval($request->max_app_order_quantity) : null,
        ]);

        if ($request->hasFile('image')) {
            $product->addMediaFromRequest('image')->toMediaCollection('products');
        }

        $product->load(['category', 'media', 'activeOffer']);

        return response()->json([
            'success' => true,
            'message' => 'تم إضافة المنتج بنجاح!',
            'product' => $this->formatProduct($product),
        ]);
    }

    public function apiUpdate(Request $request, $id)
    {
        $normalizedBarcode = $request->has('barcode')
            ? Product::normalizeBarcode($request->input('barcode'))
            : null;
        if ($request->has('barcode')) {
            $request->merge(['barcode' => $normalizedBarcode]);
        }

        $request->validate([
            'name'                   => 'sometimes|required|string|max:255',
            'barcode'                => ['sometimes', 'nullable', 'string', 'max:100', Rule::unique('products', 'barcode')->ignore($id)],
            'price'                  => 'sometimes|nullable|numeric|min:0',
            'wholesale_price'        => 'sometimes|nullable|numeric|min:0',
            'retail_price'           => 'nullable|numeric|min:0',
            'super_wholesale_price'  => 'nullable|numeric|min:0',
            'app_price'              => 'nullable|numeric|min:0',
            'min_price'              => 'nullable|numeric|min:0',
            'cost_price'             => 'nullable|numeric|min:0',
            'stock'                  => 'nullable|numeric|min:0',
            'unit'                   => 'sometimes|required|exists:units,name',
            'number_of_items_in_unit'=> 'nullable|integer|min:1',
            'category_id'            => 'nullable|exists:categories,id',
            'description'            => 'nullable|string',
            'is_available_on_app'    => 'nullable',
            'max_app_order_quantity' => 'nullable|integer|min:1',
            'image'                  => 'nullable',
        ], [
            'barcode.unique' => 'هذا الباركود مستخدم بالفعل لمنتج آخر!',
        ]);

        $product = Product::findOrFail($id);

        $fields = [];
        if ($request->has('barcode')) {
            $fields['barcode'] = $normalizedBarcode ?: ($product->barcode ?: Product::generateUniqueBarcode($product->id));
        }
        if ($request->filled('wholesale_price')) {
            $wholesale = floatval($request->wholesale_price);
            $fields['wholesale_price'] = $wholesale;
            $fields['price'] = $wholesale;
        } elseif ($request->filled('price')) {
            $wholesale = floatval($request->price);
            $fields['price'] = $wholesale;
            $fields['wholesale_price'] = $wholesale;
        }
        if ($request->has('retail_price')) {
            $fields['retail_price'] = $request->filled('retail_price') ? floatval($request->retail_price) : null;
        }
        if ($request->has('super_wholesale_price')) {
            $fields['super_wholesale_price'] = $request->filled('super_wholesale_price') ? floatval($request->super_wholesale_price) : null;
        }
        if ($request->has('app_price')) {
            $fields['app_price'] = $request->filled('app_price') ? floatval($request->app_price) : null;
        }
        if ($request->has('min_price')) {
            $fields['min_price'] = $request->filled('min_price') ? floatval($request->min_price) : null;
        }
        if ($request->has('name')) {
            $fields['name'] = $request->name;
        }
        if ($request->has('cost_price')) {
            $fields['cost_price'] = $request->filled('cost_price') ? floatval($request->cost_price) : 0;
        }
        if ($request->has('stock')) {
            $fields['stock'] = floatval($request->stock);
        }
        if ($request->has('unit')) {
            $fields['unit'] = $request->unit;
        }
        if ($request->has('number_of_items_in_unit')) {
            $fields['number_of_items_in_unit'] = intval($request->number_of_items_in_unit);
        }
        if ($request->has('category_id')) {
            $fields['category_id'] = $request->category_id;
        }
        if ($request->has('description')) {
            $fields['description'] = $request->description;
        }
        if ($request->has('is_available_on_app')) {
            $fields['is_available_on_app'] = $request->boolean('is_available_on_app');
        }
        if ($request->has('max_app_order_quantity')) {
            $fields['max_app_order_quantity'] = $request->filled('max_app_order_quantity') ? intval($request->max_app_order_quantity) : null;
        }

        $priceRelatedKeys = ['cost_price', 'price', 'wholesale_price', 'retail_price', 'super_wholesale_price', 'app_price', 'min_price'];
        if ($request->hasAny($priceRelatedKeys)) {
            $effectiveCost = array_key_exists('cost_price', $fields) ? floatval($fields['cost_price']) : floatval($product->cost_price ?? 0);
            $effectivePrices = [
                'wholesale_price'       => array_key_exists('wholesale_price', $fields) ? $fields['wholesale_price'] : ($product->wholesale_price ?? $product->price),
                'retail_price'          => array_key_exists('retail_price', $fields) ? $fields['retail_price'] : $product->retail_price,
                'super_wholesale_price' => array_key_exists('super_wholesale_price', $fields) ? $fields['super_wholesale_price'] : $product->super_wholesale_price,
                'app_price'             => array_key_exists('app_price', $fields) ? $fields['app_price'] : $product->app_price,
                'min_price'             => array_key_exists('min_price', $fields) ? $fields['min_price'] : $product->min_price,
            ];
            $belowCostErrors = $this->findBelowCostPriceErrors($effectiveCost, $effectivePrices);
            if (!empty($belowCostErrors)) {
                return response()->json([
                    'success' => false,
                    'message' => implode(' — ', array_unique(array_values($belowCostErrors))),
                    'errors'  => $belowCostErrors,
                ], 422);
            }
        }

        if (!empty($fields)) {
            $product->update($fields);
        }

        if ($request->hasFile('image')) {
            $product->clearMediaCollection('products');
            $product->addMediaFromRequest('image')->toMediaCollection('products');
        }

        $product->load(['category', 'media', 'activeOffer']);

        return response()->json([
            'success' => true,
            'message' => 'تم تحديث المنتج بنجاح!',
            'product' => $this->formatProduct($product),
        ]);
    }

    public function apiDestroy($id)
    {
        $product = Product::findOrFail($id);

        $inOrders = \Illuminate\Support\Facades\DB::table('products_orders')
            ->where('product_id', $id)->exists();
        if ($inOrders) {
            return response()->json([
                'success'  => false,
                'can_hide' => true,
                'message'  => 'لا يمكن حذف هذا المنتج لأنه مرتبط بطلبات مبيعات مسجلة!'
            ], 422);
        }

        $inReceivedOrders = \Illuminate\Support\Facades\DB::table('received_order_items')
            ->where('product_id', $id)->exists();
        if ($inReceivedOrders) {
            return response()->json([
                'success'  => false,
                'can_hide' => true,
                'message'  => 'لا يمكن حذف هذا المنتج لأنه مرتبط بطلبات استلام من موردين!'
            ], 422);
        }

        try {
            $product->clearMediaCollection('products');
            $product->delete();
            return response()->json([
                'success' => true,
                'message' => 'تم حذف المنتج بنجاح!',
            ]);
        } catch (\Exception $e) {
            return response()->json([
                'success' => false,
                'message' => 'حدث خطأ أثناء حذف المنتج: ' . $e->getMessage(),
            ], 500);
        }
    }

    public function apiImport(Request $request)
    {
        $request->validate([
            'file' => 'required|file|max:5120',
        ]);

        $file = $request->file('file');
        $ext  = strtolower($file->getClientOriginalExtension());

        if (!in_array($ext, ['csv', 'xlsx', 'xls', 'txt'])) {
            return response()->json([
                'success' => false,
                'message' => 'امتداد الملف غير مدعوم. يرجى رفع ملف CSV أو Excel (xlsx/xls).'
            ], 422);
        }

        try {
            set_time_limit(0);
            $import = new SimpleArrayImport();
            Excel::import($import, $file);
            $rows = $import->getData();
            if (empty($rows)) {
                return response()->json(['success' => false, 'message' => 'الملف فارغ أو غير صالح!'], 422);
            }

            $header = array_shift($rows);
            $header = array_map(function($h) {
                return trim(preg_replace('/[\x00-\x1F\x7F-\x9F\xEF\xBB\xBF]/', '', $h ?? ''));
            }, $header);

            $map = [];
            foreach ($header as $index => $col) {
                $colLower = strtolower($col);
                if ($colLower === 'name' || $col === 'الاسم' || $col === 'اسم المنتج') {
                    $map['name'] = $index;
                } elseif ($colLower === 'barcode' || $col === 'الباركود' || $col === 'كود المنتج' || $col === 'باركود') {
                    $map['barcode'] = $index;
                } elseif ($colLower === 'price' || $col === 'السعر' || $col === 'سعر البيع') {
                    $map['price'] = $index;
                } elseif ($colLower === 'cost_price' || $col === 'سعر التكلفة' || $col === 'تكلفة' || $col === 'سعر الشراء') {
                    $map['cost_price'] = $index;
                } elseif ($colLower === 'category' || $col === 'التصنيف' || $col === 'القسم') {
                    $map['category'] = $index;
                } elseif ($colLower === 'stock' || $col === 'المخزون' || $col === 'الكمية') {
                    $map['stock'] = $index;
                } elseif ($colLower === 'unit' || $col === 'الوحدة') {
                    $map['unit'] = $index;
                } elseif ($colLower === 'number_of_items_in_unit' || $colLower === 'items_in_unit' || $col === 'القطع داخل الوحدة' || $col === 'عدد القطع') {
                    $map['number_of_items_in_unit'] = $index;
                } elseif ($colLower === 'description' || $col === 'الوصف' || $col === 'تفاصيل') {
                    $map['description'] = $index;
                }
            }

            if (!isset($map['name']) || !isset($map['price']) || !isset($map['category'])) {
                return response()->json([
                    'success' => false,
                    'message' => 'تنسيق الملف غير صحيح! يجب أن يحتوي الملف على الأعمدة المطلوبة: "name", "price", "category".'
                ], 422);
            }

            $imported = 0;
            $skipped  = 0;
            $defaultUnit = \App\Models\Unit::query()->value('name') ?: 'علبة';
            $seenBarcodes = array_flip(
                Product::whereNotNull('barcode')->pluck('barcode')->all()
            );

            \Illuminate\Support\Facades\DB::beginTransaction();
            foreach ($rows as $row) {
                if (empty($row) || !isset($row[$map['name']]) || !isset($row[$map['price']]) || !isset($row[$map['category']])) {
                    $skipped++;
                    continue;
                }

                $name         = trim($row[$map['name']] ?? '');
                $priceInput   = trim($row[$map['price']] ?? '');
                $price        = floatval($priceInput);
                $categoryName = trim($row[$map['category']] ?? '');

                if (!$name || !$priceInput || !$categoryName) {
                    $skipped++;
                    continue;
                }

                $rawBarcode     = isset($map['barcode']) && isset($row[$map['barcode']]) ? (string) $row[$map['barcode']] : null;
                $barcode        = Product::normalizeBarcode($rawBarcode);
                if ($barcode !== null && isset($seenBarcodes[$barcode])) {
                    $barcode = null;
                }
                if ($barcode === null) {
                    $barcode = Product::generateUniqueBarcode();
                    while (isset($seenBarcodes[$barcode])) {
                        $barcode = Product::buildInternalEan13((int) substr($barcode, 2, 10) + 1);
                    }
                }
                $seenBarcodes[$barcode] = true;

                $costPrice      = isset($map['cost_price']) && isset($row[$map['cost_price']]) ? floatval(trim($row[$map['cost_price']] ?? '0')) : 0;
                $stock          = isset($map['stock']) && isset($row[$map['stock']]) ? floatval(trim($row[$map['stock']] ?? '0')) : 0;
                $unit           = isset($map['unit']) && isset($row[$map['unit']]) ? trim($row[$map['unit']] ?? '') : $defaultUnit;
                if ($unit === '') { $unit = $defaultUnit; }
                \App\Models\Unit::firstOrCreate(['name' => $unit]);
                $numberOfItems  = isset($map['number_of_items_in_unit']) && isset($row[$map['number_of_items_in_unit']]) ? intval(trim($row[$map['number_of_items_in_unit']] ?? '1')) : 1;
                $description    = isset($map['description']) && isset($row[$map['description']]) ? trim($row[$map['description']] ?? '') : null;

                $category = Category::firstOrCreate(['name' => $categoryName]);

                Product::create([
                    'name'                   => $name,
                    'barcode'                => $barcode,
                    'price'                  => $price,
                    'cost_price'             => $costPrice,
                    'stock'                  => $stock,
                    'unit'                   => $unit,
                    'number_of_items_in_unit'=> $numberOfItems,
                    'category_id'            => $category->id,
                    'description'            => $description,
                ]);

                $imported++;
            }
            \Illuminate\Support\Facades\DB::commit();

            return response()->json([
                'success' => true,
                'message' => "تم استيراد {$imported} منتج بنجاح! تم تخطي {$skipped} منتجات بسبب بيانات غير مكتملة."
            ]);
        } catch (\Exception $e) {
            \Illuminate\Support\Facades\DB::rollBack();
            return response()->json([
                'success' => false,
                'message' => 'حدث خطأ أثناء استيراد المنتجات: ' . $e->getMessage()
            ], 500);
        }
    }

    /**
     * API: Return the supplier/import history for a specific product.
     */
    public function apiSupplyHistory($id)
    {
        $product = Product::findOrFail($id);

        $items = \App\Models\ReceivedOrderItem::with(['receivedOrder.supplier'])
            ->where('product_id', $product->id)
            ->orderByDesc('created_at')
            ->orderByDesc('id')
            ->get();

        $history = $items->map(function ($item) use ($product) {
            $order = $item->receivedOrder;
            $supplier = $order?->supplier;
            $paymentTypeRaw = $order?->payment_type ?? 'cash';
            $dateObj = $order?->created_at ?? $item->created_at;

            return [
                'id'             => $item->id,
                'order_id'       => $order?->id,
                'order_number'   => $order ? ('#SUP-' . str_pad($order->id, 4, '0', STR_PAD_LEFT)) : '—',
                'supplier_id'    => $order?->supplier_id,
                'supplier_name'  => $supplier?->name ?? 'مورد غير معروف',
                'supplier_phone' => $supplier?->phone ?? '',
                'quantity'       => floatval($item->quantity),
                'unit'           => $product->unit ?? '',
                'unit_price'     => floatval($item->price),
                'total_price'    => floatval($item->total_price),
                'payment_type'   => $paymentTypeRaw === 'credit' ? 'آجل' : 'كاش',
                'notes'          => $order?->notes ?? '',
                'date'           => $dateObj ? $dateObj->locale('ar')->translatedFormat('j F Y g:i a') : '—',
                'date_iso'       => $dateObj ? $dateObj->toIso8601String() : null,
            ];
        })->values();

        return response()->json([
            'product' => [
                'id'         => $product->id,
                'name'       => $product->name,
                'unit'       => $product->unit ?? '',
                'stock'      => floatval($product->stock),
                'cost_price' => floatval($product->cost_price),
            ],
            'summary' => [
                'total_count'       => $history->count(),
                'last_supply_price' => $history->isNotEmpty() ? $history->first()['unit_price'] : null,
                'total_qty'         => round($history->sum('quantity'), 2),
                'total_amount'      => round($history->sum('total_price'), 2),
            ],
            'history' => $history,
        ]);
    }
}
