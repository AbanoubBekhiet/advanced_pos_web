<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class StaffMember extends Model
{
    protected $fillable = [
        'type',
        'user_id',
        'name',
        'phone',
        'job_title',
        'pay_type',
        'wage_amount',
        'is_active',
        'notes',
    ];

    protected $casts = [
        'wage_amount' => 'decimal:2',
        'is_active'   => 'boolean',
    ];

    public function user()
    {
        return $this->belongsTo(User::class);
    }

    public function dayLogs()
    {
        return $this->hasMany(StaffDayLog::class);
    }

    public function periodPayments()
    {
        return $this->hasMany(StaffPeriodPayment::class);
    }

    public function financialEntries()
    {
        return $this->hasMany(StaffFinancialEntry::class);
    }
}
