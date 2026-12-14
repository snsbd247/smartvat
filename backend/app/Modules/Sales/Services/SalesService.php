<?php

namespace App\Modules\Sales\Services;

use App\Modules\Accounting\Services\AccountResolver;
use App\Modules\Accounting\Services\PostingService;
use App\Modules\Inventory\Services\StockService;
use App\Modules\Sales\Models\CustomerReceipt;
use App\Modules\Sales\Models\DeliveryChallan;
use App\Modules\Inventory\Models\StockMovement;
use App\Modules\Sales\Models\SalesReturnLine;
use App\Modules\Sales\Models\DeliveryChallanLine;
use App\Modules\Sales\Models\SalesInvoice;
use App\Modules\Sales\Models\SalesOrder;
use App\Modules\Sales\Models\SalesReturn;
use App\Modules\Vat\Services\InvoiceTax;
use App\Shared\Numbering\NumberGenerator;
use App\Shared\Support\Num;
use App\Shared\Tenancy\CurrentCompany;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use InvalidArgumentException;

/**
 * Sales — local and export — integrated with the shared engines.
 *   Invoice  : Dr AR / Cr Revenue (base currency; export converts FC at the rate).
 *   Challan  : separate document; stock out at avg cost + Dr COGS / Cr Inventory.
 *   Receipt  : Dr Cash|Bank / Cr AR (export realization books exchange gain/loss).
 *   Return   : goods back (Dr Inventory / Cr COGS) + credit note (Dr Revenue / Cr AR).
 * AR lines carry the customer as the party, so the customer ledger derives from the GL.
 */
class SalesService
{
    public function __construct(
        private CurrentCompany $current,
        private StockService $stock,
        private PostingService $posting,
        private AccountResolver $accounts,
        private NumberGenerator $numbers,
        private InvoiceTax $tax,
    ) {}

