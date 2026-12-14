<?php

use App\Modules\Accounting\Models\Account;
use App\Modules\Accounting\Services\LedgerService;
use App\Modules\Inventory\Models\StockBalance;
use App\Modules\Inventory\Services\InventoryReportService;
use App\Modules\Inventory\Services\InventoryService;
use App\Modules\Sales\Models\Customer;
use App\Modules\Sales\Services\CustomerLedgerService;
use App\Modules\Sales\Services\SalesService;
use App\Modules\Vat\Models\VatClassification;

beforeEach(function () {
    $this->company = makeCompany('ACME');
    setCompanyContext($this->company);
    mapInventoryAccounts($this->company);
    $this->product = makeProduct($this->company, 'FG1');
    $this->wh = makeWarehouse($this->company, 'WH1');
    $this->customer = Customer::create(['company_id' => $this->company->id, 'code' => 'C1', 'name' => 'Buyer', 'status' => 'active']);
    $this->other = Customer::create(['company_id' => $this->company->id, 'code' => 'C2', 'name' => 'Other', 'status' => 'active']);
    app(InventoryService::class)->receipt([
        'warehouse_id' => $this->wh->id,
        'lines' => [['product_id' => $this->product->id, 'qty' => 100, 'unit_cost' => 10]],
    ]);
    $this->sales = app(SalesService::class);
});

function bal(string $code): float
{
    return (float) app(LedgerService::class)->accountBalance(Account::where('code', $code)->first());
}

function vatInvoice($t, array $extra = [])
{
    return $t->sales->postInvoice(array_merge([
        'customer_id' => $t->customer->id,
        'lines' => [['product_id' => $t->product->id, 'qty' => 10, 'unit_price' => 100, 'line_total' => 1000, 'sd_rate' => 10, 'vat_rate' => 15]],
    ], $extra));
}

it('posts SD and VAT on a sales invoice (Mushak 6.3 arithmetic)', function () {
    $inv = vatInvoice($this);

    // SD = 1000 x 10% = 100; VAT = (1000 + 100) x 15% = 165; total 1265.
    expect((float) $inv->sd_total)->toBe(100.0);
    expect((float) $inv->vat_total)->toBe(165.0);
    expect((float) $inv->total)->toBe(1265.0);
    expect(bal('4000'))->toBe(1000.0);
    expect(bal('2110'))->toBe(100.0);
    expect(bal('2100'))->toBe(165.0);
    expect((float) app(CustomerLedgerService::class)->outstanding($this->customer->id))->toBe(1265.0);

    // Classified for Mushak 9.1 (no verified mapping yet -> review, never a guessed note).
    $c = VatClassification::where('source_type', 'sales_invoice')->first();
    expect($c->transaction_type_code)->toBe('local_sale');
    expect($c->tax_treatment_code)->toBe('standard');
    expect((float) $c->taxable_amount)->toBe(1100.0);
    expect((float) $c->vat_amount)->toBe(165.0);
    expect($c->status)->toBe('review_required');
});

it('rejects VAT on an export invoice and a line total that does not match qty x price', function () {
    expect(fn () => vatInvoice($this, ['kind' => 'export', 'exchange_rate' => 110]))
        ->toThrow(InvalidArgumentException::class);
    expect(fn () => $this->sales->postInvoice([
        'customer_id' => $this->customer->id,
        'lines' => [['product_id' => $this->product->id, 'qty' => 10, 'unit_price' => 100, 'line_total' => 50]],
    ]))->toThrow(InvalidArgumentException::class);
});

it('blocks delivery beyond the invoiced quantity or to another customer', function () {
    $inv = vatInvoice($this);
    $base = ['customer_id' => $this->customer->id, 'warehouse_id' => $this->wh->id, 'sales_invoice_id' => $inv->id];

    $this->sales->deliver($base + ['lines' => [['product_id' => $this->product->id, 'qty' => 6]]]);
    expect(fn () => $this->sales->deliver($base + ['lines' => [['product_id' => $this->product->id, 'qty' => 5]]]))
        ->toThrow(InvalidArgumentException::class);
    $this->sales->deliver($base + ['lines' => [['product_id' => $this->product->id, 'qty' => 4]]]);

    expect(fn () => $this->sales->deliver(['customer_id' => $this->other->id] + $base + ['lines' => [['product_id' => $this->product->id, 'qty' => 1]]]))
        ->toThrow(InvalidArgumentException::class);
    expect((float) StockBalance::first()->qty)->toBe(90.0);
});

