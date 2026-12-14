<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    // The supplier's delivery challan (purchase challan) that came with the goods.
    public function up(): void
    {
        Schema::table('goods_receipt_notes', function (Blueprint $table) {
            $table->string('supplier_challan_no', 64)->nullable()->after('reference');
            $table->date('supplier_challan_date')->nullable()->after('supplier_challan_no');
            $table->index(['company_id', 'supplier_id', 'date'], 'grn_co_supplier_date_idx');
        });
    }

    public function down(): void
    {
        Schema::table('goods_receipt_notes', function (Blueprint $table) {
            $table->dropIndex('grn_co_supplier_date_idx');
            $table->dropColumn(['supplier_challan_no', 'supplier_challan_date']);
        });
    }
};
