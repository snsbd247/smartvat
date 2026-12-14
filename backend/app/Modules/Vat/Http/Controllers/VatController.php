<?php

namespace App\Modules\Vat\Http\Controllers;

use App\Http\Controllers\Controller;
use App\Modules\Vat\Models\VatNoteMapping;
use App\Modules\Vat\Models\VatRate;
use App\Modules\Vat\Models\VatReturnNote;
use App\Modules\Vat\Models\VatTaxTreatment;
use App\Modules\Vat\Models\VatTransactionType;
use App\Modules\Vat\Services\VatClassifier;
use App\Modules\Vat\Services\VatReportService;
use App\Shared\Tenancy\CurrentCompany;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

class VatController extends Controller
{
    public function __construct(
        private VatClassifier $classifier,
        private VatReportService $reports,
        private CurrentCompany $current,
    ) {}

    private function cid(): int
    {
        return $this->current->id();
    }

    // ---- list endpoints (for config screens) ----
    public function rates(): JsonResponse
    {
        $this->authorize('vat-view');

        return response()->json(VatRate::orderBy('code')->get());
    }

    public function types(): JsonResponse
    {
        $this->authorize('vat-view');

        return response()->json(VatTransactionType::orderBy('code')->get());
    }

    public function treatments(): JsonResponse
    {
        $this->authorize('vat-view');

        return response()->json(VatTaxTreatment::orderBy('code')->get());
    }

    public function notes(): JsonResponse
    {
        $this->authorize('vat-view');

        return response()->json(VatReturnNote::orderBy('sort_order')->orderBy('code')->get());
    }

    public function mappings(): JsonResponse
    {
        $this->authorize('vat-view');

        return response()->json(VatNoteMapping::orderByDesc('id')->get());
    }

    public function storeRate(Request $request): JsonResponse
    {
        $this->authorize('vat-manage');
        $data = $request->validate([
            'code' => ['required', 'string', 'max:24', Rule::unique('vat_rates', 'code')->where('company_id', $this->cid())],
            'rate' => ['required', 'numeric', 'min:0'],
            'effective_from' => ['sometimes', 'date'],
        ]);

        return response()->json(VatRate::create($data + ['company_id' => $this->cid()]), 201);
    }

    public function storeType(Request $request): JsonResponse
    {
        $this->authorize('vat-manage');
        $data = $request->validate([
            'code' => ['required', 'string', 'max:32', Rule::unique('vat_transaction_types', 'code')->where('company_id', $this->cid())],
            'name' => ['required', 'string', 'max:255'],
        ]);

        return response()->json(VatTransactionType::create($data + ['company_id' => $this->cid()]), 201);
    }

    public function storeTreatment(Request $request): JsonResponse
    {
        $this->authorize('vat-manage');
        $data = $request->validate([
            'code' => ['required', 'string', 'max:32', Rule::unique('vat_tax_treatments', 'code')->where('company_id', $this->cid())],
            'name' => ['required', 'string', 'max:255'],
        ]);

        return response()->json(VatTaxTreatment::create($data + ['company_id' => $this->cid()]), 201);
    }

    public function storeNote(Request $request): JsonResponse
    {
        $this->authorize('vat-manage');
        $data = $request->validate([
            'code' => ['required', 'string', 'max:24', Rule::unique('vat_return_notes', 'code')->where('company_id', $this->cid())],
            'title' => ['required', 'string', 'max:255'],
            'subform' => ['nullable', 'string', 'max:255'],
            'form_part' => ['nullable', 'string', 'max:120'],
            'sort_order' => ['sometimes', 'integer', 'min:0'],
            'effective_from' => ['sometimes', 'date'],
            'legal_ref' => ['nullable', 'string', 'max:255'],
            // A new note always starts unverified: a practitioner verifies it separately.
            'verification_status' => ['sometimes', Rule::in(['requires_review'])],
        ]);

        return response()->json(VatReturnNote::create($data + [
            'company_id' => $this->cid(),
            'verification_status' => 'requires_review',
            'created_by' => auth()->id(),
        ]), 201);
    }

    /** Edit a note's text or form layout; any change drops it back to "requires review". */
    public function updateNote(Request $request, VatReturnNote $note): JsonResponse
    {
        $this->authorize('vat-manage');
        $data = $request->validate([
            'title' => ['sometimes', 'string', 'max:255'],
            'subform' => ['nullable', 'string', 'max:255'],
            'form_part' => ['nullable', 'string', 'max:120'],
            'sort_order' => ['sometimes', 'integer', 'min:0'],
            'effective_from' => ['sometimes', 'nullable', 'date'],
            'legal_ref' => ['nullable', 'string', 'max:255'],
        ]);
        $note->fill($data);
        if ($note->isDirty(['title', 'subform', 'effective_from', 'legal_ref'])) {
            $note->fill(['verification_status' => 'requires_review', 'verified_by' => null, 'verified_at' => null]);
        }
        $note->save();

        return response()->json($note);
    }

