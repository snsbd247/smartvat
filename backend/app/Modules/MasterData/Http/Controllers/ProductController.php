<?php

namespace App\Modules\MasterData\Http\Controllers;

use App\Http\Controllers\Controller;
use App\Modules\MasterData\Http\Requests\StoreProductRequest;
use App\Modules\MasterData\Http\Requests\UpdateProductRequest;
use App\Modules\MasterData\Http\Resources\ProductResource;
use App\Modules\MasterData\Models\Product;
use App\Modules\Inventory\Models\StockMovement;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;

class ProductController extends Controller
{
    public function index(Request $request): AnonymousResourceCollection
    {
        $this->authorize('viewAny', Product::class);

        $products = Product::query()
            ->when($request->filled('type'), fn ($q) => $q->where('type', $request->string('type')))
            ->when($request->filled('q'), fn ($q) => $q->where('name', 'like', '%'.$request->string('q').'%'))
            ->orderBy('code')
            ->paginate($request->integer('per_page', 25));

        return ProductResource::collection($products);
    }

    public function store(StoreProductRequest $request): ProductResource
    {
        $this->authorize('create', Product::class);

        return new ProductResource(Product::create($request->validated()));
    }

    public function show(Product $product): ProductResource
    {
        $this->authorize('view', $product);

        return new ProductResource($product);
    }

    public function update(UpdateProductRequest $request, Product $product): ProductResource
    {
        $this->authorize('update', $product);
        $data = $request->validated();

        // The costing method fixes how existing stock was valued; changing it while
        // stock history exists would mix methods (and orphan FIFO layers).
        if (isset($data['costing_method']) && $data['costing_method'] !== $product->costing_method
            && StockMovement::where('product_id', $product->id)->exists()) {
            abort(422, 'The costing method cannot be changed once the product has stock movements.');
        }

        $product->update($data);

        return new ProductResource($product);
    }

    public function destroy(Product $product): JsonResponse
    {
        $this->authorize('delete', $product);

        if (StockMovement::where('product_id', $product->id)->exists()) {
            abort(422, 'This product has stock history and cannot be deleted. Set it to inactive instead.');
        }
        try {
            $product->delete();
        } catch (\Illuminate\Database\QueryException) {
            abort(422, 'This product is used on documents and cannot be deleted. Set it to inactive instead.');
        }

        return response()->json(['message' => 'Product deleted.']);
    }
}
