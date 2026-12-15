<?php

namespace App\Http\Controllers;

use Illuminate\Http\Request;
use Inertia\Inertia;
use App\Models\User;
use App\Models\Setting;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Mail;

class AuthController extends Controller
{
    public function loginPage(){
        if (!User::where('role', 'admin')->exists()) {
            return redirect()->route('auth.register');
        }
        return Inertia::render('auth/login');
    }
    
    private function findUserForLogin(string $identifier, string $password): ?User
    {
        $identifier = trim($identifier);
        if ($identifier === '') {
            return null;
        }
        $normalized = preg_replace('/\s+/', '', $identifier);

        $candidates = collect();

        $byEmail = User::where('email', $identifier)->first();
        if ($byEmail) {
            $candidates->push($byEmail);
        }

        if (!str_contains($identifier, '@')) {
            $byPhoneOrName = User::where('name', $identifier)
                ->orWhereHas('profile', function ($q) use ($identifier, $normalized) {
                    $q->where('phone_number', $identifier)
                      ->orWhere('phone_number', $normalized);
                })
                ->orWhereHas('staffMember', function ($q) use ($identifier, $normalized) {
                    $q->where('phone', $identifier)
                      ->orWhere('phone', $normalized);
                })
                ->get();
            $candidates = $candidates->merge($byPhoneOrName);

            $adminPhones = array_filter([
                preg_replace('/\s+/', '', (string) Setting::get('phone1', '')),
                preg_replace('/\s+/', '', (string) Setting::get('phone2', '')),
            ]);
            if (in_array($normalized, $adminPhones, true)) {
                $candidates = $candidates->merge(User::where('role', 'admin')->get());
            }
        }

        foreach ($candidates->unique('id') as $candidate) {
            if ($candidate->password && Hash::check($password, $candidate->password)) {
                return $candidate;
            }
        }

        return null;
    }

    public function login(Request $request){
        $request->validate([
            'email'    => 'required|string',
            'password' => 'required|string',
        ]);

        $user = $this->findUserForLogin($request->email, $request->password);

        if($user){
            Auth::login($user);
            return redirect()->route('dashboard')->with('success', 'تم تسجيل الدخول بنجاح');
        }
        return redirect()->route('login')->with('error', 'بيانات الدخول غير صحيحة');
    }

    public function logout(Request $request){
        Auth::logout();
        $request->session()->invalidate();
        $request->session()->regenerateToken();
        return redirect()->route('login')->with('success', 'تم تسجيل الخروج بنجاح');
    }

    public function registerPage()
    {
        if (User::where('role', 'admin')->exists()) {
            return redirect()->route('login');
        }
        return Inertia::render('auth/register');
    }

    public function register(Request $request)
    {
        if (User::where('role', 'admin')->exists()) {
            return redirect()->route('login');
        }

        $request->validate([
            'store_name'   => 'required|string|max:100',
            'phone'        => 'required|string|max:20',
            'phone2'       => 'nullable|string|max:20',
            'receipt_logo' => 'nullable|image|mimes:png,jpg,jpeg,gif,svg|max:2048',
            'name'         => 'required|string|max:100',
            'email'        => 'required|string|email|max:150|unique:users',
            'password'     => 'required|string|min:6|confirmed',
        ], $this->arabicValidationMessages());

        // Create Admin User
        $user = User::create([
            'name'     => $request->name,
            'email'    => $request->email,
            'password' => Hash::make($request->password),
            'role'     => 'admin',
        ]);

        // Store business info in settings table
        Setting::set('receipt_name', $request->store_name);
        Setting::set('phone1', $request->phone);
        if ($request->phone2) {
            Setting::set('phone2', $request->phone2);
        }

        if ($request->hasFile('receipt_logo')) {
            $path = $request->file('receipt_logo')->store('settings', 'public');
            Setting::set('receipt_logo', $path);
        }

        // Authenticate the user
        Auth::login($user);

        return redirect()->route('dashboard')->with('success', 'تم تهيئة النظام وتسجيل حساب المسؤول بنجاح!');
    }
    
    public function resetPasswordPage(){
        return Inertia::render('auth/reset_password');
    }

