<?php

namespace App\Shared\Parties;

use App\Modules\JobWork\Models\JobWorkOrder;
use App\Modules\JobWork\Models\ProcessingInvoice;
use App\Modules\MasterData\Models\Product;
use App\Modules\Purchase\Models\GoodsReceiptNote;
use App\Modules\Purchase\Models\PurchaseInvoice;
use App\Modules\Purchase\Models\PurchaseOrder;
use App\Modules\Purchase\Models\PurchaseReturn;
use App\Modules\Purchase\Models\Supplier;
use App\Modules\Purchase\Models\SupplierPayment;
use App\Modules\Purchase\Services\SupplierLedgerService;
use App\Modules\Sales\Models\Customer;
use App\Modules\Sales\Models\CustomerReceipt;
use App\Modules\Sales\Models\DeliveryChallan;
use App\Modules\Sales\Models\SalesInvoice;
use App\Modules\Sales\Models\SalesOrder;
use App\Modules\Sales\Models\SalesReturn;
use App\Modules\Sales\Services\CustomerLedgerService;
use App\Shared\Support\Num;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Support\Collection;

/**
 * One-page profile of a customer or supplier: contact details, balances and every
 * document raised for the party (newest first), each with its lines.
 */
class PartyProfileService
{
    private const LIMIT = 200;

    public function __construct(
        private CustomerLedgerService $customerLedger,
        private SupplierLedgerService $supplierLedger,
    ) {}

    public function customer(Customer $c, ?string $from = null, ?string $to = null): array
    {
        $by = fn (string $model) => $this->scoped($model::query()->where('customer_id', $c->id), $from, $to);

        $orders = $by(SalesOrder::class)->with('lines')->get();
        $invoices = $by(SalesInvoice::class)->with('lines')->get();
        $challans = $by(DeliveryChallan::class)->with('lines')->get();
        $returns = $by(SalesReturn::class)->with('lines')->get();
        $receipts = $by(CustomerReceipt::class)->get();
        $jobOrders = JobWorkOrder::where('customer_id', $c->id)->orderByDesc('id')->limit(self::LIMIT)->get();
        $processing = $by(ProcessingInvoice::class)->get();

        $names = $this->productNames(collect([$orders, $invoices, $challans, $returns])->flatten(1)
            ->flatMap(fn ($d) => $d->lines->pluck('product_id'))
            ->merge($jobOrders->pluck('product_id')));
        $invNo = $invoices->pluck('inv_no', 'id');

        return [
            'party' => $c->only(['id', 'code', 'name', 'contact_person', 'phone', 'email', 'address', 'country', 'bin', 'vat_reg_no', 'status']),
            'summary' => [
                'outstanding' => $this->customerLedger->outstanding($c->id),
                'invoiced' => $this->sum($invoices->where('status', 'posted'), 'total'),
                'returned' => $this->sum($returns->where('status', 'posted'), 'amount'),
                'received' => $this->sum($receipts, 'amount'),
                'processing_billed' => $this->sum($processing, 'amount'),
                'counts' => [
                    'sales_orders' => $orders->count(), 'sales_invoices' => $invoices->count(),
                    'delivery_challans' => $challans->count(), 'sales_returns' => $returns->count(),
                    'receipts' => $receipts->count(), 'job_work_orders' => $jobOrders->count(),
                    'processing_invoices' => $processing->count(),
                ],
            ],
            'sales_orders' => $orders->map(fn ($o) => [
                'id' => $o->id, 'number' => $o->so_no, 'date' => $o->date?->toDateString(), 'kind' => $o->kind,
                'status' => $o->status, 'reference' => $o->reference, 'total' => (string) $o->total,
                'lines' => $this->lines($o->lines, $names, ['qty', 'unit_price', 'line_total']),
            ])->values(),
            'sales_invoices' => $invoices->map(fn ($i) => [
                'id' => $i->id, 'number' => $i->inv_no, 'date' => $i->date?->toDateString(), 'kind' => $i->kind,
                'status' => $i->status, 'currency' => $i->currency, 'subtotal' => (string) $i->subtotal,
                'sd' => (string) $i->sd_total, 'vat' => (string) $i->vat_total, 'total' => (string) $i->total,
                'lines' => $this->lines($i->lines, $names, ['qty', 'unit_price', 'line_total', 'sd_amount', 'vat_amount']),
            ])->values(),
            'delivery_challans' => $challans->map(fn ($d) => [
                'id' => $d->id, 'number' => $d->challan_no, 'date' => $d->date?->toDateString(),
                'invoice_no' => $d->sales_invoice_id ? ($invNo[$d->sales_invoice_id] ?? null) : null,
                'status' => $d->status, 'reference' => $d->reference,
                'lines' => $this->lines($d->lines, $names, ['qty']),
            ])->values(),
            'sales_returns' => $returns->map(fn ($r) => [
                'id' => $r->id, 'number' => $r->return_no, 'date' => $r->date?->toDateString(),
                'invoice_no' => $r->sales_invoice_id ? ($invNo[$r->sales_invoice_id] ?? null) : null,
                'status' => $r->status, 'amount' => (string) $r->amount,
                'lines' => $this->lines($r->lines, $names, ['qty', 'unit_price', 'line_total']),
            ])->values(),
            'receipts' => $receipts->map(fn ($r) => [
                'id' => $r->id, 'number' => $r->receipt_no, 'date' => $r->date?->toDateString(),
                'currency' => $r->currency, 'amount' => (string) $r->amount, 'reference' => $r->reference,
            ])->values(),
            'job_work_orders' => $jobOrders->map(fn ($o) => [
                'id' => $o->id, 'number' => $o->order_no, 'product' => $names[$o->product_id] ?? null,
                'planned_qty' => (string) $o->planned_qty, 'status' => $o->status,
            ])->values(),
            'processing_invoices' => $processing->map(fn ($p) => [
                'id' => $p->id, 'number' => $p->invoice_no, 'date' => $p->date?->toDateString(),
                'qty' => (string) $p->qty, 'rate' => (string) $p->rate, 'amount' => (string) $p->amount, 'status' => $p->status,
            ])->values(),
        ];
    }

