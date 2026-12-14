<?php

namespace App\Modules\JobWork\Models;

use App\Modules\Sales\Models\Customer;
use App\Shared\Tenancy\BelongsToCompany;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class JobWorkDocument extends Model
{
    use BelongsToCompany;

    public const TYPES = ['receipt', 'consumption', 'output', 'delivery'];

    protected $fillable = ['company_id', 'job_work_order_id', 'customer_id', 'type', 'doc_no', 'date',
        'customer_challan_no', 'vehicle_no', 'note', 'created_by'];

    protected $casts = ['date' => 'date'];

    public function lines(): HasMany
    {
        return $this->hasMany(JobWorkDocumentLine::class);
    }

    public function order(): BelongsTo
    {
        return $this->belongsTo(JobWorkOrder::class, 'job_work_order_id');
    }

    public function customer(): BelongsTo
    {
        return $this->belongsTo(Customer::class);
    }
}
