<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Run the migrations.
     */
    public function up(): void
    {
        Schema::table('orders', function (Blueprint $table) {
            $table->index(['user_id', 'created_at', 'id'], 'orders_user_created_id_idx');
        });

        Schema::table('products_orders', function (Blueprint $table) {
            $table->index(['product_id', 'order_id', 'id'], 'products_orders_product_order_id_idx');
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::table('orders', function (Blueprint $table) {
            $table->dropIndex('orders_user_created_id_idx');
        });

        Schema::table('products_orders', function (Blueprint $table) {
            $table->dropIndex('products_orders_product_order_id_idx');
        });
    }
};
