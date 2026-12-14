<?php

namespace App\Modules\Security\Http\Controllers;

use App\Http\Controllers\Controller;
use App\Models\User;
use App\Shared\Tenancy\CurrentCompany;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Hash;
use Illuminate\Validation\Rule;
use Spatie\Permission\PermissionRegistrar;

class UserController extends Controller
{
    public function __construct(private CurrentCompany $current) {}

    /** Users who have access to the active company. */
    public function index(): JsonResponse
    {
        $this->authorize('user-view');

        return response()->json(
            $this->current->model()->users()->get(['users.id', 'name', 'email', 'username', 'status'])
        );
    }

    /**
     * Create a user, bind them to the active company, and assign a role in it.
     * If the email already belongs to a user (of another company), that user is
     * given access to this company instead; their password is not touched.
     */
    public function store(Request $request): JsonResponse
    {
        $this->authorize('user-manage');

        $base = $request->validate([
            'email' => ['required', 'email', 'max:255'],
            'role' => ['sometimes', Rule::in(['admin', 'viewer'])],
        ]);
        $company = $this->current->model();
        $existing = User::where('email', $base['email'])->first();

        if ($existing !== null) {
            if ($company->users()->whereKey($existing->id)->exists()) {
                throw \Illuminate\Validation\ValidationException::withMessages(['email' => ['This user already has access to this company.']]);
            }
            $company->users()->syncWithoutDetaching([$existing->id => ['is_default' => false]]);
            if (! empty($base['role'])) {
                app(PermissionRegistrar::class)->setPermissionsTeamId($company->id);
                $existing->assignRole($base['role']);
            }

            return response()->json([
                'id' => $existing->id, 'name' => $existing->name, 'email' => $existing->email,
                'username' => $existing->username, 'status' => $existing->status, 'linked' => true,
            ], 200);
        }

        $data = $request->validate([
            'name' => ['required', 'string', 'max:255'],
            'username' => ['nullable', 'string', 'max:64', Rule::unique('users', 'username')],
            'password' => ['required', 'string', 'min:8'],
            'mobile' => ['nullable', 'string', 'max:40'],
            'nid' => ['nullable', 'string', 'max:40'],
        ]) + $base;

        $user = User::create([
            'name' => $data['name'],
            'email' => $data['email'],
            'username' => $data['username'] ?? null,
            'mobile' => $data['mobile'] ?? null,
            'password' => Hash::make($data['password']),
            'status' => 'active',
            'created_by' => auth()->id(),
        ]);

        if (! empty($data['nid'])) {
            $user->nid = $data['nid']; // encrypted at rest + blind index
            $user->save();
        }

        $company->users()->syncWithoutDetaching([$user->id => ['is_default' => false]]);

        if (! empty($data['role'])) {
            app(PermissionRegistrar::class)->setPermissionsTeamId($company->id);
            $user->assignRole($data['role']);
        }

        return response()->json([
            'id' => $user->id, 'name' => $user->name, 'email' => $user->email,
            'username' => $user->username, 'status' => $user->status,
        ], 201);
    }
}
