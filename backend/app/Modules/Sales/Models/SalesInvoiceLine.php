<?php

namespace App\Modules\Sales\Models;

use App\Modules\MasterData\Models\Product;
use App\Shared\Tenancy\BelongsToCompany;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class SalesInvoiceLine extends Model
{
    use BelongsToCompany;

    protected $fillable = [
        'company_id', 'sales_invoice_id', 'product_id', 'description',
        'qty', 'unit_price', 'line_total',
        'vat_rate_code', 'tax_treatment', 'sd_rate', 'sd_amount', 'vat_rate', 'vat_amount',
    ];

    protected $casts = [
        'qty' => 'decimal:4', 'unit_price' => 'decimal:4', 'line_total' => 'decimal:4',
        'sd_rate' => 'decimal:4', 'sd_amount' => 'decimal:4', 'vat_rate' => 'decimal:4', 'vat_amount' => 'decimal:4',
    ];

    public function product(): BelongsTo
    {
        return $this->belongsTo(Product::class);
    }
}
