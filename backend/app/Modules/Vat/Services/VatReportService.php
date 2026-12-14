<?php

namespace App\Modules\Vat\Services;

use App\Modules\Organization\Models\Company;
use App\Modules\Vat\Models\VatClassification;
use App\Modules\Vat\Models\VatNoteMapping;
use App\Shared\Tenancy\CurrentCompany;
use App\Modules\Vat\Models\VatReturnNote;
use App\Modules\Purchase\Models\PurchaseInvoiceLine;
use App\Modules\Purchase\Models\PurchaseReturn;
use App\Modules\Sales\Models\SalesInvoiceLine;
use App\Modules\Sales\Models\SalesReturn;
use App\Shared\Support\Num;

class VatReportService
{
    /**
     * Mushak 9.1 note-wise summary: classified amounts aggregated by Note Number.
     */
    public function noteSummary(?string $from = null, ?string $to = null): array
    {
        $rows = VatClassification::query()
            ->where('status', 'classified')
            ->when($from, fn ($q) => $q->whereDate('date', '>=', $from))
            ->when($to, fn ($q) => $q->whereDate('date', '<=', $to))
            ->get()
            ->groupBy('vat_return_note_id');

        $notes = VatReturnNote::whereIn('id', $rows->keys()->filter())->get()->keyBy('id');

        $summary = [];
        foreach ($rows as $noteId => $group) {
            $taxable = Num::zero();
            $sd = Num::zero();
            $vat = Num::zero();
            foreach ($group as $c) {
                $taxable = Num::add($taxable, (string) $c->taxable_amount);
                $sd = Num::add($sd, (string) $c->sd_amount);
                $vat = Num::add($vat, (string) $c->vat_amount);
            }
            $summary[] = [
                'note_id' => $noteId,
                'note_code' => $notes[$noteId]->code ?? null,
                'note_title' => $notes[$noteId]->title ?? null,
                'taxable_amount' => $taxable,
                'sd_amount' => $sd,
                'vat_amount' => $vat,
                'count' => $group->count(),
            ];
        }

        return $summary;
    }

