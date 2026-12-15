<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Run the migrations.
     */
    public function up(): void
    {
        Schema::table('products', function (Blueprint $table) {
            $table->decimal('wholesale_price', 10, 2)->nullable()->after('price');
            $table->decimal('retail_price', 10, 2)->nullable()->after('wholesale_price');
            $table->decimal('super_wholesale_price', 10, 2)->nullable()->after('retail_price');
            $table->decimal('app_price', 10, 2)->nullable()->after('super_wholesale_price');
            $table->decimal('min_price', 10, 2)->nullable()->after('app_price');
        });

        // Backfill wholesale_price from existing price so wholesale is the default price
        DB::table('products')
            ->whereNull('wholesale_price')
            ->update(['wholesale_price' => DB::raw('price')]);
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::table('products', function (Blueprint $table) {
            $table->dropColumn([
                'wholesale_price',
                'retail_price',
                'super_wholesale_price',
                'app_price',
                'min_price',
            ]);
        });
    }
};