    /**
     * Sales invoice (Mushak 6.3). Each line may carry SD% and VAT% (or a VAT rate code):
     *   Dr Accounts Receivable (value + SD + VAT, party = customer)
     *   Cr Sales / Export revenue (value)   Cr SD payable (SD)   Cr Output VAT (VAT)
     * Export invoices are zero-rated. Every line is classified for Mushak 9.1.
     */
    public function postInvoice(array $data): SalesInvoice
    {
        return DB::transaction(function () use ($data) {
            $companyId = $this->current->idOrFail();
            $kind = $data['kind'] ?? 'local';
            $export = $kind === 'export';
            $rate = $export ? (string) ($data['exchange_rate'] ?? 1) : '1';
            $currency = $export
                ? ($data['currency'] ?? 'USD')
                : ($this->current->model()->base_currency ?? 'BDT');

            $lines = $data['lines'] ?? [];
            if ($lines === []) {
                throw new InvalidArgumentException('A sales invoice needs at least one line.');
            }

            // Work out each line's value, SD and VAT (base currency) first.
            $subtotalFc = Num::zero();
            $subtotalBc = Num::zero();
            $sdTotal = Num::zero();
            $vatTotal = Num::zero();
            $computed = [];
            foreach ($lines as $l) {
                $this->tax->assertLineTotal($l);
                [$vatRate, $rateCode] = $this->tax->vatRate($l);
                $sdRate = $this->tax->sdRate($l);
                if ($export && (! Num::isZero($vatRate) || ! Num::isZero($sdRate))) {
                    throw new InvalidArgumentException('An export invoice is zero-rated: VAT and SD must be 0.');
                }
                $valueBc = Num::mul((string) $l['line_total'], $rate);
                $t = $this->tax->compute($valueBc, $sdRate, $vatRate);
                $computed[] = $l + [
                    '_value_bc' => $valueBc, '_sd_rate' => $sdRate, '_sd' => $t['sd'],
                    '_vat_rate' => $vatRate, '_vat' => $t['vat'], '_rate_code' => $rateCode,
                    '_treatment' => $this->tax->treatment($l['tax_treatment'] ?? null, $export, $vatRate),
                ];
                $subtotalFc = Num::add($subtotalFc, (string) $l['line_total']);
                $subtotalBc = Num::add($subtotalBc, $valueBc);
                $sdTotal = Num::add($sdTotal, $t['sd']);
                $vatTotal = Num::add($vatTotal, $t['vat']);
            }
            $total = Num::add(Num::add($subtotalBc, $sdTotal), $vatTotal);

            $invoice = SalesInvoice::create([
                'company_id' => $companyId,
                'inv_no' => $this->numbers->next('sales_invoice', 'INV-'),
                'customer_id' => $data['customer_id'],
                'sales_order_id' => $data['sales_order_id'] ?? null,
                'kind' => $kind,
                'currency' => $currency,
                'exchange_rate' => $rate,
                'date' => Carbon::parse($data['date'] ?? now())->toDateString(),
                'subtotal_fc' => $subtotalFc,
                'subtotal' => $subtotalBc,
                'sd_total' => $sdTotal,
                'vat_total' => $vatTotal,
                'total' => $total,
                'narration' => $data['narration'] ?? null,
                'status' => 'posted',
                'created_by' => auth()->id(),
            ]);

            foreach ($computed as $i => $l) {
                $line = $invoice->lines()->create([
                    'company_id' => $companyId,
                    'product_id' => $l['product_id'] ?? null,
                    'description' => $l['description'] ?? null,
                    'qty' => $l['qty'] ?? 1,
                    'unit_price' => $l['unit_price'] ?? $l['line_total'],
                    'line_total' => $l['line_total'],
                    'vat_rate_code' => $l['_rate_code'],
                    'tax_treatment' => $l['_treatment'],
                    'sd_rate' => $l['_sd_rate'],
                    'sd_amount' => $l['_sd'],
                    'vat_rate' => $l['_vat_rate'],
                    'vat_amount' => $l['_vat'],
                ]);

                $this->tax->classify(
                    $export ? 'export_sale' : 'local_sale', $l['_treatment'], $l['_rate_code'],
                    $invoice->date->toDateString(), Num::add($l['_value_bc'], $l['_sd']), $l['_vat'],
                    'sales_invoice', $invoice->id, (string) $line->id, $l['_sd'],
                );
            }

            $revenueKey = $export ? 'export_revenue' : 'sales_revenue';
            $glLines = [
                [
                    'account_id' => $this->accounts->id('accounts_receivable'),
                    'debit' => $total,
                    'party_type' => 'customer',
                    'party_id' => $invoice->customer_id,
                ],
                ['account_id' => $this->accounts->id($revenueKey), 'credit' => $subtotalBc],
            ];
            if (! Num::isZero($sdTotal)) {
                $glLines[] = ['account_id' => $this->accounts->id('sd_payable'), 'credit' => $sdTotal];
            }
            if (! Num::isZero($vatTotal)) {
                $glLines[] = ['account_id' => $this->accounts->id('output_vat'), 'credit' => $vatTotal];
            }

            $this->posting->post([
                'date' => $invoice->date,
                'narration' => "Sales invoice {$invoice->inv_no}",
                'source_type' => 'sales_invoice',
                'source_id' => $invoice->id,
                'purpose' => 'primary',
                'lines' => $glLines,
            ]);

            return $invoice->load('lines');
        });
    }