    /**
     * Mushak 9.1 summary for a period: output tax by treatment, credit notes, input
     * tax, debit notes and the resulting net VAT / SD payable. Built from the posted
     * documents (not from manual classifications), so it always ties to the GL.
     */
    public function returnSummary(string $from, string $to): array
    {
        $sales = SalesInvoiceLine::query()
            ->join('sales_invoices', 'sales_invoices.id', '=', 'sales_invoice_lines.sales_invoice_id')
            ->where('sales_invoices.status', 'posted')
            ->whereDate('sales_invoices.date', '>=', $from)->whereDate('sales_invoices.date', '<=', $to)
            ->get(['sales_invoice_lines.*', 'sales_invoices.exchange_rate as inv_rate', 'sales_invoices.kind as inv_kind']);

        $byTreatment = [];
        $outSd = Num::zero();
        $outVat = Num::zero();
        foreach ($sales as $l) {
            $key = $l->tax_treatment ?: ($l->inv_kind === 'export' ? 'zero_rated' : 'standard');
            $row = $byTreatment[$key] ?? ['treatment' => $key, 'value' => Num::zero(), 'sd' => Num::zero(), 'vat' => Num::zero(), 'lines' => 0];
            $row['value'] = Num::add($row['value'], Num::mul((string) $l->line_total, (string) $l->inv_rate));
            $row['sd'] = Num::add($row['sd'], (string) $l->sd_amount);
            $row['vat'] = Num::add($row['vat'], (string) $l->vat_amount);
            $row['lines']++;
            $byTreatment[$key] = $row;
            $outSd = Num::add($outSd, (string) $l->sd_amount);
            $outVat = Num::add($outVat, (string) $l->vat_amount);
        }

        $creditNotes = SalesReturn::where('status', 'posted')->whereDate('date', '>=', $from)->whereDate('date', '<=', $to)->get();
        $cnValue = Num::zero();
        $cnSd = Num::zero();
        $cnVat = Num::zero();
        foreach ($creditNotes as $r) {
            $cnValue = Num::add($cnValue, (string) $r->amount);
            $cnSd = Num::add($cnSd, (string) $r->sd_amount);
            $cnVat = Num::add($cnVat, (string) $r->vat_amount);
        }

        $purchases = PurchaseInvoiceLine::query()
            ->join('purchase_invoices', 'purchase_invoices.id', '=', 'purchase_invoice_lines.purchase_invoice_id')
            ->where('purchase_invoices.status', 'posted')
            ->whereDate('purchase_invoices.date', '>=', $from)->whereDate('purchase_invoices.date', '<=', $to)
            ->get(['purchase_invoice_lines.*']);
        $inValue = Num::zero();
        $inVat = Num::zero();
        $nonRebatable = Num::zero();
        foreach ($purchases as $l) {
            $inValue = Num::add($inValue, (string) $l->line_total);
            if ($l->vat_rebatable) {
                $inVat = Num::add($inVat, (string) $l->vat_amount);
            } else {
                $nonRebatable = Num::add($nonRebatable, (string) $l->vat_amount);
            }
        }

        $debitNotes = PurchaseReturn::where('status', 'posted')->whereDate('date', '>=', $from)->whereDate('date', '<=', $to)->get();
        $dnValue = Num::zero();
        $dnVat = Num::zero();
        foreach ($debitNotes as $r) {
            $dnValue = Num::add($dnValue, (string) $r->amount);
            $dnVat = Num::add($dnVat, (string) $r->vat_amount);
        }

        $netOutput = Num::sub($outVat, $cnVat);
        $netInput = Num::sub($inVat, $dnVat);

        return [
            'period' => ['from' => $from, 'to' => $to],
            'sales' => array_values($byTreatment),
            'output' => ['sd' => $outSd, 'vat' => $outVat],
            'credit_notes' => ['count' => $creditNotes->count(), 'value' => $cnValue, 'sd' => $cnSd, 'vat' => $cnVat],
            'purchases' => ['value' => $inValue, 'input_vat' => $inVat, 'non_rebatable_vat' => $nonRebatable],
            'debit_notes' => ['count' => $debitNotes->count(), 'value' => $dnValue, 'vat' => $dnVat],
            'net' => [
                'output_vat' => $netOutput,
                'input_vat' => $netInput,
                'vat_payable' => Num::sub($netOutput, $netInput),
                'sd_payable' => Num::sub($outSd, $cnSd),
            ],
        ];
    }

