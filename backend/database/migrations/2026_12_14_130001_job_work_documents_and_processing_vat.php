<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        // Every custody movement is a numbered document (receipt, consumption,
        // output, delivery) with its own lines, so it can be listed and printed.
        Schema::create('job_work_documents', function (Blueprint $table) {
            $table->id();
            $table->foreignId('company_id')->constrained()->cascadeOnDelete();
            $table->foreignId('job_work_order_id')->constrained('job_work_orders')->cascadeOnDelete();
            $table->foreignId('customer_id')->constrained('customers');
            $table->string('type', 16); // receipt | consumption | output | delivery
            $table->string('doc_no', 40);
            $table->date('date');
            $table->string('customer_challan_no', 64)->nullable();
            $table->string('vehicle_no', 64)->nullable();
            $table->string('note')->nullable();
            $table->foreignId('created_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamps();
            $table->unique(['company_id', 'doc_no']);
            $table->index(['company_id', 'job_work_order_id']);
        });
        Schema::create('job_work_document_lines', function (Blueprint $table) {
            $table->id();
            $table->foreignId('company_id')->constrained()->cascadeOnDelete();
            $table->foreignId('job_work_document_id')->constrained('job_work_documents')->cascadeOnDelete();
            $table->foreignId('product_id')->constrained('products');
            $table->unsignedBigInteger('batch_id')->default(0);
            $table->string('direction', 4); // in | out (of custody)
            $table->decimal('qty', 18, 4);
            $table->timestamps();
        });

        Schema::table('processing_invoices', function (Blueprint $table) {
            $table->string('description')->nullable()->after('job_work_order_id');
            $table->decimal('vat_rate', 8, 4)->default(0)->after('amount');
            $table->decimal('vat_amount', 18, 4)->default(0)->after('vat_rate');
            $table->decimal('total', 18, 4)->default(0)->after('vat_amount');
        });
        DB::table('processing_invoices')->update(['total' => DB::raw('amount')]);

        Schema::table('job_work_orders', function (Blueprint $table) {
            $table->timestamp('completed_at')->nullable()->after('status');
        });
    }

    public function down(): void
    {
        Schema::table('job_work_orders', fn (Blueprint $t) => $t->dropColumn('completed_at'));
        Schema::table('processing_invoices', fn (Blueprint $t) => $t->dropColumn(['description', 'vat_rate', 'vat_amount', 'total']));
        Schema::dropIfExists('job_work_document_lines');
        Schema::dropIfExists('job_work_documents');
    }
};
