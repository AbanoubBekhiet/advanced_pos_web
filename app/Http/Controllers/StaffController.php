<?php

namespace App\Http\Controllers;

use App\Models\StaffDayLog;
use App\Models\StaffFinancialEntry;
use App\Models\StaffMember;
use App\Models\StaffPeriodPayment;
use App\Models\User;
use Carbon\Carbon;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Validation\Rule;

class StaffController extends Controller
{
    private const PAY_LABELS = [
        'daily'   => 'باليوم',
        'weekly'  => 'بالأسبوع',
        'monthly' => 'بالشهر',
    ];

    private function parseYearMonth(?string $monthParam): array
    {
        if ($monthParam && preg_match('/^(\d{4})-(\d{2})$/', $monthParam, $m)) {
            $year = (int) $m[1];
            $month = (int) $m[2];
            if ($year >= 2000 && $year <= 2100 && $month >= 1 && $month <= 12) {
                return [$year, $month, sprintf('%04d-%02d', $year, $month)];
            }
        }
        $now = now();
        return [(int) $now->year, (int) $now->month, $now->format('Y-m')];
    }

    /**
     * Auto-import any legacy `sub_admin` user accounts into `staff_members` (as employees)
     * so replacing the old sub-admins page preserves every existing cashier account seamlessly.
     */
    private function syncLegacySubAdmins(): void
    {
        $linkedUserIds = StaffMember::whereNotNull('user_id')->pluck('user_id')->all();
        $unlinked = User::where('role', 'sub_admin')
            ->when(!empty($linkedUserIds), fn($q) => $q->whereNotIn('id', $linkedUserIds))
            ->get();

        foreach ($unlinked as $user) {
            StaffMember::create([
                'type'        => 'employee',
                'user_id'     => $user->id,
                'name'        => $user->name,
                'job_title'   => 'موظف نظام',
                'pay_type'    => 'monthly',
                'wage_amount' => 0,
                'is_active'   => true,
            ]);
        }
    }

