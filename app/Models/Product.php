<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Spatie\MediaLibrary\HasMedia;
use Spatie\MediaLibrary\InteractsWithMedia;

class Product extends Model implements HasMedia
{
    use InteractsWithMedia;

    protected static function booted()
    {
        static::saving(function ($product) {
            if ($product->is_hidden) {
                $product->is_available_on_app = false;
            }

            if ($product->stock <= 0 && !$product->isDirty('is_available_on_app')) {
                $product->is_available_on_app = false;
            }

            if ($product->isDirty('wholesale_price') && $product->wholesale_price !== null) {
                $product->price = $product->wholesale_price;
            } elseif ($product->isDirty('price') && $product->price !== null) {
                $product->wholesale_price = $product->price;
            } elseif ($product->wholesale_price === null && $product->price !== null) {
                $product->wholesale_price = $product->price;
            }
        });
    }

    protected $fillable = [
        'name',
        'price',
        'wholesale_price',
        'retail_price',
        'super_wholesale_price',
        'app_price',
        'min_price',
        'cost_price',
        'description',
        'is_available_on_app',
        'is_hidden',
        'max_app_order_quantity',
        'stock',
        'unit',
        'number_of_items_in_unit',
        'category_id',
    ];

    protected $casts = [
        'is_available_on_app'    => 'boolean',
        'is_hidden'              => 'boolean',
        'max_app_order_quantity' => 'integer',
        'price'                  => 'decimal:2',
        'wholesale_price'        => 'decimal:2',
        'retail_price'           => 'decimal:2',
        'super_wholesale_price'  => 'decimal:2',
        'app_price'              => 'decimal:2',
        'min_price'              => 'decimal:2',
        'cost_price'             => 'decimal:2',
        'stock'                  => 'float',
    ];

    public function scopeVisible($query)
    {
        return $query->where('is_hidden', false);
    }

    public function scopeHidden($query)
    {
        return $query->where('is_hidden', true);
    }

    public function getEffectiveAppPrice(): float
    {
        return floatval($this->app_price ?? $this->wholesale_price ?? $this->price);
    }

    public function toPricingArray(): array
    {
        $wholesale = floatval($this->wholesale_price ?? $this->price);
        return [
            'price'                 => $wholesale,
            'wholesale_price'       => $wholesale,
            'retail_price'          => $this->retail_price !== null ? floatval($this->retail_price) : null,
            'super_wholesale_price' => $this->super_wholesale_price !== null ? floatval($this->super_wholesale_price) : null,
            'app_price'             => $this->app_price !== null ? floatval($this->app_price) : null,
            'min_price'             => $this->min_price !== null ? floatval($this->min_price) : null,
        ];
    }

    public function category(){
        return $this->belongsTo(Category::class);
    }
    
    public function order(){
        return $this->hasMany(Order::class);
    }

    public function offers(){
        return $this->hasMany(Offer::class);
    }

    public function activeOffer(){
        return $this->hasOne(Offer::class)
                    ->where('is_active', true)
                    ->where('expires_at', '>', now())
                    ->latest();
    }
}
