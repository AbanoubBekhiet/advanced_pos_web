<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    private array $defaultUnits = ['شكارة', 'علبة', 'كرتونة', 'شريط', 'دستة', 'لفة', 'قطعة'];

    /**
     * Run the migrations.
     */
    public function up(): void
    {
        if (!Schema::hasTable('units')) {
            Schema::create('units', function (Blueprint $table) {
                $table->id();
                $table->string('name')->unique();
                $table->timestamps();
            });
        }

        // Convert products.unit from rigid ENUM/CHECK to flexible string
        $driver = DB::getDriverName();
        if ($driver === 'mysql' || $driver === 'mariadb') {
            DB::statement('ALTER TABLE `products` MODIFY COLUMN `unit` VARCHAR(100) NOT NULL');
        } elseif ($driver === 'sqlite') {
            Schema::table('products', function (Blueprint $table) {
                $table->string('unit', 100)->change();
            });
        }

        // Seed default units plus any distinct unit values already stored on products
        $existingUnits = [];
        if (Schema::hasTable('products') && Schema::hasColumn('products', 'unit')) {
            $existingUnits = DB::table('products')
                ->whereNotNull('unit')
                ->where('unit', '!=', '')
                ->distinct()
                ->pluck('unit')
                ->all();
        }

        $now = now();
        $allUnits = array_values(array_unique(array_merge($this->defaultUnits, $existingUnits)));
        foreach ($allUnits as $name) {
            $trimmed = trim((string) $name);
            if ($trimmed === '') {
                continue;
            }
            DB::table('units')->updateOrInsert(
                ['name' => $trimmed],
                ['created_at' => $now, 'updated_at' => $now]
            );
        }
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        $driver = DB::getDriverName();
        if ($driver === 'mysql' || $driver === 'mariadb') {
            $allowed = implode("','", $this->defaultUnits);
            DB::table('products')->whereNotIn('unit', $this->defaultUnits)->update(['unit' => 'علبة']);
            DB::statement("ALTER TABLE `products` MODIFY COLUMN `unit` ENUM('{$allowed}') NOT NULL");
        }

        Schema::dropIfExists('units');
    }
};
