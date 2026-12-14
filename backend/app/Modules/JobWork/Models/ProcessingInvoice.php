<?php
namespace App\Modules\JobWork\Models;
use App\Shared\Tenancy\BelongsToCompany;
use Illuminate\Database\Eloquent\Model;
class ProcessingInvoice extends Model {
    use BelongsToCompany;
    protected $fillable = ['company_id','invoice_no','customer_id','job_work_order_id','description','qty','rate','amount','vat_rate','vat_amount','total','date','status','created_by'];
    protected $casts = ['qty'=>'decimal:4','rate'=>'decimal:4','amount'=>'decimal:4','vat_rate'=>'decimal:4','vat_amount'=>'decimal:4','total'=>'decimal:4','date'=>'date'];
}
