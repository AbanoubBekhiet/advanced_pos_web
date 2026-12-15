<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class ProductAdjustment extends Model
{
    protected $fillable = [
        'product_id',
        'user_id',
        'type',
        'quantity',
        'unit_cost',
        'total_value',
        'profit_impact',
        'adjustment_date',
        'notes',
    ];

    protected $casts = [
        'quantity'        => 'float',
        'unit_cost'       => 'decimal:2',
        'total_value'     => 'decimal:2',
        'profit_impact'   => 'decimal:2',
        'adjustment_date' => 'date:Y-m-d',
    ];

    public function product()
    {
        return $this->belongsTo(Product::class);
    }

    public function user()
    {
        return $this->belongsTo(User::class);
    }
}