    private function findAdminOrSubAdminByEmail(string $email): ?User
    {
        $normalizedEmail = strtolower(trim($email));
        if ($normalizedEmail === '') {
            return null;
        }

        return User::whereRaw('LOWER(email) = ?', [$normalizedEmail])
            ->whereIn('role', ['admin', 'sub_admin'])
            ->first();
    }

    private function sendResetOtpEmail(User $user, string $token): void
    {
        $html = "
            <div style='direction: rtl; text-align: right; font-family: sans-serif; padding: 20px; border: 1px solid #EAE8E2; border-radius: 12px; max-width: 500px; margin: auto;'>
                <h2 style='color: #2E5A44;'>إعادة تعيين كلمة المرور</h2>
                <p style='color: #5C5950;'>لقد طلبت رمز تحقق لإعادة تعيين كلمة المرور الخاصة بك. يرجى استخدام الرمز التالي لإتمام العملية:</p>
                <div style='text-align: center; margin: 30px 0;'>
                    <span style='background-color: #FAF9F6; border: 2px dashed #ADCBBB; color: #2E5A44; font-size: 24px; font-weight: bold; padding: 10px 25px; letter-spacing: 5px; border-radius: 8px;'>{$token}</span>
                </div>
                <p style='color: #9A978F; font-size: 12px;'>إذا لم تطلب هذا الرمز، يمكنك تجاهل هذا البريد الإلكتروني بأمان.</p>
            </div>
        ";

        $text = "إعادة تعيين كلمة المرور\n\n"
            . "لقد طلبت رمز تحقق لإعادة تعيين كلمة المرور الخاصة بك.\n"
            . "رمز التحقق: {$token}\n\n"
            . "إذا لم تطلب هذا الرمز، يمكنك تجاهل هذا البريد الإلكتروني بأمان.";

        retry(3, function () use ($user, $html, $text) {
            Mail::send([], [], function ($message) use ($user, $html, $text) {
                $message->to($user->email, $user->name ?: $user->email)
                    ->subject('رمز التحقق لإعادة تعيين كلمة المرور')
                    ->html($html)
                    ->text($text);
            });
        }, 500);
    }

    public function resetPassword(Request $request){
        $request->validate([
            'email' => 'required|email',
        ]);

        $user = $this->findAdminOrSubAdminByEmail($request->email);
        if(!$user){
            return back()
                ->withErrors(['email' => 'هذا البريد الإلكتروني غير موجود ضمن حسابات الأدمن أو السب أدمن أساساً'])
                ->with('error', 'هذا البريد الإلكتروني غير موجود ضمن حسابات الأدمن أو السب أدمن أساساً');
        }
        
        $token = strval(rand(100000, 999999));
        DB::table('password_reset_tokens')->updateOrInsert(
            ['email' => $user->email],
            [
                'token' => $token,
                'created_at' => now(),
            ]
        );
        
        try {
            $this->sendResetOtpEmail($user, $token);
        } catch (\Throwable $e) {
            Log::error('SMTP Mail Error: ' . $e->getMessage());
            return redirect()->route('reset-password')->with('error', 'حدث خطأ أثناء إرسال البريد الإلكتروني. يرجى المحاولة لاحقاً.');
        }
        
        return redirect()->route('verify-reset-code')->with('success', 'تم إرسال رمز التحقق إلى بريدك الالكتروني بنجاح.');
    }

    public function verifyResetCodePage(Request $request){
        return Inertia::render('auth/verify_reset_code');
    }
    
    public function verifyResetCode(Request $request){
        $request->validate([
            'code' => 'required',
            'password' => 'required|string|min:6|confirmed',
        ]);
        
        $reset = DB::table('password_reset_tokens')->where('token', $request->code)->first();
        if(!$reset){
            return redirect()->route('verify-reset-code')->with('error', 'رمز التحقق غير صحيح');
        }
        
        $user = $this->findAdminOrSubAdminByEmail($reset->email);
        if(!$user){
            return redirect()->route('verify-reset-code')->with('error', 'هذا الحساب غير مصرح له بإعادة تعيين كلمة المرور');
        }

        $user->password = Hash::make($request->password);
        $user->save();
        
        DB::table('password_reset_tokens')->where('token', $request->code)->delete();

        return redirect()->route('login')->with('success', 'تم تغيير كلمة المرور بنجاح. يمكنك تسجيل الدخول الآن.');
    }

