<?php

namespace App\Http\Controllers;

use App\Models\Product;
use App\Models\Unit;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;
use Inertia\Inertia;

class UnitsController extends Controller
{
    private function formatUnits(Request $request)
    {
        $search = trim((string) $request->input('search', ''));
        $query = Unit::query()->orderBy('id');

        if ($search !== '') {
            $query->where('name', 'like', '%' . $search . '%');
        }

        $counts = Product::query()
            ->select('unit', DB::raw('COUNT(*) as total'))
            ->groupBy('unit')
            ->pluck('total', 'unit');

        return [
            'units' => $query->get()->map(fn (Unit $unit) => [
                'id'             => $unit->id,
                'name'           => $unit->name,
                'products_count' => (int) ($counts[$unit->name] ?? 0),
            ])->values(),
            'filters' => ['search' => $search],
        ];
    }

    public function index(Request $request)
    {
        return Inertia::render('units/Index', $this->formatUnits($request));
    }

    public function apiIndex(Request $request)
    {
        return response()->json($this->formatUnits($request));
    }

    public function apiStore(Request $request)
    {
        $name = trim((string) $request->input('name', ''));
        $request->merge(['name' => $name]);

        $request->validate([
            'name' => 'required|string|max:100|unique:units,name',
        ], [
            'name.required' => 'اسم الوحدة مطلوب',
            'name.unique'   => 'هذه الوحدة موجودة بالفعل',
        ]);

        $unit = Unit::create(['name' => $name]);

        return response()->json([
            'success' => true,
            'message' => 'تم إضافة الوحدة بنجاح!',
            'unit'    => [
                'id'             => $unit->id,
                'name'           => $unit->name,
                'products_count' => 0,
            ],
        ]);
    }

    public function apiUpdate(Request $request, $id)
    {
        $unit = Unit::findOrFail($id);
        $name = trim((string) $request->input('name', ''));
        $request->merge(['name' => $name]);

        $request->validate([
            'name' => 'required|string|max:100|unique:units,name,' . $id,
        ], [
            'name.required' => 'اسم الوحدة مطلوب',
            'name.unique'   => 'هذه الوحدة موجودة بالفعل',
        ]);

        $oldName = $unit->name;

        DB::transaction(function () use ($unit, $oldName, $name) {
            $unit->update(['name' => $name]);
            if ($oldName !== $name) {
                Product::where('unit', $oldName)->update(['unit' => $name]);
            }
        });

        return response()->json([
            'success' => true,
            'message' => 'تم تحديث الوحدة بنجاح!',
            'unit'    => [
                'id'             => $unit->id,
                'name'           => $unit->name,
                'products_count' => Product::where('unit', $unit->name)->count(),
            ],
        ]);
    }

    public function apiDestroy($id)
    {
        $unit = Unit::findOrFail($id);

        if (Product::where('unit', $unit->name)->exists()) {
            return response()->json([
                'success' => false,
                'message' => 'لا يمكن حذف الوحدة لأنها مستخدمة في منتجات!',
            ], 422);
        }

        try {
            $unit->delete();
            return response()->json([
                'success' => true,
                'message' => 'تم حذف الوحدة بنجاح!',
            ]);
        } catch (\Exception $e) {
            Log::error("Failed to delete unit {$id}: " . $e->getMessage());
            return response()->json([
                'success' => false,
                'message' => 'حدث خطأ أثناء حذف الوحدة: ' . $e->getMessage(),
            ], 500);
        }
    }
}
