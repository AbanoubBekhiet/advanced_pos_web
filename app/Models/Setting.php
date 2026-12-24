<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class Setting extends Model
{
    public $timestamps = false;

    protected $fillable = ['key', 'value'];

    public static function get(string $key, mixed $default = null): mixed
    {
        try {
            return static::where('key', $key)->value('value') ?? $default;
        } catch (\Exception $e) {
            return $default;
        }
    }

    public static function set(string $key, mixed $value): void
    {
        static::updateOrCreate(['key' => $key], ['value' => $value]);
    }

    public static function normalizeBarcodePaperSize(?string $value): string
    {
        $val = trim((string) $value);
        return in_array($val, ['80mm', '50x30mm', '40x30mm', 'A5', 'A4'], true) ? $val : '80mm';
    }
}
