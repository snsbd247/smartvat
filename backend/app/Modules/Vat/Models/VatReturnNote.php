<?php
namespace App\Modules\Vat\Models;
use App\Shared\Tenancy\BelongsToCompany;
use Illuminate\Database\Eloquent\Model;
class VatReturnNote extends Model {
    use BelongsToCompany;
    protected $fillable = ['company_id','code','title','subform','form_part','sort_order','effective_from','legal_ref',
        'verification_status','created_by','verified_by','verified_at'];
    protected $casts = ['effective_from'=>'date','verified_at'=>'datetime','sort_order'=>'integer'];
}
