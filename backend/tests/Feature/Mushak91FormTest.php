<?php

use App\Modules\Inventory\Services\InventoryService;
use App\Modules\Sales\Models\Customer;
use App\Modules\Sales\Services\SalesService;
use Laravel\Sanctum\Sanctum;

beforeEach(function () {
    $this->company = makeCompany('ACME');
    $this->company->update(['bin' => '000000000-0101', 'address' => 'Dhaka']);
    setCompanyContext($this->company);
    mapInventoryAccounts($this->company);
    $this->h = ['X-Company-Id' => (string) $this->company->id];
    $this->admin = makeUserInCompany($this->company, 'admin');
    $this->practitioner = makeUserInCompany($this->company, 'vat-practitioner');
    $this->product = makeProduct($this->company, 'FG1');
    $wh = makeWarehouse($this->company, 'WH1');
    $this->customer = Customer::create(['company_id' => $this->company->id, 'code' => 'C1', 'name' => 'Buyer', 'status' => 'active']);
    app(InventoryService::class)->receipt(['warehouse_id' => $wh->id, 'lines' => [['product_id' => $this->product->id, 'qty' => 50, 'unit_cost' => 10]]]);
});

function sell91($t): void
{
    setCompanyContext($t->company);
    app(SalesService::class)->postInvoice([
        'customer_id' => $t->customer->id,
        'date' => '2026-11-10',
        'lines' => [['product_id' => $t->product->id, 'qty' => 10, 'unit_price' => 100, 'line_total' => 1000, 'sd_rate' => 10, 'vat_rate' => 15]],
    ]);
}

it('lets only a different practitioner verify notes and mappings', function () {
    Sanctum::actingAs($this->admin);
    // A note can never be created as verified.
    $this->withHeaders($this->h)->postJson('/api/vat/notes', ['code' => 'N1', 'title' => 'Test note', 'verification_status' => 'verified'])
        ->assertStatus(422);
    $note = $this->withHeaders($this->h)->postJson('/api/vat/notes', ['code' => 'N1', 'title' => 'Test note', 'form_part' => 'Part A', 'sort_order' => 1])
        ->assertCreated()->assertJsonPath('verification_status', 'requires_review')->json();
    $map = $this->withHeaders($this->h)->postJson('/api/vat/mappings', [
        'transaction_type_code' => 'local_sale', 'tax_treatment_code' => 'standard', 'vat_return_note_id' => $note['id'],
    ])->assertCreated()->json();

    // A plain viewer cannot verify; the maker cannot verify their own entry.
    Sanctum::actingAs(makeUserInCompany($this->company, 'viewer'));
    $this->withHeaders($this->h)->patchJson("/api/vat/notes/{$note['id']}/verify")->assertForbidden();

    Sanctum::actingAs($this->practitioner);
    $this->withHeaders($this->h)->patchJson("/api/vat/notes/{$note['id']}/verify")->assertStatus(422); // no legal ref
    $this->withHeaders($this->h)->patchJson("/api/vat/mappings/{$map['id']}/approve")->assertStatus(422); // note not verified

    Sanctum::actingAs($this->admin);
    $this->withHeaders($this->h)->patchJson("/api/vat/notes/{$note['id']}", ['legal_ref' => 'Form ref'])->assertOk();
    $this->withHeaders($this->h)->patchJson("/api/vat/notes/{$note['id']}/verify")->assertStatus(422); // maker = checker

    Sanctum::actingAs($this->practitioner);
    $this->withHeaders($this->h)->patchJson("/api/vat/notes/{$note['id']}/verify")->assertOk()
        ->assertJsonPath('verification_status', 'verified')->assertJsonPath('verified_by', $this->practitioner->id);
    $this->withHeaders($this->h)->patchJson("/api/vat/mappings/{$map['id']}/approve", ['verification_ref' => 'checked'])->assertOk()
        ->assertJsonPath('approval_status', 'approved');

    // Editing the note's text sends it back for review.
    Sanctum::actingAs($this->admin);
    $this->withHeaders($this->h)->patchJson("/api/vat/notes/{$note['id']}", ['title' => 'Changed'])->assertOk()
        ->assertJsonPath('verification_status', 'requires_review');
    $this->withHeaders($this->h)->getJson('/api/vat/verification-queue')->assertOk()->assertJsonCount(1, 'notes');
});

it('builds the full Mushak 9.1 form from the configured notes', function () {
    Sanctum::actingAs($this->admin);
    $n1 = $this->withHeaders($this->h)->postJson('/api/vat/notes', ['code' => 'N2', 'title' => 'Second', 'form_part' => 'Part A', 'sort_order' => 2, 'legal_ref' => 'r'])->json();
    $n0 = $this->withHeaders($this->h)->postJson('/api/vat/notes', ['code' => 'N1', 'title' => 'First', 'form_part' => 'Part A', 'sort_order' => 1, 'legal_ref' => 'r'])->json();
    $this->withHeaders($this->h)->postJson('/api/vat/notes', ['code' => 'N9', 'title' => 'Other part', 'form_part' => 'Part B', 'sort_order' => 9, 'legal_ref' => 'r']);
    $map = $this->withHeaders($this->h)->postJson('/api/vat/mappings', [
        'transaction_type_code' => 'local_sale', 'tax_treatment_code' => 'standard', 'vat_return_note_id' => $n1['id'],
    ])->json();

    // Before verification the sale is "review required" and the return stays draft.
    sell91($this);
    Sanctum::actingAs($this->admin);
    $draft = $this->withHeaders($this->h)->getJson('/api/vat/return-form?from=2026-11-01&to=2026-11-30')->assertOk();
    $draft->assertJsonPath('status', 'draft')
        ->assertJsonPath('taxpayer.bin', '000000000-0101')
        ->assertJsonPath('review_required.count', 1)
        ->assertJsonPath('parts.0.part', 'Part A')
        ->assertJsonPath('parts.0.notes.0.code', 'N1')
        ->assertJsonPath('parts.1.part', 'Part B');
    expect((float) $draft->json('review_required.vat'))->toBe(165.0);
    expect((float) $draft->json('ledger.vat_payable'))->toBe(165.0);

    Sanctum::actingAs($this->practitioner);
    foreach ([$n0, $n1] as $n) {
        $this->withHeaders($this->h)->patchJson("/api/vat/notes/{$n['id']}/verify")->assertOk();
    }
    $this->withHeaders($this->h)->patchJson("/api/vat/mappings/{$map['id']}/approve")->assertOk();

    sell91($this);
    Sanctum::actingAs($this->admin);
    $form = $this->withHeaders($this->h)->getJson('/api/vat/return-form?from=2026-11-01&to=2026-11-30')->assertOk();
    $row = collect($form->json('parts.0.notes'))->firstWhere('code', 'N2');
    expect((float) $row['value'])->toBe(1000.0)
        ->and((float) $row['sd'])->toBe(100.0)
        ->and((float) $row['vat'])->toBe(165.0)
        ->and($row['verified'])->toBeTrue();
    expect((float) $form->json('parts.0.totals.vat'))->toBe(165.0);
    // The first sale is still unmapped, so the return is still draft.
    $form->assertJsonPath('status', 'draft')->assertJsonPath('review_required.count', 1);
});