    /**
     * Practitioner verification of a note number against the official form. Needs
     * the vat.verify permission, a legal reference, and a different person from
     * the one who entered it.
     */
    public function verifyNote(VatReturnNote $note): JsonResponse
    {
        $this->authorize('vat-verify');
        if (blank($note->legal_ref)) {
            return response()->json(['message' => 'Add the legal reference (form / rule / SRO) before verifying this note.'], 422);
        }
        \App\Shared\Security\MakerChecker::assertDifferentApprover($note->created_by);
        $note->update(['verification_status' => 'verified', 'verified_by' => auth()->id(), 'verified_at' => now()]);

        return response()->json($note);
    }

    public function storeMapping(Request $request): JsonResponse
    {
        $this->authorize('vat-manage');
        $data = $request->validate([
            'transaction_type_code' => ['required', 'string', 'max:32'],
            'tax_treatment_code' => ['required', 'string', 'max:32'],
            'vat_rate_code' => ['nullable', 'string', 'max:24'],
            'category_code' => ['nullable', 'string', 'max:64'],
            'vat_return_note_id' => ['required', Rule::exists('vat_return_notes', 'id')->where('company_id', $this->cid())],
            'subform' => ['nullable', 'string', 'max:255'],
            'effective_from' => ['sometimes', 'date'],
            'rule_version' => ['sometimes', 'string', 'max:24'],
        ]);

        // Mappings start unapproved/unverified — they cannot classify until approved.
        return response()->json(VatNoteMapping::create($data + [
            'company_id' => $this->cid(),
            'created_by' => auth()->id(),
            'approval_status' => 'draft',
            'verification_status' => 'requires_review',
        ]), 201);
    }

    public function approveMapping(Request $request, VatNoteMapping $mapping): JsonResponse
    {
        // Approval = a practitioner verified this rule for production use.
        $this->authorize('vat-verify');
        $data = $request->validate(['verification_ref' => ['nullable', 'string', 'max:255']]);
        \App\Shared\Security\MakerChecker::assertDifferentApprover($mapping->created_by);
        $note = VatReturnNote::find($mapping->vat_return_note_id);
        if ($note === null || $note->verification_status !== 'verified') {
            return response()->json(['message' => 'Verify the Note Number itself before approving a mapping to it.'], 422);
        }
        $mapping->update([
            'approval_status' => 'approved',
            'verification_status' => 'verified',
            'verified_by' => auth()->id(),
            'verified_at' => now(),
            'verification_ref' => $data['verification_ref'] ?? null,
        ]);

        return response()->json($mapping);
    }

    public function classify(Request $request): JsonResponse
    {
        $this->authorize('vat-manage');
        $data = $request->validate([
            'transaction_type' => ['required', 'string'],
            'tax_treatment' => ['required', 'string'],
            'vat_rate' => ['nullable', 'string'],
            'category' => ['nullable', 'string'],
            'date' => ['sometimes', 'date'],
            'taxable_amount' => ['sometimes', 'numeric'],
            'vat_amount' => ['sometimes', 'numeric'],
            'source_type' => ['nullable', 'string'],
            'source_id' => ['nullable', 'integer'],
            'line_ref' => ['nullable', 'string'],
        ]);

        return response()->json($this->classifier->classify($data));
    }

    public function noteSummary(Request $request): JsonResponse
    {
        $this->authorize('vat-view');

        return response()->json([
            'rows' => $this->reports->noteSummary($request->query('from'), $request->query('to')),
        ]);
    }

    /** Mushak 9.1 summary for a tax period, built from posted invoices and returns. */
    public function returnSummary(Request $request): JsonResponse
    {
        $this->authorize('vat-view');
        $data = $request->validate([
            'from' => ['required', 'date'],
            'to' => ['required', 'date', 'after_or_equal:from'],
        ]);

        return response()->json($this->reports->returnSummary($data['from'], $data['to']));
    }

    /** The full Mushak 9.1 return form for a tax period (layout from the note master). */
    public function returnForm(Request $request): JsonResponse
    {
        $this->authorize('vat-view');
        $data = $request->validate([
            'from' => ['required', 'date'],
            'to' => ['required', 'date', 'after_or_equal:from'],
        ]);

        return response()->json($this->reports->returnForm($data['from'], $data['to']));
    }

    /** What still needs a practitioner: unverified notes and mappings awaiting approval. */
    public function verificationQueue(): JsonResponse
    {
        $this->authorize('vat-view');

        return response()->json($this->reports->verificationQueue());
    }

    public function unmapped(): JsonResponse
    {
        $this->authorize('vat-view');

        return response()->json(['rows' => $this->reports->unmapped()]);
    }

    public function register(Request $request): JsonResponse
    {
        $this->authorize('vat-view');
        $direction = $request->query('direction', 'output');

        return response()->json(['rows' => $this->reports->register($direction)]);
    }
}
