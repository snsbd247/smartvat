<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;
use Spatie\Permission\Models\Permission;
use Spatie\Permission\Models\Role;
use Spatie\Permission\PermissionRegistrar;

return new class extends Migration
{
    public function up(): void
    {
        // Layout of the official form is configured per company (part + order),
        // never hard-coded; verification records who verified it and on what basis.
        Schema::table('vat_return_notes', function (Blueprint $table) {
            $table->string('form_part', 120)->nullable()->after('subform');
            $table->unsignedInteger('sort_order')->default(0)->after('form_part');
            $table->foreignId('created_by')->nullable()->after('verification_status')->constrained('users')->nullOnDelete();
            $table->foreignId('verified_by')->nullable()->after('created_by')->constrained('users')->nullOnDelete();
            $table->timestamp('verified_at')->nullable()->after('verified_by');
        });
        Schema::table('vat_note_mappings', function (Blueprint $table) {
            $table->timestamp('verified_at')->nullable()->after('verified_by');
            $table->string('verification_ref')->nullable()->after('verified_at');
        });
        Schema::table('vat_transaction_classifications', function (Blueprint $table) {
            $table->decimal('sd_amount', 18, 4)->default(0)->after('taxable_amount');
        });

        // Practitioner verification permission + role (admin keeps it too).
        if (Schema::hasTable('permissions')) {
            app(PermissionRegistrar::class)->forgetCachedPermissions();
            app(PermissionRegistrar::class)->setPermissionsTeamId(null);
            $perm = Permission::findOrCreate('vat.verify', 'web');
            $practitioner = Role::findOrCreate('vat-practitioner', 'web');
            foreach (['vat.view', 'reports.view'] as $p) {
                Permission::findOrCreate($p, 'web');
            }
            $practitioner->syncPermissions(['vat.view', 'vat.verify', 'reports.view']);
            foreach (['super-admin', 'admin'] as $r) {
                Role::where('name', $r)->where('guard_name', 'web')->first()?->givePermissionTo($perm);
            }
            app(PermissionRegistrar::class)->forgetCachedPermissions();
        }
    }

    public function down(): void
    {
        Schema::table('vat_transaction_classifications', fn (Blueprint $t) => $t->dropColumn('sd_amount'));
        Schema::table('vat_note_mappings', fn (Blueprint $t) => $t->dropColumn(['verified_at', 'verification_ref']));
        Schema::table('vat_return_notes', function (Blueprint $table) {
            $table->dropConstrainedForeignId('verified_by');
            $table->dropConstrainedForeignId('created_by');
            $table->dropColumn(['form_part', 'sort_order', 'verified_at']);
        });
    }
};
