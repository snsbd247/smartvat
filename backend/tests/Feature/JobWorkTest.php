<?php

use App\Modules\Accounting\Models\JournalEntry;
use App\Modules\Accounting\Services\LedgerService;
use App\Modules\Inventory\Models\StockBalance;
use App\Modules\Inventory\Services\InventoryReportService;
use App\Modules\JobWork\Services\JobWorkService;
use App\Modules\Sales\Models\Customer;

beforeEach(function () {
    $this->company = makeCompany('ACME');
    setCompanyContext($this->company);
    mapInventoryAccounts($this->company); // accounts_receivable + processing_income
    $this->material = makeProduct($this->company, 'CUST-RM');
    $this->wh = makeWarehouse($this->company, 'WH1');
    $this->customer = Customer::create([
        'company_id' => $this->company->id, 'code' => 'CUS1', 'name' => 'Brand Owner Ltd', 'status' => 'active',
    ]);
    $this->jw = app(JobWorkService::class);
    $this->order = $this->jw->createOrder([
        'customer_id' => $this->customer->id, 'warehouse_id' => $this->wh->id, 'planned_qty' => 100,
    ]);
});

it('receives customer material into custody without touching company inventory or GL', function () {
    $this->jw->receiveCustomerMaterial($this->order, [['product_id' => $this->material->id, 'qty' => 100]]);

    // Customer-owned balance exists, valued at zero to the company.
    $bal = StockBalance::where('owner_type', 'customer')->first();
    expect((float) $bal->qty)->toBe(100.0);
    expect((int) $bal->owner_id)->toBe($this->customer->id);

    // No company-owned stock, and no journal entry was created for custody.
    expect(StockBalance::where('owner_type', 'company')->count())->toBe(0);
    expect(JournalEntry::count())->toBe(0);

    // Company inventory↔GL reconciliation unaffected (both zero).
    expect(app(InventoryReportService::class)->reconciliation()['in_balance'])->toBeTrue();
});

it('reconciles customer material: received − consumed = balance', function () {
    $this->jw->receiveCustomerMaterial($this->order, [['product_id' => $this->material->id, 'qty' => 100]]);
    $this->jw->consumeCustomerMaterial($this->order, [['product_id' => $this->material->id, 'qty' => 60]]);

    $recon = $this->jw->materialReconciliation($this->customer->id, $this->material->id);
    expect((float) $recon['received'])->toBe(100.0);
    expect((float) $recon['consumed_or_delivered'])->toBe(60.0);
    expect((float) $recon['balance'])->toBe(40.0);
});

it('charges the processing (conversion) service, not a sale of goods', function () {
    $invoice = $this->jw->processingInvoice([
        'customer_id' => $this->customer->id,
        'job_work_order_id' => $this->order->id,
        'qty' => 100, 'rate' => 5,
    ]);

    expect((float) $invoice->amount)->toBe(500.0);

    $ledger = app(LedgerService::class);
    // AR up, processing income recognised — no COGS / no goods sale.
    expect((float) $ledger->accountBalance(App\Modules\Accounting\Models\Account::where('code', '1200')->first()))->toBe(500.0);
    expect((float) $ledger->accountBalance(App\Modules\Accounting\Models\Account::where('code', '4300')->first()))->toBe(500.0);
});

it('records every custody movement as a numbered document, including production output', function () {
    $fg = makeProduct($this->company, 'CUST-FG');
    $r = $this->jw->receiveCustomerMaterial($this->order, [['product_id' => $this->material->id, 'qty' => 100]],
        ['customer_challan_no' => 'CC-1', 'vehicle_no' => 'DHAKA-11', 'date' => '2026-12-01']);
    expect($r->type)->toBe('receipt')->and($r->doc_no)->toStartWith('JWR-')->and($r->customer_challan_no)->toBe('CC-1');

    // 80 kg of material makes 40 finished pieces, still customer-owned and valued at zero.
    $o = $this->jw->recordOutput($this->order, [['product_id' => $fg->id, 'qty' => 40]], [['product_id' => $this->material->id, 'qty' => 80]]);
    expect($o->doc_no)->toStartWith('JWO-')->and($o->lines)->toHaveCount(2);
    $d = $this->jw->deliverCustomerGoods($this->order, [['product_id' => $fg->id, 'qty' => 30]]);
    expect($d->doc_no)->toStartWith('JWD-');

    $rows = collect($this->jw->custodyBalances($this->customer->id))->keyBy('product_id');
    expect((float) $rows[$this->material->id]['received'])->toBe(100.0)
        ->and((float) $rows[$this->material->id]['consumed'])->toBe(80.0)
        ->and((float) $rows[$this->material->id]['balance'])->toBe(20.0)
        ->and((float) $rows[$fg->id]['produced'])->toBe(40.0)
        ->and((float) $rows[$fg->id]['delivered'])->toBe(30.0)
        ->and((float) $rows[$fg->id]['balance'])->toBe(10.0);
    expect(StockBalance::where('owner_type', 'company')->count())->toBe(0);
    expect(JournalEntry::count())->toBe(0);

    // Cannot deliver more than is held in custody.
    expect(fn () => $this->jw->deliverCustomerGoods($this->order, [['product_id' => $fg->id, 'qty' => 11]]))->toThrow(Exception::class);

    // A completed order takes no more movements.
    $this->jw->complete($this->order);
    expect(fn () => $this->jw->receiveCustomerMaterial($this->order->fresh(), [['product_id' => $this->material->id, 'qty' => 1]]))
        ->toThrow(InvalidArgumentException::class);
});

