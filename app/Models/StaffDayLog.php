<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class StaffDayLog extends Model
{
    protected $fillable = [
        'staff_member_id',
        'date',
        'is_paid',
        'is_leave',
        'notes',
    ];

    protected $casts = [
        'date'     => 'date:Y-m-d',
        'is_paid'  => 'boolean',
        'is_leave' => 'boolean',
    ];

    public function staffMember()
    {
        return $this->belongsTo(StaffMember::class);
    }
}
