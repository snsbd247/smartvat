<?php

namespace App\Modules\JobWork\Services;

use App\Modules\Accounting\Services\AccountResolver;
use App\Modules\Accounting\Services\PostingService;
use App\Modules\Inventory\Models\StockMovement;
use App\Modules\Inventory\Services\StockService;
use App\Modules\JobWork\Models\JobWorkDocument;
use App\Modules\JobWork\Models\JobWorkDocumentLine;
use App\Modules\JobWork\Models\JobWorkOrder;
use App\Modules\JobWork\Models\ManufacturingContract;
use App\Modules\JobWork\Models\ProcessingInvoice;
use App\Modules\MasterData\Models\Product;
use App\Modules\Sales\Models\Customer;
use App\Modules\Vat\Services\InvoiceTax;
use App\Shared\Numbering\NumberGenerator;
use App\Shared\Support\Num;
use App\Shared\Tenancy\CurrentCompany;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use InvalidArgumentException;

/**
 * Contract manufacturing / job work. CORE INVARIANT: customer-owned material is never
 * company inventory, asset, or sale. All custody movements use owner_type='customer',
 * which the stock engine excludes from company valuation and the GL — so there is NO
 * journal entry for receiving/consuming/delivering customer material. Only the
 * processing (conversion) invoice posts GL, as service revenue (plus output VAT).
 * Each movement is a numbered document that can be listed and printed.
 */
class JobWorkService
{
    public function __construct(
        private CurrentCompany $current,
        private StockService $stock,
        private PostingService $posting,
        private AccountResolver $accounts,
        private NumberGenerator $numbers,
        private InvoiceTax $tax,
    ) {}

    public function createContract(array $data): ManufacturingContract
    {
        return ManufacturingContract::create([
            'company_id' => $this->current->idOrFail(),
            'contract_no' => $this->numbers->next('mfg_contract', 'MC-'),
            'customer_id' => $data['customer_id'],
            'processing_rate' => $data['processing_rate'] ?? 0,
            'scrap_ownership' => $data['scrap_ownership'] ?? 'customer',
            'terms' => $data['terms'] ?? null,
            'date' => Carbon::parse($data['date'] ?? now())->toDateString(),
            'status' => 'active',
        ]);
    }

    public function createOrder(array $data): JobWorkOrder
    {
        return JobWorkOrder::create([
            'company_id' => $this->current->idOrFail(),
            'order_no' => $this->numbers->next('job_work_order', 'JW-'),
            'manufacturing_contract_id' => $data['manufacturing_contract_id'] ?? null,
            'customer_id' => $data['customer_id'],
            'product_id' => $data['product_id'] ?? null,
            'warehouse_id' => $data['warehouse_id'],
            'planned_qty' => $data['planned_qty'] ?? 0,
            'status' => 'open',
            'created_by' => auth()->id(),
        ]);
    }

    /** Receive customer-owned material into custody (owner=customer, no GL). */
    public function receiveCustomerMaterial(JobWorkOrder $order, array $lines, array $meta = []): JobWorkDocument
    {
        return $this->record($order, 'receipt', $meta, $this->dir($lines, 'in'));
    }

    /** Consume / issue customer-owned material (owner=customer, no GL). */
    public function consumeCustomerMaterial(JobWorkOrder $order, array $lines, array $meta = []): JobWorkDocument
    {
        return $this->record($order, 'consumption', $meta, $this->dir($lines, 'out'));
    }

    /**
     * Production output: finished goods made from customer material come into
     * custody (still customer-owned); the inputs used may be consumed on the same
     * document.
     */
    public function recordOutput(JobWorkOrder $order, array $output, array $consumed = [], array $meta = []): JobWorkDocument
    {
        if ($output === []) {
            throw new InvalidArgumentException('Give at least one output line.');
        }

        return $this->record($order, 'output', $meta, array_merge($this->dir($consumed, 'out'), $this->dir($output, 'in')));
    }

    /** Return unused customer material or deliver customer-owned goods out (no GL). */
    public function deliverCustomerGoods(JobWorkOrder $order, array $lines, array $meta = []): JobWorkDocument
    {
        return $this->record($order, 'delivery', $meta, $this->dir($lines, 'out'));
    }

