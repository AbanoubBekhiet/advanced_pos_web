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
        if (!Schema::hasTable('product_adjustments')) {
            Schema::create('product_adjustments', function (Blueprint $table) {
                $table->id();
                $table->foreignId('product_id')->constrained('products')->cascadeOnDelete();
                $table->foreignId('user_id')->nullable()->constrained('users')->nullOnDelete();
                $table->string('type', 20)->index(); // 'negative' | 'positive'
                $table->decimal('quantity', 12, 2);
                $table->decimal('unit_cost', 12, 2)->default(0);
                $table->decimal('total_value', 12, 2)->default(0);
                $table->decimal('profit_impact', 12, 2)->default(0);
                $table->date('adjustment_date')->index();
                $table->string('notes')->nullable();
                $table->timestamps();
            });
        }
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::dropIfExists('product_adjustments');
    }
};
