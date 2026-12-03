<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Leads from the /online-store sales page. Synced into the CRM as source "store"
 * (contact + activity + deal), alongside contact messages, quotes and bookings.
 */
return new class extends Migration
{
    public function up(): void
    {
        if (Schema::hasTable('store_leads')) {
            return;
        }

        Schema::create('store_leads', function (Blueprint $table) {
            $table->id();
            $table->string('reference', 20)->unique();
            $table->string('name', 120);
            $table->string('business_name', 120)->nullable();
            $table->string('email', 190)->index();
            $table->string('phone', 60);
            $table->string('business_type', 40)->nullable();
            $table->string('current_channel', 40)->nullable();
            $table->string('ordering', 40)->nullable();
            $table->string('product_count', 20)->nullable();
            $table->string('has_domain', 10)->nullable();
            $table->string('timeline', 20)->nullable();
            $table->string('contact_pref', 20)->nullable();
            $table->text('message')->nullable();
            $table->string('subject', 190)->nullable();   // one-line summary shown in the CRM
            $table->text('summary')->nullable();          // all answers, shown in the CRM activity
            $table->unsignedTinyInteger('score')->default(0);
            $table->string('status', 30)->default('received');
            $table->string('spam_reason', 120)->nullable();
            $table->string('utm_source', 100)->nullable();
            $table->string('utm_medium', 100)->nullable();
            $table->string('utm_campaign', 100)->nullable();
            $table->string('referrer', 1000)->nullable();
            $table->string('ip_hash', 64)->nullable()->index();
            $table->string('user_agent', 1000)->nullable();
            $table->timestamp('notified_at')->nullable();
            $table->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('store_leads');
    }
};
