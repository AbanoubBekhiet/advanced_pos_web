<?php

namespace App\Http\Controllers;

abstract class Controller
{
    protected function arabicValidationMessages(): array
    {
        return [
            'name.required'             => 'الاسم مطلوب.',
            'name.max'                  => 'الاسم طويل جداً.',
            'store_name.required'       => 'اسم المتجر مطلوب.',
            'shop_name.required'        => 'اسم المحل مطلوب.',
            'email.required'            => 'البريد الإلكتروني مطلوب.',
            'email.required_without'    => 'يرجى إدخال البريد الإلكتروني أو رقم الهاتف.',
            'email.email'               => 'يرجى إدخال بريد إلكتروني صحيح.',
            'email.unique'              => 'البريد الإلكتروني مسجل بالفعل لحساب آخر.',
            'phone.required'            => 'رقم الهاتف مطلوب.',
            'phone.unique'              => 'رقم الهاتف مسجل بالفعل لحساب آخر.',
            'phone_number.unique'       => 'رقم الهاتف مسجل بالفعل لحساب آخر.',
            'current_password.required' => 'يرجى إدخال كلمة المرور الحالية.',
            'password.required'         => 'كلمة المرور مطلوبة.',
            'password.min'              => 'يجب أن لا تقل كلمة المرور عن :min أحرف.',
            'password.confirmed'        => 'تأكيد كلمة المرور غير متطابق.',
            'code.required'             => 'رمز التحقق مطلوب.',
            'region_id.required'        => 'يرجى اختيار المنطقة.',
            'region_id.exists'          => 'المنطقة المختارة غير موجودة.',
        ];
    }
}
