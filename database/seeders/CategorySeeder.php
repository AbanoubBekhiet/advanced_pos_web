<?php

namespace Database\Seeders;

use Illuminate\Database\Console\Seeds\WithoutModelEvents;
use Illuminate\Database\Seeder;
use App\Models\Category;
class CategorySeeder extends Seeder
{
    /**
     * Run the database seeds.
     */
    public function run(): void
    {
        $categories = [
            ['id' => 1, 'name' => 'منتجات البان'],
            ['id' => 2, 'name' => 'مستحضرات تجميل'],
            ['id' => 3, 'name' => 'مساحيق'],
            ['id' => 4, 'name' => 'مشروبات وعصائر'],
            ['id' => 5, 'name' => 'مواد غذائية أساسية'],
            ['id' => 6, 'name' => 'حلويات ومقرمشات'],
            ['id' => 7, 'name' => 'معلبات وصلصات'],
            ['id' => 8, 'name' => 'ورقيات ومنتجات منزلية'],
        ];

        foreach ($categories as $category) {
            Category::updateOrCreate(['id' => $category['id']], $category);
        }
    }
}