    private function computeMonthlyPayload(StaffMember $member, int $year, int $month): array
    {
        $start = Carbon::create($year, $month, 1)->startOfDay();
        $end = $start->copy()->endOfMonth()->endOfDay();
        $daysInMonth = $start->daysInMonth;
        $wage = floatval($member->wage_amount);

        $dayLogs = StaffDayLog::where('staff_member_id', $member->id)
            ->whereBetween('date', [$start->toDateString(), $end->toDateString()])
            ->get()
            ->keyBy(fn($log) => $log->date->format('Y-m-d'));

        $periodPayments = StaffPeriodPayment::where('staff_member_id', $member->id)
            ->where('year', $year)
            ->where('month', $month)
            ->get()
            ->keyBy(fn($p) => $p->period_type . '_' . $p->period_index);

        $entries = StaffFinancialEntry::where('staff_member_id', $member->id)
            ->whereBetween('entry_date', [$start->toDateString(), $end->toDateString()])
            ->orderByDesc('entry_date')
            ->orderByDesc('id')
            ->get();

        $deductions = $entries->where('entry_type', 'deduction')->values()->map(fn($e) => [
            'id'         => $e->id,
            'entry_type' => $e->entry_type,
            'entry_date' => $e->entry_date->format('Y-m-d'),
            'amount'     => floatval($e->amount),
            'reason'     => $e->reason ?? '',
        ]);

        $advances = $entries->where('entry_type', 'advance')->values()->map(fn($e) => [
            'id'         => $e->id,
            'entry_type' => $e->entry_type,
            'entry_date' => $e->entry_date->format('Y-m-d'),
            'amount'     => floatval($e->amount),
            'reason'     => $e->reason ?? '',
        ]);

        $deductionsTotal = round($deductions->sum('amount'), 2);
        $advancesTotal = round($advances->sum('amount'), 2);

        $days = [];
        $leaveDaysCount = 0;
        $paidDaysCount = 0;

        for ($d = 1; $d <= $daysInMonth; $d++) {
            $dt = Carbon::create($year, $month, $d);
            $dateStr = $dt->toDateString();
            $log = $dayLogs->get($dateStr);
            $isLeave = (bool) ($log?->is_leave ?? false);
            $isPaid = !$isLeave && (bool) ($log?->is_paid ?? false);

            if ($isLeave) {
                $leaveDaysCount++;
            } elseif ($isPaid) {
                $paidDaysCount++;
            }

            $days[] = [
                'day'      => $d,
                'date'     => $dateStr,
                'day_name' => $dt->locale('ar')->translatedFormat('l'),
                'is_paid'  => $isPaid,
                'is_leave' => $isLeave,
                'notes'    => $log?->notes ?? '',
            ];
        }

        if ($member->pay_type === 'daily') {
            $dailyRate = $wage;
            $grossWage = round($daysInMonth * $wage, 2);
            $leaveDeduction = round($leaveDaysCount * $dailyRate, 2);
            $paidTotal = round($paidDaysCount * $wage, 2);
        } elseif ($member->pay_type === 'weekly') {
            $dailyRate = $wage / 7;
            $grossWage = round(($daysInMonth / 7) * $wage, 2);
            $leaveDeduction = round($leaveDaysCount * $dailyRate, 2);
        } else {
            // Monthly
            $dailyRate = $daysInMonth > 0 ? ($wage / $daysInMonth) : 0;
            $grossWage = round($wage, 2);
            $leaveDeduction = round($leaveDaysCount * $dailyRate, 2);
        }

        $weeks = [];
        if ($member->pay_type === 'weekly') {
            $weekRanges = [
                [1, 1, min(7, $daysInMonth)],
                [2, 8, min(14, $daysInMonth)],
                [3, 15, min(21, $daysInMonth)],
                [4, 22, min(28, $daysInMonth)],
            ];
            if ($daysInMonth > 28) {
                $weekRanges[] = [5, 29, $daysInMonth];
            }

            $paidTotal = 0.0;
            foreach ($weekRanges as [$idx, $startDay, $endDay]) {
                $weekDays = array_slice($days, $startDay - 1, $endDay - $startDay + 1);
                $daysCount = count($weekDays);
                $weekLeaveDays = collect($weekDays)->where('is_leave', true)->count();
                $weekGross = round(($daysCount / 7) * $wage, 2);
                $weekLeaveDeduction = round($weekLeaveDays * $dailyRate, 2);
                $weekNet = max(0, round($weekGross - $weekLeaveDeduction, 2));

                $payment = $periodPayments->get('week_' . $idx);
                $isPaid = (bool) ($payment?->is_paid ?? false);
                if ($isPaid) {
                    $paidTotal += $weekNet;
                }

                $weeks[] = [
                    'week_index'      => $idx,
                    'label'           => "الأسبوع {$idx} (من {$startDay} إلى {$endDay})",
                    'days_count'      => $daysCount,
                    'leave_days'      => $weekLeaveDays,
                    'gross'           => $weekGross,
                    'leave_deduction' => $weekLeaveDeduction,
                    'net'             => $weekNet,
                    'is_paid'         => $isPaid,
                    'paid_at'         => $payment?->paid_at ? $payment->paid_at->format('Y-m-d') : null,
                    'days'            => $weekDays,
                ];
            }
            $paidTotal = round($paidTotal, 2);
        }

        $earnedAfterLeave = max(0, round($grossWage - $leaveDeduction, 2));
        $netAfterAdjustments = round($earnedAfterLeave - $deductionsTotal - $advancesTotal, 2);

        $monthPayment = $periodPayments->get('month_1');
        $monthIsPaid = (bool) ($monthPayment?->is_paid ?? false);
        if ($member->pay_type === 'monthly') {
            $paidTotal = $monthIsPaid ? max(0, $netAfterAdjustments) : 0.0;
        }

        $remainingDue = round($netAfterAdjustments - $paidTotal, 2);

        return [
            'year'        => $year,
            'month'       => $month,
            'month_key'   => sprintf('%04d-%02d', $year, $month),
            'month_label' => $start->locale('ar')->translatedFormat('F Y'),
            'summary'     => [
                'days_in_month'         => $daysInMonth,
                'daily_rate'            => round($dailyRate, 2),
                'gross_wage'            => $grossWage,
                'leave_days'            => $leaveDaysCount,
                'leave_deduction'       => $leaveDeduction,
                'work_days'             => $daysInMonth - $leaveDaysCount,
                'paid_days'             => $paidDaysCount,
                'earned_after_leave'    => $earnedAfterLeave,
                'deductions_total'      => $deductionsTotal,
                'advances_total'        => $advancesTotal,
                'net_after_adjustments' => $netAfterAdjustments,
                'paid_total'            => round($paidTotal, 2),
                'remaining_due'         => $remainingDue,
                'month_is_paid'         => $monthIsPaid,
                'month_paid_at'         => $monthPayment?->paid_at ? $monthPayment->paid_at->format('Y-m-d') : null,
            ],
            'days'       => $days,
            'weeks'      => $weeks,
            'deductions' => $deductions,
            'advances'   => $advances,
        ];
    }

