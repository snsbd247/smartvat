<?php

namespace App\Modules\JobWork\Http\Controllers;

use App\Http\Controllers\Controller;
use App\Modules\JobWork\Models\JobWorkDocument;
use App\Modules\JobWork\Models\JobWorkOrder;
use App\Modules\JobWork\Models\ManufacturingContract;
use App\Modules\JobWork\Models\ProcessingInvoice;
use App\Modules\JobWork\Services\JobWorkService;
use App\Shared\Tenancy\CurrentCompany;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

class JobWorkController extends Controller
{
    public function __construct(
        private JobWorkService $jobWork,
        private CurrentCompany $current,
    ) {}

    public function contracts(): JsonResponse
    {
        $this->authorize('jobwork-view');

        return response()->json(ManufacturingContract::orderByDesc('id')->get());
    }

    public function orders(): JsonResponse
    {
        $this->authorize('jobwork-view');

        return response()->json(JobWorkOrder::orderByDesc('id')->limit(100)->get());
    }

    public function storeContract(Request $request): JsonResponse
    {
        $this->authorize('jobwork-manage');
        $companyId = $this->current->id();
        $data = $request->validate([
            'customer_id' => ['required', Rule::exists('customers', 'id')->where('company_id', $companyId)],
            'processing_rate' => ['sometimes', 'numeric', 'min:0'],
            'scrap_ownership' => ['sometimes', Rule::in(['customer', 'company'])],
            'terms' => ['nullable', 'string', 'max:255'],
            'date' => ['sometimes', 'date'],
        ]);

        return response()->json($this->jobWork->createContract($data), 201);
    }

    public function storeOrder(Request $request): JsonResponse
    {
        $this->authorize('jobwork-manage');
        $companyId = $this->current->id();
        $data = $request->validate([
            'customer_id' => ['required', Rule::exists('customers', 'id')->where('company_id', $companyId)],
            'manufacturing_contract_id' => ['nullable', Rule::exists('manufacturing_contracts', 'id')->where('company_id', $companyId)],
            'product_id' => ['nullable', Rule::exists('products', 'id')->where('company_id', $companyId)],
            'warehouse_id' => ['required', Rule::exists('warehouses', 'id')->where('company_id', $companyId)],
            'planned_qty' => ['sometimes', 'numeric', 'min:0'],
        ]);

        return response()->json($this->jobWork->createOrder($data), 201);
    }

    public function receiveMaterial(Request $request, JobWorkOrder $jobWorkOrder): JsonResponse
    {
        $this->authorize('jobwork-manage');
        $doc = $this->jobWork->receiveCustomerMaterial($jobWorkOrder, $this->validateLines($request), $this->validateMeta($request));

        return response()->json(['message' => 'Customer material received into custody.', 'document' => $doc], 201);
    }

    public function consumeMaterial(Request $request, JobWorkOrder $jobWorkOrder): JsonResponse
    {
        $this->authorize('jobwork-manage');
        $doc = $this->jobWork->consumeCustomerMaterial($jobWorkOrder, $this->validateLines($request), $this->validateMeta($request));

        return response()->json(['message' => 'Customer material consumed.', 'document' => $doc], 201);
    }

    public function output(Request $request, JobWorkOrder $jobWorkOrder): JsonResponse
    {
        $this->authorize('jobwork-manage');
        $companyId = $this->current->id();
        $data = $request->validate([
            'output' => ['required', 'array', 'min:1'],
            'output.*.product_id' => ['required', Rule::exists('products', 'id')->where('company_id', $companyId)],
            'output.*.qty' => ['required', 'numeric', 'gt:0'],
            'output.*.batch_id' => ['sometimes', 'integer', 'min:0'],
            'consumed' => ['sometimes', 'array'],
            'consumed.*.product_id' => ['required', Rule::exists('products', 'id')->where('company_id', $companyId)],
            'consumed.*.qty' => ['required', 'numeric', 'gt:0'],
            'consumed.*.batch_id' => ['sometimes', 'integer', 'min:0'],
        ]);
        $doc = $this->jobWork->recordOutput($jobWorkOrder, $data['output'], $data['consumed'] ?? [], $this->validateMeta($request));

        return response()->json(['message' => 'Production output recorded (customer-owned).', 'document' => $doc], 201);
    }

