<?php

namespace App\Modules\Settings\Http\Controllers;

use App\Http\Controllers\Controller;
use App\Modules\Settings\Models\Setting;
use App\Shared\Tenancy\CurrentCompany;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Crypt;

/**
 * Generic per-company settings store. Each "group" (general, numbering, email,
 * notifications, audit-policy, master.uom, master.currencies, …) holds one JSON
 * payload. Reading is open to any authenticated user of the company; writing
 * requires the company-configuration gate.
 *
 * Secret groups (email = SMTP) can only be read with the configuration gate, the
 * password is stored encrypted and is never returned (only `password_set`).
 */
class SettingController extends Controller
{
    /** Groups that hold credentials: read needs configure-company. */
    private const SECRET_GROUPS = ['email'];

    /** Payload keys stored encrypted and never returned. */
    private const SECRET_KEYS = ['password'];

    private const GROUPS = [
        'general', 'numbering', 'notifications', 'email', 'audit-policy',
        'workflows', 'vat-versions',
        'master.uom', 'master.currencies', 'master.machines',
    ];

    public function show(string $group, CurrentCompany $current): JsonResponse
    {
        abort_unless(in_array($group, self::GROUPS, true), 404);
        $secret = in_array($group, self::SECRET_GROUPS, true);
        if ($secret) {
            $this->authorize('configure-company');
        }

        $payload = Setting::where('group', $group)->first()?->payload ?? [];
        if ($secret) {
            $payload = $this->masked($payload);
        }

        return response()->json(['group' => $group, 'payload' => $payload === [] ? (object) [] : $payload]);
    }

    public function update(string $group, Request $request, CurrentCompany $current): JsonResponse
    {
        abort_unless(in_array($group, self::GROUPS, true), 404);
        $this->authorize('configure-company');

        $payload = $request->validate(['payload' => ['required', 'array']])['payload'];
        $secret = in_array($group, self::SECRET_GROUPS, true);

        if ($secret) {
            $existing = Setting::where('group', $group)->first()?->payload ?? [];
            foreach (self::SECRET_KEYS as $key) {
                unset($payload[$key.'_set'], $payload[$key.'_encrypted']);
                if (isset($payload[$key]) && $payload[$key] !== '') {
                    $payload[$key] = Crypt::encryptString((string) $payload[$key]);
                    $payload[$key.'_encrypted'] = true;
                } elseif (! empty($existing[$key])) {
                    // Left blank: keep the stored secret.
                    $payload[$key] = $existing[$key];
                    $payload[$key.'_encrypted'] = $existing[$key.'_encrypted'] ?? false;
                } else {
                    unset($payload[$key]);
                }
            }
        }

        $setting = Setting::updateOrCreate(
            ['company_id' => $current->idOrFail(), 'group' => $group],
            ['payload' => $payload],
        );

        $out = $setting->payload;
        if ($secret) {
            $out = $this->masked($out);
        }

        return response()->json(['group' => $group, 'payload' => $out]);
    }

    /** Remove secret values, report only whether each one is set. */
    private function masked(array $payload): array
    {
        foreach (self::SECRET_KEYS as $key) {
            $payload[$key.'_set'] = ! empty($payload[$key]);
            unset($payload[$key], $payload[$key.'_encrypted']);
        }

        return $payload;
    }
}