    public static function totalPayrollForMonth(int $year, int $month): array
    {
        $controller = new self();
        $members = StaffMember::all();
        $employeesTotal = 0.0;
        $workersTotal = 0.0;

        foreach ($members as $member) {
            $payload = $controller->computeMonthlyPayload($member, $year, $month);
            $summary = $payload['summary'];
            // Actual cash disbursed in this month = period/day payments + cash advances
            // (for monthly staff, `paid_total` already subtracted `advances_total`, so adding them gives exact cash paid)
            $disbursed = round(floatval($summary['paid_total']) + floatval($summary['advances_total']), 2);

            if ($member->type === 'employee') {
                $employeesTotal += $disbursed;
            } else {
                $workersTotal += $disbursed;
            }
        }

        return [
            'employees' => round($employeesTotal, 2),
            'workers'   => round($workersTotal, 2),
            'total'     => round($employeesTotal + $workersTotal, 2),
        ];
    }

    private function formatMemberCard(StaffMember $member, int $year, int $month): array
    {
        $monthly = $this->computeMonthlyPayload($member, $year, $month);
        return [
            'id'              => $member->id,
            'type'            => $member->type,
            'type_label'      => $member->type === 'employee' ? 'موظف' : 'عامل',
            'user_id'         => $member->user_id,
            'has_login'       => (bool) $member->user,
            'login_email'     => $member->user?->email ?? '',
            'name'            => $member->name,
            'phone'           => $member->phone ?? '',
            'job_title'       => $member->job_title ?? '',
            'pay_type'        => $member->pay_type,
            'pay_type_label'  => self::PAY_LABELS[$member->pay_type] ?? $member->pay_type,
            'wage_amount'     => floatval($member->wage_amount),
            'is_active'       => (bool) $member->is_active,
            'notes'           => $member->notes ?? '',
            'month_summary'   => $monthly['summary'],
        ];
    }

    public function index(Request $request)
    {
        $type = $request->input('type', 'all');
        if (!in_array($type, ['all', 'employee', 'worker'], true)) {
            $type = 'all';
        }

        $this->syncLegacySubAdmins();

        [$year, $month, $monthKey] = $this->parseYearMonth($request->input('month'));
        $search = trim((string) $request->input('search', ''));
        $payType = $request->input('pay_type', 'all');

        $query = StaffMember::with('user');
        if ($type !== 'all') {
            $query->where('type', $type);
        }

        if ($search !== '') {
            $query->where(function ($q) use ($search) {
                $q->where('name', 'like', "%{$search}%")
                  ->orWhere('phone', 'like', "%{$search}%")
                  ->orWhere('job_title', 'like', "%{$search}%");
            });
        }

        if (in_array($payType, ['daily', 'weekly', 'monthly'], true)) {
            $query->where('pay_type', $payType);
        }

        $members = $query->orderByDesc('is_active')->orderBy('name')->get();
        $formatted = $members->map(fn($m) => $this->formatMemberCard($m, $year, $month))->values();

        return response()->json([
            'success'     => true,
            'month_key'   => $monthKey,
            'month_label' => Carbon::create($year, $month, 1)->locale('ar')->translatedFormat('F Y'),
            'members'     => $formatted,
        ]);
    }

    public function store(Request $request)
    {
        $rules = [
            'type'         => 'nullable|in:employee,worker',
            'name'         => 'required|string|max:120',
            'phone'        => 'nullable|string|max:50',
            'job_title'    => 'nullable|string|max:120',
            'pay_type'     => 'required|in:daily,weekly,monthly',
            'wage_amount'  => 'required|numeric|min:0',
            'is_active'    => 'nullable|boolean',
            'notes'        => 'nullable|string|max:1000',
            'create_login' => 'nullable|boolean',
        ];

        $createLogin = $request->boolean('create_login');
        if ($createLogin) {
            $rules['email'] = 'required_without:phone|nullable|string|email|max:150|unique:users,email';
            $rules['password'] = 'required|string|min:6';
        }

        $data = $request->validate($rules, $this->arabicValidationMessages());

        if ($createLogin && !empty($data['phone'])) {
            $phoneInUse = StaffMember::where('phone', trim($data['phone']))
                ->whereNotNull('user_id')
                ->exists();
            if ($phoneInUse) {
                return response()->json([
                    'message' => 'رقم الهاتف مستخدم بالفعل لحساب دخول آخر',
                    'errors'  => ['phone' => ['رقم الهاتف مستخدم بالفعل لحساب دخول آخر']],
                ], 422);
            }
        }

        $member = DB::transaction(function () use ($data, $createLogin, $request) {
            $userId = null;
            if ($createLogin) {
                $user = User::create([
                    'name'     => $data['name'],
                    'email'    => !empty($data['email']) ? $data['email'] : null,
                    'password' => Hash::make($data['password']),
                    'role'     => 'sub_admin',
                ]);
                $userId = $user->id;
            }

            return StaffMember::create([
                'type'        => $data['type'] ?? 'employee',
                'user_id'     => $userId,
                'name'        => $data['name'],
                'phone'       => $data['phone'] ?? null,
                'job_title'   => $data['job_title'] ?? null,
                'pay_type'    => $data['pay_type'],
                'wage_amount' => $data['wage_amount'],
                'is_active'   => $request->has('is_active') ? $request->boolean('is_active') : true,
                'notes'       => $data['notes'] ?? null,
            ]);
        });

        return response()->json([
            'success' => true,
            'message' => 'تم إضافة الموظف بنجاح',
            'id'      => $member->id,
        ], 201);
    }