    public function supplier(Supplier $s, ?string $from = null, ?string $to = null): array
    {
        $by = fn (string $model) => $this->scoped($model::query()->where('supplier_id', $s->id), $from, $to);

        $orders = $by(PurchaseOrder::class)->with('lines')->get();
        $grns = $by(GoodsReceiptNote::class)->with('lines')->get();
        $invoices = $by(PurchaseInvoice::class)->with('lines')->get();
        $returns = $by(PurchaseReturn::class)->with('lines')->get();
        $payments = $by(SupplierPayment::class)->get();

        $names = $this->productNames(collect([$orders, $grns, $invoices, $returns])->flatten(1)
            ->flatMap(fn ($d) => $d->lines->pluck('product_id')));
        $poNo = $orders->pluck('po_no', 'id');
        $grnNo = $grns->pluck('grn_no', 'id');

        $grnRow = fn ($g) => [
            'id' => $g->id, 'number' => $g->grn_no, 'date' => $g->date?->toDateString(),
            'po_no' => $g->purchase_order_id ? ($poNo[$g->purchase_order_id] ?? null) : null,
            'challan_no' => $g->supplier_challan_no, 'challan_date' => $g->supplier_challan_date?->toDateString(),
            'status' => $g->status, 'reference' => $g->reference, 'value' => (string) $g->total_value,
            'lines' => $this->lines($g->lines, $names, ['qty', 'unit_cost', 'line_value']),
        ];

        return [
            'party' => $s->only(['id', 'code', 'name', 'type', 'contact_person', 'phone', 'email', 'address', 'bin', 'vat_reg_no', 'status']),
            'summary' => [
                'outstanding' => $this->supplierLedger->outstanding($s->id),
                'invoiced' => $this->sum($invoices->where('status', 'posted'), 'total'),
                'returned' => $this->sum($returns->where('status', 'posted'), 'amount'),
                'paid' => $this->sum($payments, 'amount'),
                'received_value' => $this->sum($grns, 'total_value'),
                'counts' => [
                    'purchase_orders' => $orders->count(), 'purchase_challans' => $grns->whereNotNull('supplier_challan_no')->count(),
                    'goods_receipts' => $grns->count(), 'purchase_invoices' => $invoices->count(),
                    'purchase_returns' => $returns->count(), 'payments' => $payments->count(),
                ],
            ],
            'purchase_orders' => $orders->map(fn ($o) => [
                'id' => $o->id, 'number' => $o->po_no, 'date' => $o->date?->toDateString(), 'status' => $o->status,
                'reference' => $o->reference, 'total' => (string) $o->total,
                'lines' => $this->lines($o->lines, $names, ['qty', 'unit_price', 'line_total']),
            ])->values(),
            // The supplier's own delivery challans, recorded on the GRN that received the goods.
            'purchase_challans' => $grns->whereNotNull('supplier_challan_no')->map($grnRow)->values(),
            'goods_receipts' => $grns->map($grnRow)->values(),
            'purchase_invoices' => $invoices->map(fn ($i) => [
                'id' => $i->id, 'number' => $i->pi_no, 'date' => $i->date?->toDateString(), 'type' => $i->type,
                'supplier_invoice_no' => $i->supplier_invoice_no,
                'grn_no' => $i->goods_receipt_note_id ? ($grnNo[$i->goods_receipt_note_id] ?? null) : null,
                'status' => $i->status, 'subtotal' => (string) $i->subtotal, 'vat' => (string) $i->vat_total, 'total' => (string) $i->total,
                'lines' => $this->lines($i->lines, $names, ['qty', 'unit_price', 'line_total', 'vat_amount']),
            ])->values(),
            'purchase_returns' => $returns->map(fn ($r) => [
                'id' => $r->id, 'number' => $r->return_no, 'date' => $r->date?->toDateString(),
                'status' => $r->status, 'amount' => (string) $r->amount,
                'lines' => $this->lines($r->lines, $names, ['qty', 'unit_price', 'line_total']),
            ])->values(),
            'payments' => $payments->map(fn ($p) => [
                'id' => $p->id, 'number' => $p->payment_no, 'date' => $p->date?->toDateString(),
                'amount' => (string) $p->amount, 'reference' => $p->reference,
            ])->values(),
        ];
    }