it('credit note reverses SD and VAT at invoice rates, caps quantity and price, and returns goods at their delivered cost', function () {
    $inv = vatInvoice($this);
    $this->sales->deliver([
        'customer_id' => $this->customer->id, 'warehouse_id' => $this->wh->id, 'sales_invoice_id' => $inv->id,
        'lines' => [['product_id' => $this->product->id, 'qty' => 10]],
    ]);
    // Later purchases at a different cost must not change the return cost.
    app(InventoryService::class)->receipt([
        'warehouse_id' => $this->wh->id,
        'lines' => [['product_id' => $this->product->id, 'qty' => 10, 'unit_cost' => 40]],
    ]);

    $base = ['customer_id' => $this->customer->id, 'warehouse_id' => $this->wh->id, 'sales_invoice_id' => $inv->id];
    $ret = $this->sales->returnGoods($base + ['lines' => [['product_id' => $this->product->id, 'qty' => 4]]]);

    expect((float) $ret->amount)->toBe(400.0);        // invoice price by default
    expect((float) $ret->sd_amount)->toBe(40.0);
    expect((float) $ret->vat_amount)->toBe(66.0);     // (400 + 40) x 15%
    expect((float) $ret->cogs_value)->toBe(40.0);     // 4 x delivered cost 10
    expect(bal('2100'))->toBe(99.0);
    expect(bal('2110'))->toBe(60.0);
    expect((float) app(CustomerLedgerService::class)->outstanding($this->customer->id))->toBe(1265.0 - 506.0);
    expect(app(InventoryReportService::class)->reconciliation()['in_balance'])->toBeTrue();

    expect(fn () => $this->sales->returnGoods($base + ['lines' => [['product_id' => $this->product->id, 'qty' => 7]]]))
        ->toThrow(InvalidArgumentException::class);  // only 6 left
    expect(fn () => $this->sales->returnGoods($base + ['lines' => [['product_id' => $this->product->id, 'qty' => 1, 'unit_price' => 150]]]))
        ->toThrow(InvalidArgumentException::class);  // above invoiced price
    expect(fn () => $this->sales->returnGoods(['customer_id' => $this->other->id] + $base + ['lines' => [['product_id' => $this->product->id, 'qty' => 1]]]))
        ->toThrow(InvalidArgumentException::class);  // other customer
});

it('export return reduces export revenue at the invoice rate', function () {
    $inv = $this->sales->postInvoice([
        'customer_id' => $this->customer->id, 'kind' => 'export', 'currency' => 'USD', 'exchange_rate' => 110,
        'lines' => [['product_id' => $this->product->id, 'qty' => 10, 'unit_price' => 5, 'line_total' => 50]],
    ]);
    $this->sales->deliver([
        'customer_id' => $this->customer->id, 'warehouse_id' => $this->wh->id, 'sales_invoice_id' => $inv->id,
        'lines' => [['product_id' => $this->product->id, 'qty' => 10]],
    ]);
    $this->sales->returnGoods([
        'customer_id' => $this->customer->id, 'warehouse_id' => $this->wh->id, 'sales_invoice_id' => $inv->id,
        'lines' => [['product_id' => $this->product->id, 'qty' => 2]],
    ]);

    expect(bal('4100'))->toBe(5500.0 - 1100.0); // 2 x 5 USD x 110
    expect(bal('4000'))->toBe(0.0);
});

it('serves the Mushak 6.3 invoice data and the Mushak 9.1 period summary over the API', function () {
    $inv = vatInvoice($this);
    $this->sales->deliver([
        'customer_id' => $this->customer->id, 'warehouse_id' => $this->wh->id, 'sales_invoice_id' => $inv->id,
        'lines' => [['product_id' => $this->product->id, 'qty' => 10]],
    ]);
    $this->sales->returnGoods([
        'customer_id' => $this->customer->id, 'warehouse_id' => $this->wh->id, 'sales_invoice_id' => $inv->id,
        'lines' => [['product_id' => $this->product->id, 'qty' => 2]],
    ]);
    \Laravel\Sanctum\Sanctum::actingAs(makeUserInCompany($this->company, 'admin'));
    $h = ['X-Company-Id' => (string) $this->company->id];

    $this->withHeaders($h)->getJson("/api/sales-invoices/{$inv->id}")
        ->assertOk()
        ->assertJsonPath('invoice.inv_no', $inv->inv_no)
        ->assertJsonPath('invoice.lines.0.product.code', 'FG1')
        ->assertJsonStructure(['seller' => ['name', 'bin', 'address']]);
    $this->withHeaders($h)->getJson('/api/sales-invoices')->assertOk()->assertJsonCount(1);

    $d = now()->toDateString();
    $s = $this->withHeaders($h)->getJson("/api/vat/return-summary?from={$d}&to={$d}")->assertOk()->json();
    expect((float) $s['output']['vat'])->toBe(165.0);
    expect((float) $s['credit_notes']['vat'])->toBe(33.0);          // (200 + 20) x 15%
    expect((float) $s['net']['vat_payable'])->toBe(132.0);
    expect((float) $s['net']['sd_payable'])->toBe(80.0);
    expect((float) $s['net']['vat_payable'])->toBe(bal('2100') - bal('1250'));
});
