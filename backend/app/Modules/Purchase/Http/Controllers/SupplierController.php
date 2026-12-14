<?php

namespace App\Modules\Purchase\Http\Controllers;

use App\Http\Controllers\Controller;
use App\Modules\Purchase\Http\Requests\StoreSupplierRequest;
use App\Modules\Purchase\Models\Supplier;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class SupplierController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        $this->authorize('viewAny', Supplier::class);

        return response()->json(
            Supplier::query()
                ->when($request->filled('q'), fn ($q) => $q->where('name', 'like', '%'.$request->string('q').'%'))
                ->orderBy('code')
                ->paginate($request->integer('per_page', 25))
        );
    }

    public function store(StoreSupplierRequest $request): JsonResponse
    {
        $this->authorize('create', Supplier::class);

        return response()->json(Supplier::create($request->validated()), 201);
    }

    /** Profile: details, balances and every document for this supplier. */
    public function profile(Request $request, Supplier $supplier, \App\Shared\Parties\PartyProfileService $profiles): JsonResponse
    {
        $this->authorize('view', $supplier);
        $data = $request->validate(['from' => ['nullable', 'date'], 'to' => ['nullable', 'date']]);

        return response()->json($profiles->supplier($supplier, $data['from'] ?? null, $data['to'] ?? null));
    }

    public function show(Supplier $supplier): JsonResponse
    {
        $this->authorize('view', $supplier);

        return response()->json($supplier);
    }

    public function update(StoreSupplierRequest $request, Supplier $supplier): JsonResponse
    {
        $this->authorize('update', $supplier);

        $supplier->update($request->validated());

        return response()->json($supplier);
    }

    public function destroy(Supplier $supplier): JsonResponse
    {
        $this->authorize('delete', $supplier);

        $supplier->delete();

        return response()->json(['message' => 'Supplier deleted.']);
    }
}
