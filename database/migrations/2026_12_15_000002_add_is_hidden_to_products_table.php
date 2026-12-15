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
        if (!Schema::hasColumn('products', 'is_hidden')) {
            Schema::table('products', function (Blueprint $table) {
                $table->boolean('is_hidden')->default(false)->after('is_available_on_app')->index();
            });
        }
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        if (Schema::hasColumn('products', 'is_hidden')) {
            Schema::table('products', function (Blueprint $table) {
                $table->dropIndex(['is_hidden']);
                $table->dropColumn('is_hidden');
            });
        }
    }
};