    // public function checkRegistered()
    // {
    //     return response()->json([
    //         'registered' => User::where('role', 'admin')->exists(),
    //     ]);
    // }

    public function me(Request $request)
    {
        $user = $request->user()->load('profile.region');

        // Calculate balance (debts vs payments) from customer transactions
        $aggregates = \App\Models\CustomerTransaction::where('user_id', $user->id)
            ->selectRaw('
                SUM(CASE WHEN amount > 0 THEN amount ELSE 0 END) as total_debts,
                SUM(CASE WHEN amount < 0 THEN ABS(amount) ELSE 0 END) as total_payments
            ')->first();

        $totalDebts    = floatval($aggregates->total_debts ?? 0);
        $totalPayments = floatval($aggregates->total_payments ?? 0);
        $balance       = round($totalDebts - $totalPayments, 2);

        // Fetch last 20 orders for this user
        $orders = \App\Models\Order::with('products')
            ->where('user_id', $user->id)
            ->latest()
            ->take(20)
            ->get()
            ->map(function ($order) {
                return [
                    'id'           => '#ORD-' . str_pad($order->id, 4, '0', STR_PAD_LEFT),
                    'raw_id'       => $order->id,
                    'total'        => floatval($order->total_price),
                    'net_total'    => floatval($order->total_price) - floatval($order->discount ?? 0),
                    'status'       => $order->status,
                    'payment_type' => $order->payment_type ?? 'كاش',
                    'notes'        => $order->notes ?? '',
                    'date'         => $order->created_at ? $order->created_at->locale('ar')->translatedFormat('j F Y g:i a') : '—',
                    'items_count'  => $order->products->count(),
                    'items'        => $order->products->map(fn($p) => [
                        'name'     => $p->name,
                        'quantity' => $p->pivot->quantity,
                        'price'    => floatval($p->pivot->price),
                    ])->values()->toArray(),
                ];
            })->values();

        return response()->json([
            'user' => array_merge($user->toArray(), [
                'phone'     => $user->profile?->phone_number,
                'address'   => $user->profile?->address,
                'shop_name' => $user->profile?->shop_name,
                'latitude'  => $user->profile?->latitude,
                'longitude' => $user->profile?->longitude,
                'region'    => $user->profile?->region,
            ]),
            'balance'        => $balance,
            'total_debts'    => round($totalDebts, 2),
            'total_payments' => round($totalPayments, 2),
            'orders'         => $orders,
        ]);
    }

    public function apiLogin(Request $request)
    {
        $request->validate([
            'email'     => 'required|string',
            'password'  => 'required|string',
            'fcm_token' => 'nullable|string',
        ]);

        $user = $this->findUserForLogin($request->email, $request->password);

        if (!$user) {
            return response()->json([
                'success' => false,
                'message' => 'بيانات الدخول غير صحيحة',
            ], 401);
        }

        if ($request->boolean('for_web') && !in_array($user->role, ['admin', 'sub_admin'])) {
            return response()->json([
                'success' => false,
                'message' => 'عذراً، نظام الويب مخصص للمشرفين والموظفين فقط. يمكن للعملاء تسجيل الدخول عبر تطبيق الموبايل.',
            ], 403);
        }

        if ($request->has('fcm_token')) {
            $fcmToken = $request->fcm_token;
            // Reject fake/generated tokens from old app versions
            if ($fcmToken && (str_starts_with($fcmToken, 'fcm_') || str_starts_with($fcmToken, 'fake_'))) {
                \Log::warning("[Auth] Rejected fake FCM token during login for user {$user->id}: {$fcmToken}");
                $fcmToken = null;
            }
            $user->fcm_token = $fcmToken;
            $user->save();
        }

        $token = $user->createToken('auth_token')->plainTextToken;

        $redirectPath = match ($user->role) {
            'admin'     => '/',
            'sub_admin' => '/',
            default     => '/',
        };

        return response()->json([
            'success'       => true,
            'token'         => $token,
            'access_token'  => $token,
            'token_type'    => 'Bearer',
            'user'          => $user,
            'redirect_path' => $redirectPath,
            'message'       => 'تم تسجيل الدخول بنجاح',
        ]);
    }

    public function customerRegister(Request $request)
    {
        $request->validate([
            'name'         => 'required|string|max:100',
            'phone'        => 'nullable|string|max:30|unique:profiles,phone_number',
            'phone_number' => 'nullable|string|max:30|unique:profiles,phone_number',
            'email'        => 'nullable|string|email|max:150|unique:users',
            'password'     => 'required|string|min:6',
            'address'      => 'nullable|string|max:500',
            'shop_name'    => 'nullable|string|max:150',
            'latitude'     => 'nullable|numeric',
            'longitude'    => 'nullable|numeric',
            'fcm_token'    => 'nullable|string',
            'region_id'    => 'required|exists:regions,id',
        ], $this->arabicValidationMessages());
        // Sanitize FCM token — reject fake/generated tokens
        $fcmToken = $request->fcm_token;
        if ($fcmToken && (str_starts_with($fcmToken, 'fcm_') || str_starts_with($fcmToken, 'fake_'))) {
            $fcmToken = null;
        }

        $user = User::create([
            'name'      => $request->name,
            'email'     => $request->email,
            'password'  => Hash::make($request->password),
            'role'      => 'customer',
            'fcm_token' => $fcmToken,
        ]);

        $phoneNumber = $request->phone ?: $request->phone_number;

        \App\Models\Profile::create([
            'user_id'      => $user->id,
            'phone_number' => $phoneNumber,
            'address'      => $request->address,
            'shop_name'    => $request->shop_name ?: ($request->name . ' (عميل)'),
            'latitude'     => $request->latitude,
            'longitude'    => $request->longitude,
            'region_id'    => $request->region_id,
        ]);

        $token = $user->createToken('auth_token')->plainTextToken;

        // Notify admins and sub-admins about the new customer
        try {
            $adminTokens = \App\Models\User::whereIn('role', ['admin', 'sub_admin'])
                ->whereNotNull('fcm_token')
                ->where('fcm_token', '!=', '')
                ->pluck('fcm_token')
                ->toArray();

            if (!empty($adminTokens)) {
                $title = "تسجيل عميل جديد";
                $body = "قام العميل {$user->name} بتسجيل حساب جديد.";

                \App\Services\FcmService::sendToMultiple(
                    $adminTokens,
                    $title,
                    $body,
                    [
                        'type' => 'new_customer',
                        'user_id' => (string) $user->id,
                    ]
                );
            }
        } catch (\Exception $e) {
            \Illuminate\Support\Facades\Log::error("Failed to notify admins about new customer: " . $e->getMessage());
        }

        return response()->json([
            'success'       => true,
            'token'         => $token,
            'access_token'  => $token,
            'token_type'    => 'Bearer',
            'user'          => $user->load('profile'),
            'redirect_path' => '/',
            'message'       => 'تم إنشاء الحساب بنجاح!',
        ]);
    }

    public function apiUpdateProfile(Request $request)
    {
        $user = $request->user();

        $request->validate([
            'name'         => 'required|string|max:100',
            'phone'        => 'nullable|string|max:30|unique:profiles,phone_number,' . ($user->profile->id ?? 'NULL'),
            'phone_number' => 'nullable|string|max:30|unique:profiles,phone_number,' . ($user->profile->id ?? 'NULL'),
            'email'        => 'nullable|string|email|max:150|unique:users,email,' . $user->id,
            'address'      => 'nullable|string|max:500',
            'shop_name'    => 'nullable|string|max:150',
            'latitude'     => 'nullable|numeric',
            'longitude'    => 'nullable|numeric',
            'location_url' => 'nullable|string',
            'region_id'    => 'nullable|exists:regions,id',
        ], $this->arabicValidationMessages());

        $latitude = $request->filled('latitude') ? floatval($request->latitude) : null;
        $longitude = $request->filled('longitude') ? floatval($request->longitude) : null;
        $locationUrl = $request->input('location_url', $request->input('maps_link'));
        if ((empty($latitude) || empty($longitude)) && !empty($locationUrl)) {
            $parsed = CustomersController::parseCoordinatesFromUrlOrText($locationUrl);
            if ($parsed) {
                $latitude = $parsed['lat'];
                $longitude = $parsed['lng'];
            }
        }

        $user->update([
            'name'  => $request->name,
            'email' => $request->email,
        ]);

        $phoneNumber = $request->phone ?: $request->phone_number;

        if ($user->profile) {
            $user->profile->update([
                'phone_number' => $phoneNumber,
                'address'      => $request->address,
                'shop_name'    => $request->shop_name ?: ($request->name . ' (عميل)'),
                'latitude'     => $latitude !== null ? $latitude : $user->profile->latitude,
                'longitude'    => $longitude !== null ? $longitude : $user->profile->longitude,
                'region_id'    => $request->region_id ?: $user->profile->region_id,
            ]);
        } else {
            \App\Models\Profile::create([
                'user_id'      => $user->id,
                'phone_number' => $phoneNumber,
                'address'      => $request->address,
                'shop_name'    => $request->shop_name ?: ($request->name . ' (عميل)'),
                'latitude'     => $latitude,
                'longitude'    => $longitude,
                'region_id'    => $request->region_id,
            ]);
        }

        return response()->json([
            'success' => true,
            'message' => 'تم تحديث الملف الشخصي بنجاح',
            'user'    => $user->fresh('profile.region'),
        ]);
    }

    private function formatStaffProfilePayload(User $user): array
    {
        $user->loadMissing(['staffMember', 'profile']);

        return [
            'id'         => $user->id,
            'name'       => $user->name,
            'email'      => $user->email,
            'role'       => $user->role,
            'phone'      => $user->staffMember?->phone ?? $user->profile?->phone_number ?? '',
            'created_at' => $user->created_at?->format('Y-m-d') ?? '—',
        ];
    }

    public function apiStaffProfile(Request $request)
    {
        $user = $request->user();
        return response()->json([
            'success' => true,
            'user'    => $this->formatStaffProfilePayload($user),
        ]);
    }

    public function apiUpdateStaffProfile(Request $request)
    {
        $user = $request->user()->loadMissing(['staffMember', 'profile']);

        $phoneRules = ['nullable', 'string', 'max:30'];
        if ($user->profile) {
            $phoneRules[] = 'unique:profiles,phone_number,' . $user->profile->id;
        }

        $rules = [
            'name'  => 'required|string|max:100',
            'email' => 'required|string|email|max:150|unique:users,email,' . $user->id,
            'phone' => $phoneRules,
        ];

        if ($request->filled('password')) {
            $rules['current_password'] = 'required|string';
            $rules['password'] = 'required|string|min:6|confirmed';
        }

        $request->validate($rules, $this->arabicValidationMessages());

        if ($request->filled('password') && !Hash::check($request->current_password, $user->password)) {
            return response()->json([
                'success' => false,
                'message' => 'كلمة المرور الحالية غير صحيحة',
                'errors'  => ['current_password' => ['كلمة المرور الحالية غير صحيحة']],
            ], 422);
        }

        $user->name = trim($request->name);
        $user->email = strtolower(trim($request->email));
        if ($request->filled('password')) {
            $user->password = Hash::make($request->password);
        }
        $user->save();

        $phone = $request->filled('phone') ? trim($request->phone) : null;
        if ($user->staffMember) {
            $user->staffMember->update([
                'name'  => $user->name,
                'phone' => $phone,
            ]);
        } elseif ($user->profile) {
            $user->profile->update([
                'phone_number' => $phone,
            ]);
        }

        return response()->json([
            'success' => true,
            'message' => 'تم تحديث بيانات الملف الشخصي بنجاح',
            'user'    => $this->formatStaffProfilePayload($user->fresh()),
        ]);
    }

    public function apiLogout(Request $request)
    {
        $user = $request->user();
        if ($user) {
            $user->fcm_token = null;
            $user->save();
            $user->currentAccessToken()?->delete();
        }

        return response()->json([
            'success' => true,
            'message' => 'تم تسجيل الخروج بنجاح',
        ]);
    }

    public function updateFcmToken(Request $request)
    {
        $request->validate([
            'fcm_token' => 'nullable|string',
        ]);

        $user = $request->user();
        if ($user) {
            $fcmToken = $request->fcm_token;
            // Reject fake/generated tokens from old app versions
            if ($fcmToken && (str_starts_with($fcmToken, 'fcm_') || str_starts_with($fcmToken, 'fake_'))) {
                \Log::warning("[Auth] Rejected fake FCM token in updateFcmToken for user {$user->id}: {$fcmToken}");
                $fcmToken = null;
            }
            $user->fcm_token = $fcmToken;
            $user->save();
        }

        return response()->json([
            'success'   => true,
            'message'   => 'تم تحديث رمز FCM بنجاح',
            'fcm_token' => $user?->fcm_token,
        ]);
    }

    public function apiRegister(Request $request)
    {
        if (User::where('role', 'admin')->exists()) {
            return response()->json([
                'success' => false,
                'message' => 'تم تهيئة المسؤول بالفعل.',
            ], 422);
        }

        $request->validate([
            'store_name'   => 'required|string|max:100',
            'phone'        => 'required|string|max:20',
            'phone2'       => 'nullable|string|max:20',
            'receipt_logo' => 'nullable|image|mimes:png,jpg,jpeg,gif,svg|max:2048',
            'name'         => 'required|string|max:100',
            'email'        => 'required|string|email|max:150|unique:users',
            'password'     => 'required|string|min:6|confirmed',
        ], $this->arabicValidationMessages());

        $user = User::create([
            'name'     => $request->name,
            'email'    => $request->email,
            'password' => Hash::make($request->password),
            'role'     => 'admin',
        ]);

        Setting::set('receipt_name', $request->store_name);
        Setting::set('phone1', $request->phone);
        if ($request->phone2) {
            Setting::set('phone2', $request->phone2);
        }

        if ($request->hasFile('receipt_logo')) {
            $path = $request->file('receipt_logo')->store('settings', 'public');
            Setting::set('receipt_logo', $path);
        }

        $token = $user->createToken('auth_token')->plainTextToken;

        return response()->json([
            'success'       => true,
            'token'         => $token,
            'access_token'  => $token,
            'token_type'    => 'Bearer',
            'user'          => $user,
            'redirect_path' => '/',
            'message'       => 'تم تهيئة النظام وتسجيل حساب المسؤول بنجاح!',
        ]);
    }

    public function apiResetPassword(Request $request)
    {
        $request->validate([
            'email' => 'required|email',
        ]);

        $user = $this->findAdminOrSubAdminByEmail($request->email);
        if (!$user) {
            return response()->json([
                'success' => false,
                'message' => 'هذا البريد الإلكتروني غير موجود ضمن حسابات الأدمن أو السب أدمن أساساً',
            ], 404);
        }

        $token = strval(rand(100000, 999999));
        DB::table('password_reset_tokens')->updateOrInsert(
            ['email' => $user->email],
            [
                'token'      => $token,
                'created_at' => now(),
            ]
        );

        try {
            $this->sendResetOtpEmail($user, $token);
        } catch (\Throwable $e) {
            Log::error('SMTP Mail Error (API): ' . $e->getMessage());
            return response()->json([
                'success' => false,
                'message' => 'حدث خطأ أثناء إرسال البريد الإلكتروني. يرجى المحاولة لاحقاً.',
            ], 500);
        }

        return response()->json([
            'success' => true,
            'message' => 'تم إرسال رمز التحقق إلى بريدك الالكتروني بنجاح.',
        ]);
    }

    public function apiVerifyResetCode(Request $request)
    {
        $request->validate([
            'code'     => 'required',
            'password' => 'required|string|min:6|confirmed',
        ]);

        $reset = DB::table('password_reset_tokens')->where('token', $request->code)->first();
        if (!$reset) {
            return response()->json([
                'success' => false,
                'message' => 'رمز التحقق غير صحيح',
            ], 422);
        }

        $user = $this->findAdminOrSubAdminByEmail($reset->email);
        if (!$user) {
            return response()->json([
                'success' => false,
                'message' => 'هذا الحساب غير مصرح له بإعادة تعيين كلمة المرور',
            ], 403);
        }

        $user->password = Hash::make($request->password);
        $user->save();

        DB::table('password_reset_tokens')->where('token', $request->code)->delete();

        return response()->json([
            'success' => true,
            'message' => 'تم تغيير كلمة المرور بنجاح. يمكنك تسجيل الدخول الآن.',
        ]);
    }
}