    public function show(Request $request, $id)
    {
        $member = StaffMember::with('user')->findOrFail($id);
        [$year, $month] = $this->parseYearMonth($request->input('month'));
        $payroll = $this->computeMonthlyPayload($member, $year, $month);

        return response()->json([
            'success' => true,
            'member'  => [
                'id'             => $member->id,
                'type'           => $member->type,
                'type_label'     => $member->type === 'employee' ? 'موظف' : 'عامل',
                'user_id'        => $member->user_id,
                'has_login'      => (bool) $member->user,
                'login_email'    => $member->user?->email ?? '',
                'name'           => $member->name,
                'phone'          => $member->phone ?? '',
                'job_title'      => $member->job_title ?? '',
                'pay_type'       => $member->pay_type,
                'pay_type_label' => self::PAY_LABELS[$member->pay_type] ?? $member->pay_type,
                'wage_amount'    => floatval($member->wage_amount),
                'is_active'      => (bool) $member->is_active,
                'notes'          => $member->notes ?? '',
            ],
            'payroll' => $payroll,
        ]);
    }

    public function update(Request $request, $id)
    {
        $member = StaffMember::with('user')->findOrFail($id);

        $rules = [
            'type'         => 'nullable|in:employee,worker',
            'name'         => 'required|string|max:120',
            'phone'        => 'nullable|string|max:50',
            'job_title'    => 'nullable|string|max:120',
            'pay_type'     => 'required|in:daily,weekly,monthly',
            'wage_amount'  => 'required|numeric|min:0',
            'is_active'    => 'nullable|boolean',
            'notes'        => 'nullable|string|max:1000',
            'create_login' => 'nullable|boolean',
        ];

        $enableLogin = $request->boolean('create_login');
        if ($enableLogin) {
            $rules['email'] = ['required_without:phone', 'nullable', 'string', 'email', 'max:150', Rule::unique('users', 'email')->ignore($member->user_id)];
            $rules['password'] = $member->user_id ? 'nullable|string|min:6' : 'required|string|min:6';
        }

        $data = $request->validate($rules, $this->arabicValidationMessages());

        if ($enableLogin && !empty($data['phone'])) {
            $phoneInUse = StaffMember::where('phone', trim($data['phone']))
                ->whereNotNull('user_id')
                ->where('id', '!=', $member->id)
                ->exists();
            if ($phoneInUse) {
                return response()->json([
                    'message' => 'رقم الهاتف مستخدم بالفعل لحساب دخول آخر',
                    'errors'  => ['phone' => ['رقم الهاتف مستخدم بالفعل لحساب دخول آخر']],
                ], 422);
            }
        }

        DB::transaction(function () use ($member, $data, $enableLogin, $request) {
            $userId = $member->user_id;

            if ($enableLogin) {
                if ($member->user && $member->user->role === 'sub_admin') {
                    $userData = [
                        'name'  => $data['name'],
                        'email' => !empty($data['email']) ? $data['email'] : null,
                    ];
                    if (!empty($data['password'])) {
                        $userData['password'] = Hash::make($data['password']);
                    }
                    $member->user->update($userData);
                } elseif (!$member->user) {
                    $newUser = User::create([
                        'name'     => $data['name'],
                        'email'    => !empty($data['email']) ? $data['email'] : null,
                        'password' => Hash::make($data['password']),
                        'role'     => 'sub_admin',
                    ]);
                    $userId = $newUser->id;
                }
            } elseif ($request->has('create_login') && $member->user && $member->user->role === 'sub_admin') {
                $oldUser = $member->user;
                $userId = null;
                $member->update(['user_id' => null]);
                $oldUser->delete();
            }

            $member->update([
                'type'        => $data['type'] ?? $member->type,
                'user_id'     => $userId,
                'name'        => $data['name'],
                'phone'       => $data['phone'] ?? null,
                'job_title'   => $data['job_title'] ?? null,
                'pay_type'    => $data['pay_type'],
                'wage_amount' => $data['wage_amount'],
                'is_active'   => $request->has('is_active') ? $request->boolean('is_active') : $member->is_active,
                'notes'       => $data['notes'] ?? null,
            ]);
        });

        return response()->json([
            'success' => true,
            'message' => 'تم تحديث البيانات بنجاح',
        ]);
    }

