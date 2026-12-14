<?php

use App\Modules\Inventory\Services\InventoryService;
use App\Modules\Purchase\Models\Supplier;
use App\Modules\Purchase\Services\PurchaseService;
use App\Modules\Sales\Models\Customer;
use App\Modules\Sales\Services\SalesService;
use Laravel\Sanctum\Sanctum;

beforeEach(function () {
    $this->company = makeCompany('ACME');
    setCompanyContext($this->company);
    mapInventoryAccounts($this->company);
    $this->h = ['X-Company-Id' => (string) $this->company->id];
    $this->product = makeProduct($this->company, 'FG1');
    $this->wh = makeWarehouse($this->company, 'WH1');
    $this->customer = Customer::create(['company_id' => $this->company->id, 'code' => 'C1', 'name' => 'Buyer Ltd', 'bin' => '111', 'status' => 'active']);
    $this->other = Customer::create(['company_id' => $this->company->id, 'code' => 'C2', 'name' => 'Other', 'status' => 'active']);
    $this->supplier = Supplier::create(['company_id' => $this->company->id, 'code' => 'S1', 'name' => 'Resin Co', 'status' => 'active']);
});

it('shows a customer profile with sales orders, invoices, delivery challans and returns', function () {
    app(InventoryService::class)->receipt(['warehouse_id' => $this->wh->id, 'lines' => [['product_id' => $this->product->id, 'qty' => 100, 'unit_cost' => 10]]]);
    $sales = app(SalesService::class);
    $line = ['product_id' => $this->product->id, 'qty' => 10, 'unit_price' => 100, 'line_total' => 1000, 'vat_rate' => 15];
    $inv = $sales->postInvoice(['customer_id' => $this->customer->id, 'lines' => [$line]]);
    $sales->postInvoice(['customer_id' => $this->other->id, 'lines' => [$line]]); // must not show
    $sales->deliver(['customer_id' => $this->customer->id, 'warehouse_id' => $this->wh->id, 'sales_invoice_id' => $inv->id,
        'lines' => [['product_id' => $this->product->id, 'qty' => 6]]]);
    $sales->returnGoods(['customer_id' => $this->customer->id, 'warehouse_id' => $this->wh->id, 'sales_invoice_id' => $inv->id,
        'lines' => [['product_id' => $this->product->id, 'qty' => 2]]]);

    Sanctum::actingAs(makeUserInCompany($this->company, 'viewer'));
    $res = $this->withHeaders($this->h)->getJson("/api/customers/{$this->customer->id}/profile")->assertOk();

    $res->assertJsonPath('party.name', 'Buyer Ltd')
        ->assertJsonCount(1, 'sales_invoices')
        ->assertJsonPath('sales_invoices.0.number', $inv->inv_no)
        ->assertJsonPath('sales_invoices.0.lines.0.product', 'FG1 — Product FG1')
        ->assertJsonCount(1, 'delivery_challans')
        ->assertJsonPath('delivery_challans.0.invoice_no', $inv->inv_no)
        ->assertJsonPath('delivery_challans.0.lines.0.qty', '6.0000')
        ->assertJsonCount(1, 'sales_returns')
        ->assertJsonPath('summary.counts.sales_invoices', 1);
    expect((float) $res->json('summary.invoiced'))->toBe(1150.0);
    expect((float) $res->json('summary.outstanding'))->toBe(1150.0 - 230.0);

    // Another company's user cannot open it.
    $foreign = makeCompany('BETA');
    Sanctum::actingAs(makeUserInCompany($foreign, 'admin'));
    $this->withHeaders(['X-Company-Id' => (string) $foreign->id])->getJson("/api/customers/{$this->customer->id}/profile")->assertNotFound();
});

it('shows a supplier profile with purchase orders, purchase challans, GRNs and invoices', function () {
    Sanctum::actingAs(makeUserInCompany($this->company, 'admin'));
    $po = app(PurchaseService::class)->createOrder(['supplier_id' => $this->supplier->id, 'lines' => [['product_id' => $this->product->id, 'qty' => 50, 'unit_price' => 10]]]);
    $grn = $this->withHeaders($this->h)->postJson('/api/goods-receipts', [
        'supplier_id' => $this->supplier->id, 'warehouse_id' => $this->wh->id, 'purchase_order_id' => $po->id,
        'supplier_challan_no' => 'SC-77', 'supplier_challan_date' => '2026-12-10', 'reference' => 'Truck 12',
        'lines' => [['product_id' => $this->product->id, 'qty' => 50, 'unit_cost' => 10]],
    ])->assertCreated()->json();
    // A second GRN without a supplier challan.
    $this->withHeaders($this->h)->postJson('/api/goods-receipts', [
        'supplier_id' => $this->supplier->id, 'warehouse_id' => $this->wh->id,
        'lines' => [['product_id' => $this->product->id, 'qty' => 5, 'unit_cost' => 10]],
    ])->assertCreated();
    setCompanyContext($this->company);
    app(PurchaseService::class)->postInvoice(['supplier_id' => $this->supplier->id, 'type' => 'material', 'goods_receipt_note_id' => $grn['id'],
        'supplier_invoice_no' => 'BILL-9', 'lines' => [['product_id' => $this->product->id, 'line_total' => 500]]]);

    $res = $this->withHeaders($this->h)->getJson("/api/suppliers/{$this->supplier->id}/profile")->assertOk();
    $res->assertJsonCount(1, 'purchase_orders')
        ->assertJsonCount(1, 'purchase_challans')
        ->assertJsonPath('purchase_challans.0.challan_no', 'SC-77')
        ->assertJsonPath('purchase_challans.0.po_no', $po->po_no)
        ->assertJsonPath('purchase_challans.0.reference', 'Truck 12')
        ->assertJsonCount(2, 'goods_receipts')
        ->assertJsonCount(1, 'purchase_invoices')
        ->assertJsonPath('purchase_invoices.0.supplier_invoice_no', 'BILL-9')
        ->assertJsonPath('purchase_invoices.0.grn_no', $grn['grn_no']);
    expect((float) $res->json('summary.outstanding'))->toBe(500.0);
});
