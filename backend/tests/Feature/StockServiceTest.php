<?php

use App\Modules\Inventory\Exceptions\InsufficientStockException;
use App\Modules\Inventory\Models\StockBalance;
use App\Modules\Inventory\Services\StockService;

beforeEach(function () {
    $this->company = makeCompany('ACME');
    setCompanyContext($this->company);
    $this->product = makeProduct($this->company, 'RM1');
    $this->wh = makeWarehouse($this->company, 'WH1');
});

function stock(): StockService
{
    return app(StockService::class);
}

it('records an inbound movement and sets balance value', function () {
    stock()->apply([[
        'product_id' => $this->product->id,
        'warehouse_id' => $this->wh->id,
        'qty' => 100,
        'unit_cost' => 10,
    ]]);

    $bal = StockBalance::first();
    expect((float) $bal->qty)->toBe(100.0);
    expect((float) $bal->value)->toBe(1000.0);
    expect((float) stock()->averageCost($this->product->id, $this->wh->id))->toBe(10.0);
});

it('computes weighted-average cost across inbounds at different prices', function () {
    stock()->apply([[
        'product_id' => $this->product->id, 'warehouse_id' => $this->wh->id,
        'qty' => 100, 'unit_cost' => 10,
    ]]);
    stock()->apply([[
        'product_id' => $this->product->id, 'warehouse_id' => $this->wh->id,
        'qty' => 100, 'unit_cost' => 20,
    ]]);

    // (100*10 + 100*20) / 200 = 15
    expect((float) stock()->averageCost($this->product->id, $this->wh->id))->toBe(15.0);
});

it('values an outbound at the current weighted-average cost', function () {
    stock()->apply([[
        'product_id' => $this->product->id, 'warehouse_id' => $this->wh->id,
        'qty' => 100, 'unit_cost' => 10,
    ]]);
    stock()->apply([[
        'product_id' => $this->product->id, 'warehouse_id' => $this->wh->id,
        'qty' => 100, 'unit_cost' => 20,
    ]]);

    // issue 50 @ avg 15 = 750 out; remaining 150 qty, value 2250
    $move = stock()->apply([[
        'product_id' => $this->product->id, 'warehouse_id' => $this->wh->id,
        'qty' => -50,
    ]])[0];

    expect((float) $move->unit_cost)->toBe(15.0);
    expect((float) $move->value)->toBe(-750.0);

    $bal = StockBalance::first();
    expect((float) $bal->qty)->toBe(150.0);
    expect((float) $bal->value)->toBe(2250.0);
});

it('prevents overselling (negative stock) by default', function () {
    stock()->apply([[
        'product_id' => $this->product->id, 'warehouse_id' => $this->wh->id,
        'qty' => 10, 'unit_cost' => 5,
    ]]);

    expect(fn () => stock()->apply([[
        'product_id' => $this->product->id, 'warehouse_id' => $this->wh->id,
        'qty' => -20,
    ]]))->toThrow(InsufficientStockException::class);

    // Balance unchanged (transaction rolled back).
    expect((float) StockBalance::first()->qty)->toBe(10.0);
});

it('keeps customer-owned stock separate from company-owned', function () {
    stock()->apply([[
        'product_id' => $this->product->id, 'warehouse_id' => $this->wh->id,
        'qty' => 100, 'unit_cost' => 10, // company
    ]]);
    stock()->apply([[
        'product_id' => $this->product->id, 'warehouse_id' => $this->wh->id,
        'qty' => 500, 'unit_cost' => 0, 'owner_type' => 'customer', 'owner_id' => 7,
    ]]);

    expect(StockBalance::count())->toBe(2);

    $company = StockBalance::where('owner_type', 'company')->first();
    $customer = StockBalance::where('owner_type', 'customer')->first();

    expect((float) $company->qty)->toBe(100.0);
    expect((float) $customer->qty)->toBe(500.0);
    expect((int) $customer->owner_id)->toBe(7);
});

it('rounds money half-up instead of truncating', function () {
    expect(\App\Shared\Support\Num::mul('33.33335', '1'))->toBe('33.3334');
    expect(\App\Shared\Support\Num::div('100', '3'))->toBe('33.3333');
    expect(\App\Shared\Support\Num::div('200', '3'))->toBe('66.6667');
    expect(\App\Shared\Support\Num::mul('-1.00005', '1'))->toBe('-1.0001');
});

it('leaves no value behind when the whole quantity is issued', function () {
    $product = makeProduct($this->company, 'RES');
    $stock = app(\App\Modules\Inventory\Services\StockService::class);
    $stock->apply([['product_id' => $product->id, 'warehouse_id' => $this->wh->id, 'qty' => 3, 'unit_cost' => '33.3333']]);
    $stock->apply([['product_id' => $product->id, 'warehouse_id' => $this->wh->id, 'qty' => 1, 'unit_cost' => '0.0002']]);
    $stock->apply([['product_id' => $product->id, 'warehouse_id' => $this->wh->id, 'qty' => -4]]);

    $balance = \App\Modules\Inventory\Models\StockBalance::where('product_id', $product->id)->first();
    expect((float) $balance->qty)->toBe(0.0);
    expect((float) $balance->value)->toBe(0.0);
});

it('refuses LIFO, a costing change after stock history, and deleting a product with history', function () {
    \Laravel\Sanctum\Sanctum::actingAs(makeUserInCompany($this->company, 'admin'));
    $h = ['X-Company-Id' => (string) $this->company->id];

    $this->withHeaders($h)->postJson('/api/products', ['code' => 'L1', 'name' => 'Lifo', 'type' => 'raw', 'base_uom' => 'kg', 'costing_method' => 'lifo'])
        ->assertStatus(422);

    app(\App\Modules\Inventory\Services\StockService::class)->apply([
        ['product_id' => $this->product->id, 'warehouse_id' => $this->wh->id, 'qty' => 5, 'unit_cost' => 2],
    ]);
    $this->withHeaders($h)->putJson("/api/products/{$this->product->id}", ['costing_method' => 'fifo'])->assertStatus(422);
    $this->withHeaders($h)->deleteJson("/api/products/{$this->product->id}")->assertStatus(422);
    expect(\App\Modules\MasterData\Models\Product::find($this->product->id))->not->toBeNull();

    $fresh = makeProduct($this->company, 'NEW');
    $this->withHeaders($h)->putJson("/api/products/{$fresh->id}", ['costing_method' => 'fifo'])->assertOk();
    $this->withHeaders($h)->deleteJson("/api/products/{$fresh->id}")->assertOk();
});
