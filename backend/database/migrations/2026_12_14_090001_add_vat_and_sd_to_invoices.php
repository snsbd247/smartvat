<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * VAT and Supplementary Duty (SD) on sales and purchase invoices, carried through
 * to sales returns (credit notes). Rates are percentages as on Mushak 6.3.
 * Existing companies get the VAT GL accounts and account-map roles.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('sales_order_lines', function (Blueprint $table) {
            $table->decimal('sd_rate', 8, 4)->default(0);
            $table->decimal('vat_rate', 8, 4)->default(0);
        });

        Schema::table('sales_invoice_lines', function (Blueprint $table) {
            $table->string('vat_rate_code', 24)->nullable();
            $table->string('tax_treatment', 32)->nullable();
            $table->decimal('sd_rate', 8, 4)->default(0);
            $table->decimal('sd_amount', 18, 4)->default(0);
            $table->decimal('vat_rate', 8, 4)->default(0);
            $table->decimal('vat_amount', 18, 4)->default(0);
        });
        Schema::table('sales_invoices', function (Blueprint $table) {
            $table->decimal('sd_total', 18, 4)->default(0);
            $table->decimal('vat_total', 18, 4)->default(0);
        });

        Schema::table('purchase_invoice_lines', function (Blueprint $table) {
            $table->string('vat_rate_code', 24)->nullable();
            $table->decimal('vat_rate', 8, 4)->default(0);
            $table->decimal('vat_amount', 18, 4)->default(0);
            $table->boolean('vat_rebatable')->default(true);
        });
        Schema::table('purchase_invoices', function (Blueprint $table) {
            $table->decimal('vat_total', 18, 4)->default(0);
        });

        Schema::table('sales_return_lines', function (Blueprint $table) {
            $table->decimal('sd_amount', 18, 4)->default(0);
            $table->decimal('vat_amount', 18, 4)->default(0);
        });
        Schema::table('sales_returns', function (Blueprint $table) {
            $table->decimal('sd_amount', 18, 4)->default(0);
            $table->decimal('vat_amount', 18, 4)->default(0);
        });

        Schema::table('purchase_return_lines', function (Blueprint $table) {
            $table->decimal('vat_rate', 8, 4)->default(0);
            $table->decimal('vat_amount', 18, 4)->default(0);
        });
        Schema::table('purchase_returns', function (Blueprint $table) {
            $table->decimal('vat_amount', 18, 4)->default(0);
        });

        // VAT accounts + map roles for companies that already have an account map.
        $accounts = [
            'output_vat' => ['2100', 'VAT Payable (Output VAT)', 'liability', 'credit'],
            'sd_payable' => ['2110', 'Supplementary Duty Payable', 'liability', 'credit'],
            'input_vat' => ['1250', 'Input VAT Recoverable', 'asset', 'debit'],
            'vat_non_rebatable' => ['5400', 'Non-rebatable VAT', 'expense', 'debit'],
        ];
        $companyIds = DB::table('company_account_map')->distinct()->pluck('company_id');
        foreach ($companyIds as $companyId) {
            foreach ($accounts as $key => [$code, $name, $type, $normal]) {
                if (DB::table('company_account_map')->where('company_id', $companyId)->where('key', $key)->exists()) {
                    continue;
                }
                $accountId = DB::table('chart_of_accounts')->where('company_id', $companyId)->where('code', $code)->value('id');
                if ($accountId === null) {
                    $accountId = DB::table('chart_of_accounts')->insertGetId([
                        'company_id' => $companyId, 'code' => $code, 'name' => $name, 'type' => $type,
                        'normal_balance' => $normal, 'is_postable' => true, 'status' => 'active',
                        'created_at' => now(), 'updated_at' => now(),
                    ]);
                }
                DB::table('company_account_map')->insert([
                    'company_id' => $companyId, 'key' => $key, 'account_id' => $accountId,
                    'created_at' => now(), 'updated_at' => now(),
                ]);
            }
        }
    }

    public function down(): void
    {
        Schema::table('purchase_returns', fn (Blueprint $t) => $t->dropColumn(['vat_amount']));
        Schema::table('purchase_return_lines', fn (Blueprint $t) => $t->dropColumn(['vat_rate', 'vat_amount']));
        Schema::table('sales_returns', fn (Blueprint $t) => $t->dropColumn(['sd_amount', 'vat_amount']));
        Schema::table('sales_return_lines', fn (Blueprint $t) => $t->dropColumn(['sd_amount', 'vat_amount']));
        Schema::table('purchase_invoices', fn (Blueprint $t) => $t->dropColumn(['vat_total']));
        Schema::table('purchase_invoice_lines', fn (Blueprint $t) => $t->dropColumn(['vat_rate_code', 'vat_rate', 'vat_amount', 'vat_rebatable']));
        Schema::table('sales_invoices', fn (Blueprint $t) => $t->dropColumn(['sd_total', 'vat_total']));
        Schema::table('sales_invoice_lines', fn (Blueprint $t) => $t->dropColumn(['vat_rate_code', 'tax_treatment', 'sd_rate', 'sd_amount', 'vat_rate', 'vat_amount']));
        Schema::table('sales_order_lines', fn (Blueprint $t) => $t->dropColumn(['sd_rate', 'vat_rate']));
    }
};
