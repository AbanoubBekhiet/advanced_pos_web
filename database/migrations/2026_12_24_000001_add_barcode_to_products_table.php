<?php

use App\Models\Product;
use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        $connection = $this->getConnection();
        $schema = Schema::connection($connection);
        $db = DB::connection($connection);

        if (!$schema->hasColumn('products', 'barcode')) {
            $schema->table('products', function (Blueprint $table) {
                $table->string('barcode', 100)->nullable()->after('name');
            });
        }

        // Backfill every existing product with a unique internal EAN-13 barcode
        $existingBarcodes = $db->table('products')
            ->whereNotNull('barcode')
            ->where('barcode', '!=', '')
            ->pluck('barcode')
            ->all();
        $used = array_flip($existingBarcodes);

        $productsToFill = $db->table('products')
            ->where(function ($q) {
                $q->whereNull('barcode')->orWhere('barcode', '');
            })
            ->orderBy('id')
            ->pluck('id');

        $db->transaction(function () use ($db, $productsToFill, &$used) {
            foreach ($productsToFill as $productId) {
                $seq = (int) $productId;
                do {
                    $barcode = Product::buildInternalEan13($seq);
                    $seq++;
                } while (isset($used[$barcode]));

                $used[$barcode] = true;
                $db->table('products')
                    ->where('id', $productId)
                    ->update(['barcode' => $barcode]);
            }
        });

        if (!$schema->hasIndex('products', ['barcode'], 'unique')) {
            $schema->table('products', function (Blueprint $table) {
                $table->unique('barcode');
            });
        }
    }

    public function down(): void
    {
        $connection = $this->getConnection();
        $schema = Schema::connection($connection);

        if ($schema->hasColumn('products', 'barcode')) {
            if ($schema->hasIndex('products', ['barcode'], 'unique')) {
                $schema->table('products', function (Blueprint $table) {
                    $table->dropUnique(['barcode']);
                });
            }

            $schema->table('products', function (Blueprint $table) {
                $table->dropColumn('barcode');
            });
        }
    }
};
