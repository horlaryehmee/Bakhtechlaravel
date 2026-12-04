<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/** State / region of each visit (e.g. "Lagos"), for "top locations by state" reports. */
return new class extends Migration
{
    public function up(): void
    {
        if (Schema::hasTable('visits') && ! Schema::hasColumn('visits', 'region')) {
            Schema::table('visits', function (Blueprint $table) {
                $table->string('region', 80)->nullable()->after('country');
            });
        }
    }

    public function down(): void
    {
        if (Schema::hasColumn('visits', 'region')) {
            Schema::table('visits', function (Blueprint $table) {
                $table->dropColumn('region');
            });
        }
    }
};