    /**
     * Create a sales order or quotation. These are operational documents only —
     * no stock movement and no GL posting happen until the order is invoiced.
     * $status: 'quotation' (offer) or 'confirmed' (firm order).
     */
    public function createOrder(array $data, string $status = 'confirmed'): SalesOrder
    {
        if (! in_array($status, ['quotation', 'confirmed'], true)) {
            throw new InvalidArgumentException('A sales order starts as a quotation or a confirmed order.');
        }

        return DB::transaction(function () use ($data, $status) {
            $companyId = $this->current->idOrFail();
            $kind = $data['kind'] ?? 'local';
            $lines = $data['lines'] ?? [];
            if ($lines === []) {
                throw new InvalidArgumentException('A sales order needs at least one line.');
            }

            $prefix = $status === 'quotation' ? 'QO-' : 'SO-';
            $sequence = $status === 'quotation' ? 'sales_quotation' : 'sales_order';

            $total = Num::zero();
            foreach ($lines as $l) {
                $total = Num::add($total, (string) ($l['line_total'] ?? Num::mul((string) ($l['qty'] ?? 1), (string) ($l['unit_price'] ?? 0))));
            }

            $order = SalesOrder::create([
                'company_id' => $companyId,
                'so_no' => $this->numbers->next($sequence, $prefix),
                'customer_id' => $data['customer_id'],
                'kind' => $kind,
                'currency' => $kind === 'export' ? ($data['currency'] ?? 'USD') : ($this->current->model()->base_currency ?? 'BDT'),
                'exchange_rate' => $kind === 'export' ? (string) ($data['exchange_rate'] ?? 1) : '1',
                'date' => Carbon::parse($data['date'] ?? now())->toDateString(),
                'status' => $status,
                'reference' => $data['reference'] ?? null,
                'total' => $total,
                'created_by' => auth()->id(),
            ]);

            foreach ($lines as $l) {
                $order->lines()->create([
                    'company_id' => $companyId,
                    'product_id' => $l['product_id'] ?? null,
                    'description' => $l['description'] ?? null,
                    'qty' => $l['qty'] ?? 1,
                    'unit_price' => $l['unit_price'] ?? $l['line_total'] ?? 0,
                    'line_total' => $l['line_total'] ?? Num::mul((string) ($l['qty'] ?? 1), (string) ($l['unit_price'] ?? 0)),
                    'sd_rate' => $l['sd_rate'] ?? 0,
                    'vat_rate' => $l['vat_rate'] ?? 0,
                ]);
            }

            return $order->load('lines');
        });
    }

    /**
     * Accept a quotation, turning it into a firm (confirmed) order.
     */
    public function confirmOrder(SalesOrder $order): SalesOrder
    {
        if ($order->status !== 'quotation') {
            throw new InvalidArgumentException('Only a quotation can be confirmed into an order.');
        }

        $order->update(['status' => 'confirmed']);

        return $order->fresh('lines');
    }

    public function invoiceFromOrder(SalesOrder $order): SalesInvoice
    {
        return DB::transaction(function () use ($order) {
            // Lock the order so a double click cannot invoice it twice.
            $order = SalesOrder::whereKey($order->id)->lockForUpdate()->firstOrFail();
            if (! in_array($order->status, ['confirmed'], true)) {
                throw new InvalidArgumentException('Only a confirmed order can be invoiced.');
            }

            $invoice = $this->postInvoice([
                'customer_id' => $order->customer_id,
                'kind' => $order->kind,
                'currency' => $order->currency,
                'exchange_rate' => (string) $order->exchange_rate,
                'sales_order_id' => $order->id,
                'date' => now()->toDateString(),
                'lines' => $order->lines->map(fn ($l) => [
                    'product_id' => $l->product_id,
                    'description' => $l->description,
                    'qty' => $l->qty,
                    'unit_price' => $l->unit_price,
                    'line_total' => $l->line_total,
                    'sd_rate' => (string) $l->sd_rate,
                    'vat_rate' => (string) $l->vat_rate,
                ])->all(),
            ]);

            $order->update(['status' => 'invoiced']);

            return $invoice;
        });
    }

