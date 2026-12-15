<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class StaffFinancialEntry extends Model
{
    protected $fillable = [
        'staff_member_id',
        'entry_type',
        'entry_date',
        'amount',
        'reason',
    ];

    protected $casts = [
        'entry_date' => 'date:Y-m-d',
        'amount'     => 'decimal:2',
    ];

    public function staffMember()
    {
        return $this->belongsTo(StaffMember::class);
    }
}