    /** Close an order: no more custody movements against it. */
    public function complete(JobWorkOrder $order): JobWorkOrder
    {
        if ($order->status === 'completed') {
            throw new InvalidArgumentException("Job work order {$order->order_no} is already completed.");
        }
        $order->update(['status' => 'completed', 'completed_at' => now()]);

        return $order;
    }

    private function dir(array $lines, string $direction): array
    {
        return array_map(fn ($l) => $l + ['direction' => $direction], $lines);
    }

    private const PREFIX = ['receipt' => 'JWR-', 'consumption' => 'JWC-', 'output' => 'JWO-', 'delivery' => 'JWD-'];

    private function record(JobWorkOrder $order, string $type, array $meta, array $lines): JobWorkDocument
    {
        if ($order->status === 'completed') {
            throw new InvalidArgumentException("Job work order {$order->order_no} is completed; no more movements can be recorded.");
        }

        return DB::transaction(function () use ($order, $type, $meta, $lines) {
            $doc = JobWorkDocument::create([
                'company_id' => $this->current->idOrFail(),
                'job_work_order_id' => $order->id,
                'customer_id' => $order->customer_id,
                'type' => $type,
                'doc_no' => $this->numbers->next('job_work_'.$type, self::PREFIX[$type]),
                'date' => Carbon::parse($meta['date'] ?? now())->toDateString(),
                'customer_challan_no' => $meta['customer_challan_no'] ?? null,
                'vehicle_no' => $meta['vehicle_no'] ?? null,
                'note' => $meta['note'] ?? null,
                'created_by' => auth()->id(),
            ]);

            $stockLines = [];
            foreach ($lines as $l) {
                $qty = (string) $l['qty'];
                $doc->lines()->create([
                    'company_id' => $doc->company_id,
                    'product_id' => $l['product_id'],
                    'batch_id' => $l['batch_id'] ?? 0,
                    'direction' => $l['direction'],
                    'qty' => $qty,
                ]);
                $stockLines[] = [
                    'product_id' => $l['product_id'],
                    'warehouse_id' => $order->warehouse_id,
                    'qty' => $l['direction'] === 'in' ? $qty : Num::sub(0, $qty),
                    'unit_cost' => 0, // customer-owned: no company value
                    'owner_type' => 'customer',
                    'owner_id' => $order->customer_id,
                    'batch_id' => $l['batch_id'] ?? 0,
                    'source_type' => 'job_work_document',
                    'source_id' => $doc->id,
                    'reference' => $doc->doc_no,
                ];
            }
            $this->stock->apply($stockLines);

            return $doc->load('lines');
        });
    }

    /**
     * Processing invoice — charges the conversion service (company revenue), not
     * goods. The rate defaults to the contract's processing rate; VAT on the
     * service goes to output VAT and to the Mushak 9.1 classifier.
     */
    public function processingInvoice(array $data): ProcessingInvoice
    {
        return DB::transaction(function () use ($data) {
            $order = isset($data['job_work_order_id']) ? JobWorkOrder::find($data['job_work_order_id']) : null;
            if ($order !== null && (int) $order->customer_id !== (int) $data['customer_id']) {
                throw new InvalidArgumentException('The job work order belongs to another customer.');
            }
            $rate = $data['rate'] ?? null;
            if ($rate === null) {
                $contract = $order?->manufacturing_contract_id ? ManufacturingContract::find($order->manufacturing_contract_id) : null;
                if ($contract === null) {
                    throw new InvalidArgumentException('Give the processing rate (no contract rate to fall back on).');
                }
                $rate = (string) $contract->processing_rate;
            }
            $qty = (string) $data['qty'];
            $amount = Num::mul($qty, (string) $rate);
            [$vatRate, $rateCode] = $this->tax->vatRate($data);
            $vat = $this->tax->compute($amount, '0', $vatRate)['vat'];
            $total = Num::add($amount, $vat);

            $invoice = ProcessingInvoice::create([
                'company_id' => $this->current->idOrFail(),
                'invoice_no' => $this->numbers->next('processing_invoice', 'PINV-'),
                'customer_id' => $data['customer_id'],
                'job_work_order_id' => $data['job_work_order_id'] ?? null,
                'description' => $data['description'] ?? null,
                'qty' => $qty,
                'rate' => $rate,
                'amount' => $amount,
                'vat_rate' => $vatRate,
                'vat_amount' => $vat,
                'total' => $total,
                'date' => Carbon::parse($data['date'] ?? now())->toDateString(),
                'status' => 'posted',
                'created_by' => auth()->id(),
            ]);

            $lines = [
                [
                    'account_id' => $this->accounts->id('accounts_receivable'),
                    'debit' => $total,
                    'party_type' => 'customer',
                    'party_id' => $invoice->customer_id,
                ],
                ['account_id' => $this->accounts->id('processing_income'), 'credit' => $amount],
            ];
            if (! Num::isZero($vat)) {
                $lines[] = ['account_id' => $this->accounts->id('output_vat'), 'credit' => $vat];
            }
            $this->posting->post([
                'date' => $invoice->date,
                'narration' => "Processing invoice {$invoice->invoice_no}",
                'source_type' => 'processing_invoice',
                'source_id' => $invoice->id,
                'purpose' => 'primary',
                'lines' => $lines,
            ]);

            $this->tax->classify('service_sale', $this->tax->treatment($data['tax_treatment'] ?? null, false, $vatRate), $rateCode,
                $invoice->date->toDateString(), $amount, $vat, 'processing_invoice', $invoice->id, (string) $invoice->id);

            return $invoice;
        });
    }