    public function deliver(Request $request, JobWorkOrder $jobWorkOrder): JsonResponse
    {
        $this->authorize('jobwork-manage');
        $doc = $this->jobWork->deliverCustomerGoods($jobWorkOrder, $this->validateLines($request), $this->validateMeta($request));

        return response()->json(['message' => 'Customer goods delivered.', 'document' => $doc], 201);
    }

    public function complete(JobWorkOrder $jobWorkOrder): JsonResponse
    {
        $this->authorize('jobwork-manage');

        return response()->json($this->jobWork->complete($jobWorkOrder));
    }

    /** Movement documents of one order, newest first. */
    public function documents(JobWorkOrder $jobWorkOrder): JsonResponse
    {
        $this->authorize('jobwork-view');

        return response()->json([
            'order' => $jobWorkOrder,
            'documents' => JobWorkDocument::with('lines.product:id,code,name,base_uom')
                ->where('job_work_order_id', $jobWorkOrder->id)->orderByDesc('date')->orderByDesc('id')->get(),
            'balances' => $this->jobWork->custodyBalances(null, $jobWorkOrder->id),
        ]);
    }

    /** One movement document with the seller block, for the printed challan. */
    public function showDocument(JobWorkDocument $jobWorkDocument): JsonResponse
    {
        $this->authorize('jobwork-view');
        $company = \App\Modules\Organization\Models\Company::find($this->current->id());

        return response()->json([
            'document' => $jobWorkDocument->load(['lines.product:id,code,name,base_uom', 'customer', 'order']),
            'seller' => [
                'name' => $company?->legal_name ?: $company?->name,
                'address' => $company?->address,
                'bin' => $company?->bin ?: $company?->vat_reg_no,
                'phone' => $company?->phone,
            ],
        ]);
    }

    public function processingInvoices(): JsonResponse
    {
        $this->authorize('jobwork-view');

        return response()->json(ProcessingInvoice::orderByDesc('date')->orderByDesc('id')->limit(200)->get());
    }

    public function processingInvoice(Request $request): JsonResponse
    {
        $this->authorize('jobwork-manage');
        $companyId = $this->current->id();
        $data = $request->validate([
            'customer_id' => ['required', Rule::exists('customers', 'id')->where('company_id', $companyId)],
            'job_work_order_id' => ['nullable', Rule::exists('job_work_orders', 'id')->where('company_id', $companyId)],
            'qty' => ['required', 'numeric', 'gt:0'],
            'rate' => ['nullable', 'numeric', 'min:0'],
            'vat_rate' => ['sometimes', 'numeric', 'min:0', 'max:100'],
            'vat_rate_code' => ['nullable', 'string', 'max:24'],
            'tax_treatment' => ['nullable', 'string', 'max:32'],
            'description' => ['nullable', 'string', 'max:255'],
            'date' => ['sometimes', 'date'],
        ]);

        return response()->json($this->jobWork->processingInvoice($data), 201);
    }

    public function reconciliation(Request $request): JsonResponse
    {
        $this->authorize('jobwork-view');
        $companyId = $this->current->id();
        $data = $request->validate([
            'customer_id' => ['nullable', Rule::exists('customers', 'id')->where('company_id', $companyId)],
            'product_id' => ['nullable', Rule::exists('products', 'id')->where('company_id', $companyId)],
        ]);

        if (! empty($data['customer_id']) && ! empty($data['product_id'])) {
            return response()->json(
                $this->jobWork->materialReconciliation((int) $data['customer_id'], (int) $data['product_id'])
            );
        }

        // Without both filters: custody balance of every customer x product.
        return response()->json(['rows' => $this->jobWork->custodyBalances(
            isset($data['customer_id']) ? (int) $data['customer_id'] : null
        )]);
    }

    private function validateMeta(Request $request): array
    {
        return $request->validate([
            'date' => ['sometimes', 'date'],
            'customer_challan_no' => ['nullable', 'string', 'max:64'],
            'vehicle_no' => ['nullable', 'string', 'max:64'],
            'note' => ['nullable', 'string', 'max:255'],
        ]);
    }

    private function validateLines(Request $request): array
    {
        $companyId = $this->current->id();

        return $request->validate([
            'lines' => ['required', 'array', 'min:1'],
            'lines.*.product_id' => ['required', Rule::exists('products', 'id')->where('company_id', $companyId)],
            'lines.*.qty' => ['required', 'numeric', 'gt:0'],
            'lines.*.batch_id' => ['sometimes', 'integer', 'min:0'],
        ])['lines'];
    }
}
