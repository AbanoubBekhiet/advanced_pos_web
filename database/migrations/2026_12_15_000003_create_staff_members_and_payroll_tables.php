<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Run the migrations.
     */
    public function up(): void
    {
        if (!Schema::hasTable('staff_members')) {
            Schema::create('staff_members', function (Blueprint $table) {
                $table->id();
                $table->string('type', 20)->index(); // 'employee' | 'worker'
                $table->foreignId('user_id')->nullable()->constrained('users')->nullOnDelete();
                $table->string('name');
                $table->string('phone', 50)->nullable();
                $table->string('job_title', 120)->nullable();
                $table->string('pay_type', 20)->default('monthly'); // 'daily' | 'weekly' | 'monthly'
                $table->decimal('wage_amount', 12, 2)->default(0);
                $table->boolean('is_active')->default(true);
                $table->text('notes')->nullable();
                $table->timestamps();
            });
        }

        if (!Schema::hasTable('staff_day_logs')) {
            Schema::create('staff_day_logs', function (Blueprint $table) {
                $table->id();
                $table->foreignId('staff_member_id')->constrained('staff_members')->cascadeOnDelete();
                $table->date('date');
                $table->boolean('is_paid')->default(false);
                $table->boolean('is_leave')->default(false);
                $table->string('notes')->nullable();
                $table->timestamps();

                $table->unique(['staff_member_id', 'date']);
                $table->index(['staff_member_id', 'date']);
            });
        }

        if (!Schema::hasTable('staff_period_payments')) {
            Schema::create('staff_period_payments', function (Blueprint $table) {
                $table->id();
                $table->foreignId('staff_member_id')->constrained('staff_members')->cascadeOnDelete();
                $table->unsignedSmallInteger('year');
                $table->unsignedTinyInteger('month');
                $table->string('period_type', 20); // 'week' | 'month'
                $table->unsignedTinyInteger('period_index'); // 1..5 for week, 1 for month
                $table->boolean('is_paid')->default(false);
                $table->decimal('amount', 12, 2)->default(0);
                $table->date('paid_at')->nullable();
                $table->string('notes')->nullable();
                $table->timestamps();

                $table->unique(['staff_member_id', 'year', 'month', 'period_type', 'period_index'], 'staff_period_unique');
            });
        }

        if (!Schema::hasTable('staff_financial_entries')) {
            Schema::create('staff_financial_entries', function (Blueprint $table) {
                $table->id();
                $table->foreignId('staff_member_id')->constrained('staff_members')->cascadeOnDelete();
                $table->string('entry_type', 20)->index(); // 'deduction' | 'advance'
                $table->date('entry_date')->index();
                $table->decimal('amount', 12, 2);
                $table->string('reason')->nullable();
                $table->timestamps();
            });
        }
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::dropIfExists('staff_financial_entries');
        Schema::dropIfExists('staff_period_payments');
        Schema::dropIfExists('staff_day_logs');
        Schema::dropIfExists('staff_members');
    }
};