    /** Custody balance per customer and product (optionally one customer / order). */
    public function custodyBalances(?int $customerId = null, ?int $orderId = null): array
    {
        $q = JobWorkDocumentLine::query()
            ->join('job_work_documents', 'job_work_documents.id', '=', 'job_work_document_lines.job_work_document_id')
            ->when($customerId, fn ($w) => $w->where('job_work_documents.customer_id', $customerId))
            ->when($orderId, fn ($w) => $w->where('job_work_documents.job_work_order_id', $orderId))
            ->get(['job_work_document_lines.*', 'job_work_documents.customer_id', 'job_work_documents.type']);

        $rows = [];
        foreach ($q as $l) {
            $k = $l->customer_id.'-'.$l->product_id;
            $rows[$k] ??= ['customer_id' => $l->customer_id, 'product_id' => $l->product_id,
                'received' => '0', 'consumed' => '0', 'produced' => '0', 'delivered' => '0'];
            $col = match (true) {
                $l->type === 'receipt' => 'received',
                $l->type === 'output' && $l->direction === 'in' => 'produced',
                $l->type === 'delivery' => 'delivered',
                default => 'consumed',
            };
            $rows[$k][$col] = Num::add($rows[$k][$col], (string) $l->qty);
        }

        $customers = Customer::whereIn('id', array_column($rows, 'customer_id'))->pluck('name', 'id');
        $products = Product::whereIn('id', array_column($rows, 'product_id'))->get(['id', 'code', 'name'])->keyBy('id');

        return array_values(array_map(function ($r) use ($customers, $products) {
            $in = Num::add($r['received'], $r['produced']);
            $out = Num::add($r['consumed'], $r['delivered']);

            return $r + [
                'customer' => $customers[$r['customer_id']] ?? null,
                'product' => isset($products[$r['product_id']]) ? $products[$r['product_id']]->code.' — '.$products[$r['product_id']]->name : null,
                'balance' => Num::sub($in, $out),
            ];
        }, $rows));
    }

    /**
     * Customer material reconciliation for a product: received − consumed/delivered = balance.
     */
    public function materialReconciliation(int $customerId, int $productId): array
    {
        $movements = StockMovement::where('owner_type', 'customer')
            ->where('owner_id', $customerId)
            ->where('product_id', $productId)
            ->get();

        $received = Num::zero();
        $issued = Num::zero();
        foreach ($movements as $m) {
            if (Num::cmp($m->qty, 0) > 0) {
                $received = Num::add($received, (string) $m->qty);
            } else {
                $issued = Num::add($issued, Num::sub(0, (string) $m->qty));
            }
        }

        return [
            'received' => $received,
            'consumed_or_delivered' => $issued,
            'balance' => Num::sub($received, $issued),
        ];
    }
}
