<?php

namespace App\Shared\Mail;

use App\Modules\Settings\Models\Setting;
use Illuminate\Support\Facades\Config;

/**
 * Applies a company's saved SMTP settings (Settings "email" group) to the mail
 * config at runtime. When no host is configured the default mailer (log) is kept,
 * so the app never fails to "send" — it just logs until SMTP is provided.
 */
class MailConfigurator
{
    public static function apply(?int $companyId): void
    {
        if ($companyId === null) {
            return;
        }

        $setting = Setting::withoutGlobalScopes()
            ->where('company_id', $companyId)
            ->where('group', 'email')
            ->first();

        $payload = $setting?->payload ?? [];
        $host = $payload['host'] ?? null;

        if (empty($host)) {
            return; // keep the default (log) mailer
        }

        Config::set('mail.default', 'smtp');
        Config::set('mail.mailers.smtp.host', $host);
        Config::set('mail.mailers.smtp.port', (int) ($payload['port'] ?? 587));
        Config::set('mail.mailers.smtp.username', $payload['username'] ?? null);
        Config::set('mail.mailers.smtp.password', self::password($payload));
        $enc = $payload['encryption'] ?? 'tls';
        Config::set('mail.mailers.smtp.encryption', $enc === 'none' ? null : $enc);

        if (! empty($payload['from_address'])) {
            Config::set('mail.from.address', $payload['from_address']);
            Config::set('mail.from.name', $payload['from_name'] ?? config('app.name'));
        }
    }

    /** The SMTP password, decrypted (older rows may still hold it in plain text). */
    private static function password(array $payload): ?string
    {
        $value = $payload['password'] ?? null;
        if ($value === null || $value === '') {
            return null;
        }
        if (! empty($payload['password_encrypted'])) {
            try {
                return \Illuminate\Support\Facades\Crypt::decryptString($value);
            } catch (\Throwable) {
                return null;
            }
        }

        return $value;
    }
}
