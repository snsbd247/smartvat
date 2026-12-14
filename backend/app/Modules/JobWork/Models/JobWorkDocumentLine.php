<?php

namespace App\Modules\JobWork\Models;

use App\Modules\MasterData\Models\Product;
use App\Shared\Tenancy\BelongsToCompany;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class JobWorkDocumentLine extends Model
{
    use BelongsToCompany;

    protected $fillable = ['company_id', 'job_work_document_id', 'product_id', 'batch_id', 'direction', 'qty'];

    protected $casts = ['qty' => 'decimal:4'];

    public function product(): BelongsTo
    {
        return $this->belongsTo(Product::class);
    }
}
