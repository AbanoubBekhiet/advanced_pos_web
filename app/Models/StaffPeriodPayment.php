<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class StaffPeriodPayment extends Model
{
    protected $fillable = [
        'staff_member_id',
        'year',
        'month',
        'period_type',
        'period_index',
        'is_paid',
        'amount',
        'paid_at',
        'notes',
    ];

    protected $casts = [
        'year'         => 'integer',
        'month'        => 'integer',
        'period_index' => 'integer',
        'is_paid'      => 'boolean',
        'amount'       => 'decimal:2',
        'paid_at'      => 'date:Y-m-d',
    ];

    public function staffMember()
    {
        return $this->belongsTo(StaffMember::class);
    }
}