    /**
     * Delivery challan — stock out at cost, Dr COGS / Cr Inventory.
     * Against an invoice, the customer must match and no product may be delivered
     * beyond the invoiced quantity (earlier challans included).
     */
    public function deliver(array $data): DeliveryChallan
    {
        return DB::transaction(function () use ($data) {
            $companyId = $this->current->idOrFail();

            if (! empty($data['sales_invoice_id'])) {
                $invoice = SalesInvoice::whereKey($data['sales_invoice_id'])->lockForUpdate()->firstOrFail();
                if ((int) $invoice->customer_id !== (int) $data['customer_id']) {
                    throw new InvalidArgumentException('The invoice belongs to a different customer.');
                }
                $invoiced = $this->invoicedQty($invoice);
                $delivered = $this->deliveredQty($invoice->id);
                $requested = [];
                foreach ($data['lines'] as $l) {
                    $pid = (int) $l['product_id'];
                    $requested[$pid] = Num::add($requested[$pid] ?? '0', (string) $l['qty']);
                }
                foreach ($requested as $pid => $qty) {
                    if (! isset($invoiced[$pid])) {
                        throw new InvalidArgumentException("Product {$pid} is not on invoice {$invoice->inv_no}.");
                    }
                    $left = Num::sub($invoiced[$pid], $delivered[$pid] ?? '0');
                    if (Num::cmp($qty, $left) > 0) {
                        throw new InvalidArgumentException("Delivery of product {$pid} ({$qty}) exceeds the undelivered invoice quantity ({$left}).");
                    }
                }
            }

            $challan = DeliveryChallan::create([
                'company_id' => $companyId,
                'challan_no' => $this->numbers->next('delivery_challan', 'DC-'),
                'customer_id' => $data['customer_id'],
                'sales_invoice_id' => $data['sales_invoice_id'] ?? null,
                'warehouse_id' => $data['warehouse_id'],
                'date' => Carbon::parse($data['date'] ?? now())->toDateString(),
                'reference' => $data['reference'] ?? null,
                'status' => 'posted',
                'created_by' => auth()->id(),
            ]);

            $stockLines = [];
            foreach ($data['lines'] as $l) {
                $challan->lines()->create([
                    'company_id' => $companyId,
                    'product_id' => $l['product_id'],
                    'batch_id' => $l['batch_id'] ?? 0,
                    'qty' => $l['qty'],
                ]);
                $stockLines[] = [
                    'product_id' => $l['product_id'],
                    'warehouse_id' => $data['warehouse_id'],
                    'qty' => Num::sub(0, (string) $l['qty']), // outbound
                    'batch_id' => $l['batch_id'] ?? 0,
                    'source_type' => 'delivery_challan',
                    'source_id' => $challan->id,
                    'reference' => $challan->challan_no,
                ];
            }

            $movements = $this->stock->apply($stockLines);

            $cogs = Num::zero();
            foreach ($movements as $m) {
                $cogs = Num::add($cogs, Num::sub(0, (string) $m->value)); // value negative on out
            }
            $challan->update(['cogs_value' => $cogs]);

            if (! Num::isZero($cogs)) {
                $this->posting->post([
                    'date' => $challan->date,
                    'narration' => "Delivery challan {$challan->challan_no}",
                    'source_type' => 'delivery_challan',
                    'source_id' => $challan->id,
                    'purpose' => 'cogs',
                    'lines' => [
                        ['account_id' => $this->accounts->id('cogs'), 'debit' => $cogs],
                        ['account_id' => $this->accounts->id('inventory'), 'credit' => $cogs],
                    ],
                ]);
            }

            return $challan->load('lines');
        });
    }

    /** @return array<int,string> product_id => invoiced qty */
    private function invoicedQty(SalesInvoice $invoice): array
    {
        $out = [];
        foreach ($invoice->lines as $line) {
            if ($line->product_id !== null) {
                $out[(int) $line->product_id] = Num::add($out[(int) $line->product_id] ?? '0', (string) $line->qty);
            }
        }

        return $out;
    }

    /** @return array<int,string> product_id => qty delivered against the invoice */
    private function deliveredQty(int $invoiceId): array
    {
        $out = [];
        $lines = DeliveryChallanLine::whereIn('delivery_challan_id', DeliveryChallan::where('sales_invoice_id', $invoiceId)->select('id'))->get();
        foreach ($lines as $line) {
            $out[(int) $line->product_id] = Num::add($out[(int) $line->product_id] ?? '0', (string) $line->qty);
        }

        return $out;
    }

