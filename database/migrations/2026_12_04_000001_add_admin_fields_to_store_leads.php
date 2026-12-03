<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Admin follow-up for online store leads: a pipeline stage, private notes,
 * product photos the client uploaded, and when the client confirmation was sent.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('store_leads', function (Blueprint $table) {
            if (! Schema::hasColumn('store_leads', 'stage')) {
                $table->string('stage', 30)->default('new')->index()->after('status');
            }
            if (! Schema::hasColumn('store_leads', 'notes')) {
                $table->text('notes')->nullable()->after('stage');
            }
            if (! Schema::hasColumn('store_leads', 'product_images')) {
                $table->text('product_images')->nullable()->after('message'); // JSON list of private file paths
            }
            if (! Schema::hasColumn('store_leads', 'client_notified_at')) {
                $table->timestamp('client_notified_at')->nullable()->after('notified_at');
            }
        });
    }

    public function down(): void
    {
        Schema::table('store_leads', function (Blueprint $table) {
            $table->dropColumn(['stage', 'notes', 'product_images', 'client_notified_at']);
        });
    }
};