it('charges VAT on the processing service and defaults the rate from the contract', function () {
    $contract = $this->jw->createContract(['customer_id' => $this->customer->id, 'processing_rate' => 4]);
    $order = $this->jw->createOrder(['customer_id' => $this->customer->id, 'warehouse_id' => $this->wh->id, 'manufacturing_contract_id' => $contract->id]);

    $inv = $this->jw->processingInvoice(['customer_id' => $this->customer->id, 'job_work_order_id' => $order->id, 'qty' => 100, 'vat_rate' => 15]);
    expect((float) $inv->rate)->toBe(4.0)
        ->and((float) $inv->amount)->toBe(400.0)
        ->and((float) $inv->vat_amount)->toBe(60.0)
        ->and((float) $inv->total)->toBe(460.0);

    $acct = fn ($code) => (float) app(LedgerService::class)->accountBalance(App\Modules\Accounting\Models\Account::where('code', $code)->first());
    expect($acct('1200'))->toBe(460.0)->and($acct('4300'))->toBe(400.0)->and($acct('2100'))->toBe(60.0);
    expect(App\Modules\Vat\Models\VatClassification::where('source_type', 'processing_invoice')->value('transaction_type_code'))->toBe('service_sale');

    $other = Customer::create(['company_id' => $this->company->id, 'code' => 'CUS2', 'name' => 'Other', 'status' => 'active']);
    expect(fn () => $this->jw->processingInvoice(['customer_id' => $other->id, 'job_work_order_id' => $order->id, 'qty' => 1, 'rate' => 1]))
        ->toThrow(InvalidArgumentException::class);
});

it('serves order documents, a printable challan and the custody report over the API', function () {
    $user = makeUserInCompany($this->company, 'admin');
    Laravel\Sanctum\Sanctum::actingAs($user);
    $h = ['X-Company-Id' => (string) $this->company->id];

    $doc = $this->withHeaders($h)->postJson("/api/job-work/orders/{$this->order->id}/receive-material", [
        'customer_challan_no' => 'CC-9', 'lines' => [['product_id' => $this->material->id, 'qty' => 50]],
    ])->assertCreated()->json('document');
    $this->withHeaders($h)->postJson("/api/job-work/orders/{$this->order->id}/deliver", [
        'lines' => [['product_id' => $this->material->id, 'qty' => 5]],
    ])->assertCreated();

    $this->withHeaders($h)->getJson("/api/job-work/orders/{$this->order->id}/documents")->assertOk()
        ->assertJsonCount(2, 'documents')->assertJsonPath('balances.0.balance', '45.0000');
    $this->withHeaders($h)->getJson("/api/job-work/documents/{$doc['id']}")->assertOk()
        ->assertJsonPath('document.customer_challan_no', 'CC-9')
        ->assertJsonPath('document.customer.name', 'Brand Owner Ltd')
        ->assertJsonPath('document.lines.0.product.code', 'CUST-RM');
    $this->withHeaders($h)->getJson('/api/job-work/material-reconciliation')->assertOk()->assertJsonPath('rows.0.balance', '45.0000');
    $this->withHeaders($h)->postJson("/api/job-work/orders/{$this->order->id}/complete")->assertOk()->assertJsonPath('status', 'completed');
    $this->withHeaders($h)->postJson("/api/job-work/orders/{$this->order->id}/complete")->assertStatus(422);
});