    /** @return array<int,string> product_id => qty already returned against the invoice */
    private function returnedQty(int $invoiceId): array
    {
        $out = [];
        $lines = SalesReturnLine::whereIn('sales_return_id', SalesReturn::where('sales_invoice_id', $invoiceId)->select('id'))->get();
        foreach ($lines as $line) {
            $out[(int) $line->product_id] = Num::add($out[(int) $line->product_id] ?? '0', (string) $line->qty);
        }

        return $out;
    }

    /** Unit cost at which the invoice's goods left stock (from its challans), or null. */
    private function deliveredUnitCost(int $invoiceId, int $productId): ?string
    {
        $challanIds = DeliveryChallan::where('sales_invoice_id', $invoiceId)->pluck('id');
        if ($challanIds->isEmpty()) {
            return null;
        }
        $moves = StockMovement::where('source_type', 'delivery_challan')
            ->whereIn('source_id', $challanIds)
            ->where('product_id', $productId)
            ->get();
        $qty = Num::zero();
        $value = Num::zero();
        foreach ($moves as $m) {
            $qty = Num::sub($qty, (string) $m->qty);
            $value = Num::sub($value, (string) $m->value);
        }

        return Num::cmp($qty, 0) > 0 ? Num::div($value, $qty) : null;
    }

    /**
     * Customer receipt. Local: Dr Cash|Bank / Cr AR. Export: realization books the
     * exchange gain/loss between the invoice rate and the realization rate.
     */
    public function recordReceipt(array $data): CustomerReceipt
    {
        return DB::transaction(function () use ($data) {
            $companyId = $this->current->idOrFail();
            $isExport = ($data['kind'] ?? 'local') === 'export';

            if ($isExport) {
                $fc = (string) $data['fc_amount'];
                $realRate = (string) $data['realization_rate'];
                $invRate = (string) $data['invoice_rate'];
                $received = Num::mul($fc, $realRate);
                $arRelieved = Num::mul($fc, $invRate);
            } else {
                $fc = '0';
                $realRate = '1';
                $invRate = '1';
                $received = (string) $data['amount'];
                $arRelieved = $received;
            }

            if (Num::cmp($received, 0) <= 0) {
                throw new InvalidArgumentException('Receipt amount must be positive.');
            }

            $receipt = CustomerReceipt::create([
                'company_id' => $companyId,
                'receipt_no' => $this->numbers->next('customer_receipt', 'RCP-'),
                'customer_id' => $data['customer_id'],
                'date' => Carbon::parse($data['date'] ?? now())->toDateString(),
                'currency' => $data['currency'] ?? ($isExport ? 'USD' : 'BDT'),
                'fc_amount' => $fc,
                'realization_rate' => $realRate,
                'invoice_rate' => $invRate,
                'amount' => $received,
                'received_in_account_id' => $data['received_in_account_id'],
                'reference' => $data['reference'] ?? null,
                'created_by' => auth()->id(),
            ]);

            $lines = [
                ['account_id' => $receipt->received_in_account_id, 'debit' => $received],
                [
                    'account_id' => $this->accounts->id('accounts_receivable'),
                    'credit' => $arRelieved,
                    'party_type' => 'customer',
                    'party_id' => $receipt->customer_id,
                ],
            ];

            // Exchange gain/loss balances received vs AR relieved.
            $diff = Num::sub($received, $arRelieved);
            if (! Num::isZero($diff)) {
                $gl = $this->accounts->id('exchange_gain_loss');
                if (Num::cmp($diff, 0) > 0) {
                    $lines[] = ['account_id' => $gl, 'credit' => $diff];       // gain
                } else {
                    $lines[] = ['account_id' => $gl, 'debit' => Num::sub(0, $diff)]; // loss
                }
            }

            $this->posting->post([
                'date' => $receipt->date,
                'narration' => "Customer receipt {$receipt->receipt_no}",
                'source_type' => 'customer_receipt',
                'source_id' => $receipt->id,
                'purpose' => 'primary',
                'lines' => $lines,
            ]);

            return $receipt;
        });
    }