    private function scoped(Builder $q, ?string $from, ?string $to): Builder
    {
        return $q->when($from, fn ($w) => $w->whereDate('date', '>=', $from))
            ->when($to, fn ($w) => $w->whereDate('date', '<=', $to))
            ->orderByDesc('date')->orderByDesc('id')->limit(self::LIMIT);
    }

    private function productNames(Collection $ids): array
    {
        $ids = $ids->filter()->unique()->values();

        return $ids->isEmpty() ? [] : Product::whereIn('id', $ids)->get(['id', 'code', 'name'])
            ->mapWithKeys(fn ($p) => [$p->id => "{$p->code} — {$p->name}"])->all();
    }

    private function lines(Collection $lines, array $names, array $fields): array
    {
        return $lines->map(function ($l) use ($names, $fields) {
            $row = ['product' => $names[$l->product_id] ?? null];
            foreach ($fields as $f) {
                $row[$f] = $l->{$f} === null ? null : (string) $l->{$f};
            }
            if (isset($l->description) && $l->description) {
                $row['description'] = $l->description;
            }

            return $row;
        })->values()->all();
    }

    private function sum(Collection $rows, string $field): string
    {
        return $rows->reduce(fn ($c, $r) => Num::add($c, (string) ($r->{$field} ?? 0)), Num::zero());
    }
}