    public function destroy($id)
    {
        $member = StaffMember::with('user')->findOrFail($id);

        DB::transaction(function () use ($member) {
            $linkedUser = ($member->user && $member->user->role === 'sub_admin') ? $member->user : null;
            $member->delete();
            if ($linkedUser) {
                $linkedUser->delete();
            }
        });

        return response()->json([
            'success' => true,
            'message' => 'تم حذف الموظف بنجاح',
        ]);
    }

    public function dayToggle(Request $request, $id)
    {
        $member = StaffMember::findOrFail($id);

        $data = $request->validate([
            'date'     => 'required|date_format:Y-m-d',
            'is_paid'  => 'nullable|boolean',
            'is_leave' => 'nullable|boolean',
            'notes'    => 'nullable|string|max:255',
        ]);

        $log = StaffDayLog::firstOrNew([
            'staff_member_id' => $member->id,
            'date'            => $data['date'],
        ]);

        if (array_key_exists('is_leave', $data)) {
            $log->is_leave = (bool) $data['is_leave'];
            if ($log->is_leave) {
                $log->is_paid = false;
            }
        }

        if (array_key_exists('is_paid', $data)) {
            $log->is_paid = $log->is_leave ? false : (bool) $data['is_paid'];
        }

        if (array_key_exists('notes', $data)) {
            $log->notes = $data['notes'];
        }

        $log->save();

        return response()->json([
            'success' => true,
            'day_log' => [
                'date'     => $log->date->format('Y-m-d'),
                'is_paid'  => (bool) $log->is_paid,
                'is_leave' => (bool) $log->is_leave,
                'notes'    => $log->notes ?? '',
            ],
        ]);
    }

    public function periodToggle(Request $request, $id)
    {
        $member = StaffMember::findOrFail($id);

        $data = $request->validate([
            'month'        => ['required', 'regex:/^\d{4}-\d{2}$/'],
            'period_type'  => 'required|in:week,month',
            'period_index' => 'required|integer|min:1|max:5',
            'is_paid'      => 'required|boolean',
            'amount'       => 'nullable|numeric|min:0',
        ]);

        [$year, $month] = $this->parseYearMonth($data['month']);

        $payment = StaffPeriodPayment::updateOrCreate(
            [
                'staff_member_id' => $member->id,
                'year'            => $year,
                'month'           => $month,
                'period_type'     => $data['period_type'],
                'period_index'    => $data['period_index'],
            ],
            [
                'is_paid' => (bool) $data['is_paid'],
                'amount'  => $data['amount'] ?? floatval($member->wage_amount),
                'paid_at' => $data['is_paid'] ? now()->toDateString() : null,
            ]
        );

        return response()->json([
            'success' => true,
            'payment' => $payment,
        ]);
    }

    public function addEntry(Request $request, $id)
    {
        $member = StaffMember::findOrFail($id);

        $data = $request->validate([
            'entry_type' => 'required|in:deduction,advance',
            'entry_date' => 'required|date_format:Y-m-d',
            'amount'     => 'required|numeric|gt:0',
            'reason'     => 'nullable|string|max:255',
        ]);

        $entry = StaffFinancialEntry::create([
            'staff_member_id' => $member->id,
            'entry_type'      => $data['entry_type'],
            'entry_date'      => $data['entry_date'],
            'amount'          => $data['amount'],
            'reason'          => $data['reason'] ?? null,
        ]);

        return response()->json([
            'success' => true,
            'message' => $data['entry_type'] === 'deduction' ? 'تم تسجيل الخصم بنجاح' : 'تم تسجيل السلفة بنجاح',
            'entry'   => $entry,
        ], 201);
    }

    public function deleteEntry($id, $entryId)
    {
        $entry = StaffFinancialEntry::where('staff_member_id', $id)->findOrFail($entryId);
        $entry->delete();

        return response()->json([
            'success' => true,
            'message' => 'تم حذف البند بنجاح',
        ]);
    }
}