    /**
     * Sales return / credit note. Against an invoice: the customer must match, no
     * product may be returned beyond the invoiced quantity (earlier returns included),
     * the price defaults to — and may not exceed — the invoiced price, SD and VAT are
     * reversed at the invoice's rates, export returns hit export revenue at the
     * invoice rate, and the goods come back at the cost they left stock with.
     */
    public function returnGoods(array $data): SalesReturn
    {
        return DB::transaction(function () use ($data) {
            $companyId = $this->current->idOrFail();
            $invoice = null;
            $invLines = [];
            $returned = [];
            $requested = [];

            if (! empty($data['sales_invoice_id'])) {
                $invoice = SalesInvoice::whereKey($data['sales_invoice_id'])->lockForUpdate()->firstOrFail();
                if ((int) $invoice->customer_id !== (int) $data['customer_id']) {
                    throw new InvalidArgumentException('The invoice belongs to a different customer.');
                }
                foreach ($invoice->lines as $il) {
                    if ($il->product_id !== null && ! isset($invLines[(int) $il->product_id])) {
                        $invLines[(int) $il->product_id] = $il;
                    }
                }
                $invoiced = $this->invoicedQty($invoice);
                $returned = $this->returnedQty($invoice->id);
                foreach ($data['lines'] as $l) {
                    $pid = (int) $l['product_id'];
                    if (! isset($invoiced[$pid])) {
                        throw new InvalidArgumentException("Product {$pid} is not on invoice {$invoice->inv_no}.");
                    }
                    $requested[$pid] = Num::add($requested[$pid] ?? '0', (string) $l['qty']);
                }
                foreach ($requested as $pid => $qty) {
                    $left = Num::sub($invoiced[$pid], $returned[$pid] ?? '0');
                    if (Num::cmp($qty, $left) > 0) {
                        throw new InvalidArgumentException("Return of product {$pid} ({$qty}) exceeds the quantity still returnable on the invoice ({$left}).");
                    }
                }
            }

            $rate = $invoice !== null ? (string) $invoice->exchange_rate : '1';
            $export = $invoice !== null && $invoice->kind === 'export';

            $return = SalesReturn::create([
                'company_id' => $companyId,
                'return_no' => $this->numbers->next('sales_return', 'SR-'),
                'customer_id' => $data['customer_id'],
                'sales_invoice_id' => $data['sales_invoice_id'] ?? null,
                'warehouse_id' => $data['warehouse_id'],
                'date' => Carbon::parse($data['date'] ?? now())->toDateString(),
                'reference' => $data['reference'] ?? null,
                'status' => 'posted',
                'created_by' => auth()->id(),
            ]);

            $amount = Num::zero();
            $sdTotal = Num::zero();
            $vatTotal = Num::zero();
            $stockLines = [];
            foreach ($data['lines'] as $l) {
                $pid = (int) $l['product_id'];
                $il = $invLines[$pid] ?? null;

                if ($il !== null) {
                    $invPrice = (string) $il->unit_price;
                    $price = isset($l['unit_price']) ? (string) $l['unit_price'] : $invPrice;
                    if (Num::cmp($price, $invPrice) > 0) {
                        throw new InvalidArgumentException("Return price {$price} for product {$pid} is above the invoiced price {$invPrice}.");
                    }
                    $sdRate = (string) $il->sd_rate;
                    $vatRate = (string) $il->vat_rate;
                } else {
                    if (! isset($l['unit_price'])) {
                        throw new InvalidArgumentException('A return without an invoice needs a unit price on every line.');
                    }
                    $price = (string) $l['unit_price'];
                    $sdRate = $this->tax->sdRate($l);
                    [$vatRate] = $this->tax->vatRate($l);
                }

                $lineTotal = Num::mul((string) $l['qty'], $price);       // invoice currency
                $valueBc = Num::mul($lineTotal, $rate);
                $t = $this->tax->compute($valueBc, $sdRate, $vatRate);
                $amount = Num::add($amount, $valueBc);
                $sdTotal = Num::add($sdTotal, $t['sd']);
                $vatTotal = Num::add($vatTotal, $t['vat']);

                $return->lines()->create([
                    'company_id' => $companyId,
                    'product_id' => $pid,
                    'batch_id' => $l['batch_id'] ?? 0,
                    'qty' => $l['qty'],
                    'unit_price' => $price,
                    'line_total' => $lineTotal,
                    'sd_amount' => $t['sd'],
                    'vat_amount' => $t['vat'],
                ]);

                if ($il !== null && ! Num::isZero($t['vat'])) {
                    $this->tax->classify(
                        'sales_return', (string) ($il->tax_treatment ?? 'standard'), $il->vat_rate_code,
                        $return->date->toDateString(), Num::add($valueBc, $t['sd']), $t['vat'],
                        'sales_return', $return->id, (string) $il->id, $t['sd'],
                    );
                }

                // Goods come back at the cost they left with; else the current average.
                $cost = ($invoice !== null ? $this->deliveredUnitCost($invoice->id, $pid) : null)
                    ?? $this->stock->averageCost($pid, (int) $data['warehouse_id'], (int) ($l['batch_id'] ?? 0));
                if (Num::isZero($cost)) {
                    throw new InvalidArgumentException("No cost is known for product {$pid} in this warehouse; link the sales invoice it was delivered against.");
                }
                $stockLines[] = [
                    'product_id' => $pid,
                    'warehouse_id' => $data['warehouse_id'],
                    'qty' => $l['qty'], // inbound (goods back)
                    'unit_cost' => $cost,
                    'batch_id' => $l['batch_id'] ?? 0,
                    'source_type' => 'sales_return',
                    'source_id' => $return->id,
                    'reference' => $return->return_no,
                ];
            }

            $movements = $this->stock->apply($stockLines);
            $cogs = Num::zero();
            foreach ($movements as $m) {
                $cogs = Num::add($cogs, (string) $m->value); // positive on in
            }

            $total = Num::add(Num::add($amount, $sdTotal), $vatTotal);
            $return->update(['amount' => $amount, 'sd_amount' => $sdTotal, 'vat_amount' => $vatTotal, 'cogs_value' => $cogs]);

            // Credit note: reduce revenue (and SD / output VAT), relieve the receivable.
            $glLines = [
                ['account_id' => $this->accounts->id($export ? 'export_revenue' : 'sales_revenue'), 'debit' => $amount],
            ];
            if (! Num::isZero($sdTotal)) {
                $glLines[] = ['account_id' => $this->accounts->id('sd_payable'), 'debit' => $sdTotal];
            }
            if (! Num::isZero($vatTotal)) {
                $glLines[] = ['account_id' => $this->accounts->id('output_vat'), 'debit' => $vatTotal];
            }
            $glLines[] = [
                'account_id' => $this->accounts->id('accounts_receivable'),
                'credit' => $total,
                'party_type' => 'customer',
                'party_id' => $return->customer_id,
            ];
            if (! Num::isZero($cogs)) {
                // Goods back into inventory, reverse COGS.
                $glLines[] = ['account_id' => $this->accounts->id('inventory'), 'debit' => $cogs];
                $glLines[] = ['account_id' => $this->accounts->id('cogs'), 'credit' => $cogs];
            }

            $this->posting->post([
                'date' => $return->date,
                'narration' => "Sales return {$return->return_no}",
                'source_type' => 'sales_return',
                'source_id' => $return->id,
                'purpose' => 'primary',
                'lines' => $glLines,
            ]);

            return $return->load('lines');
        });
    }
}