    /**
     * The full Mushak 9.1 return for a period. Parts, note numbers, titles and order
     * all come from the company's note master (entered and verified by a VAT
     * practitioner); nothing statutory is hard-coded here. Each note shows the
     * value, SD and VAT classified to it; lines without a verified mapping are
     * listed separately and keep the return in draft.
     */
    public function returnForm(string $from, string $to): array
    {
        $company = Company::find(app(CurrentCompany::class)->idOrFail());

        $classified = VatClassification::query()
            ->whereDate('date', '>=', $from)->whereDate('date', '<=', $to)
            ->get();

        $byNote = [];
        $pending = ['count' => 0, 'value' => Num::zero(), 'sd' => Num::zero(), 'vat' => Num::zero()];
        foreach ($classified as $c) {
            $value = Num::sub((string) $c->taxable_amount, (string) $c->sd_amount);
            if ($c->status !== 'classified' || $c->vat_return_note_id === null) {
                $pending['count']++;
                $pending['value'] = Num::add($pending['value'], $value);
                $pending['sd'] = Num::add($pending['sd'], (string) $c->sd_amount);
                $pending['vat'] = Num::add($pending['vat'], (string) $c->vat_amount);

                continue;
            }
            $row = $byNote[$c->vat_return_note_id] ?? ['value' => Num::zero(), 'sd' => Num::zero(), 'vat' => Num::zero(), 'count' => 0];
            $row['value'] = Num::add($row['value'], $value);
            $row['sd'] = Num::add($row['sd'], (string) $c->sd_amount);
            $row['vat'] = Num::add($row['vat'], (string) $c->vat_amount);
            $row['count']++;
            $byNote[$c->vat_return_note_id] = $row;
        }

        $notes = VatReturnNote::query()
            ->where(fn ($q) => $q->whereNull('effective_from')->orWhereDate('effective_from', '<=', $to))
            ->get()
            ->sort(fn ($a, $b) => [$a->sort_order, $a->code] <=> [$b->sort_order, $b->code] ?: strnatcmp($a->code, $b->code))
            ->values();

        $parts = [];
        $unverifiedUsed = 0;
        foreach ($notes as $n) {
            $amt = $byNote[$n->id] ?? null;
            if ($amt !== null && $n->verification_status !== 'verified') {
                $unverifiedUsed++;
            }
            $key = $n->form_part ?: 'Other notes (part not set)';
            $parts[$key] ??= ['part' => $key, 'order' => $n->sort_order, 'notes' => [],
                'totals' => ['value' => Num::zero(), 'sd' => Num::zero(), 'vat' => Num::zero()]];
            $parts[$key]['notes'][] = [
                'id' => $n->id,
                'code' => $n->code,
                'title' => $n->title,
                'subform' => $n->subform,
                'legal_ref' => $n->legal_ref,
                'verified' => $n->verification_status === 'verified',
                'value' => $amt['value'] ?? '0',
                'sd' => $amt['sd'] ?? '0',
                'vat' => $amt['vat'] ?? '0',
                'count' => $amt['count'] ?? 0,
            ];
            foreach (['value', 'sd', 'vat'] as $f) {
                $parts[$key]['totals'][$f] = Num::add($parts[$key]['totals'][$f], $amt[$f] ?? '0');
            }
        }
        $parts = array_values($parts);
        usort($parts, fn ($a, $b) => $a['order'] <=> $b['order']);

        $summary = $this->returnSummary($from, $to);
        $issues = [];
        if ($notes->isEmpty()) {
            $issues[] = 'No Mushak 9.1 note numbers are configured yet.';
        }
        if ($pending['count'] > 0) {
            $issues[] = "{$pending['count']} line(s) have no verified note mapping (review required).";
        }
        if ($unverifiedUsed > 0) {
            $issues[] = "{$unverifiedUsed} note(s) with amounts are not verified by a practitioner.";
        }

        return [
            'taxpayer' => [
                'name' => $company?->legal_name ?: $company?->name,
                'bin' => $company?->bin,
                'address' => $company?->address,
                'phone' => $company?->phone,
                'email' => $company?->email,
            ],
            'period' => ['from' => $from, 'to' => $to],
            'status' => $issues === [] ? 'ready' : 'draft',
            'issues' => $issues,
            'parts' => $parts,
            'review_required' => $pending,
            'ledger' => $summary['net'] + ['sd_output' => $summary['output']['sd'], 'non_rebatable_vat' => $summary['purchases']['non_rebatable_vat']],
        ];
    }

    /** Work waiting for a VAT practitioner. */
    public function verificationQueue(): array
    {
        return [
            'notes' => VatReturnNote::where('verification_status', '!=', 'verified')->orderBy('sort_order')->orderBy('code')
                ->get(['id', 'code', 'title', 'form_part', 'legal_ref', 'created_by'])->all(),
            'mappings' => VatNoteMapping::where('approval_status', '!=', 'approved')->orderBy('id')
                ->get(['id', 'transaction_type_code', 'tax_treatment_code', 'vat_rate_code', 'category_code', 'vat_return_note_id', 'created_by'])->all(),
            'review_required_lines' => VatClassification::where('status', 'review_required')->count(),
        ];
    }

    /** Transactions that could not be mapped to a verified Note Number. */
    public function unmapped(): array
    {
        return VatClassification::where('status', 'review_required')
            ->orderByDesc('id')
            ->get(['id', 'source_type', 'source_id', 'line_ref', 'transaction_type_code',
                'tax_treatment_code', 'vat_rate_code', 'taxable_amount', 'vat_amount', 'date'])
            ->all();
    }

    /**
     * Purchase (input) or sales (output) register from classifications.
     */
    public function register(string $direction): array
    {
        $types = $direction === 'output'
            ? ['local_sale', 'export_sale']
            : ['local_purchase', 'import_purchase', 'service_purchase'];

        return VatClassification::whereIn('transaction_type_code', $types)
            ->orderBy('date')
            ->get()
            ->all();
    }
}
