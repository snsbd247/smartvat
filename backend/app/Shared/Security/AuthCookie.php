<?php

namespace App\Shared\Security;

use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Cookie;

/**
 * The browser SPA keeps its Sanctum token in an httpOnly cookie, never in
 * JavaScript-readable storage. SameSite=Strict plus the required
 * X-Requested-With header (see TokenFromCookie) block cross-site requests.
 */
class AuthCookie
{
    public const NAME = 'erp_token';

    public static function make(Request $request, string $token): Cookie
    {
        $minutes = (int) config('sanctum.expiration', 720) ?: 60 * 24 * 30;

        return Cookie::create(self::NAME, $token)
            ->withExpires(now()->addMinutes($minutes))
            ->withPath(self::path($request))
            ->withSecure($request->isSecure())
            ->withHttpOnly(true)
            ->withSameSite(Cookie::SAMESITE_STRICT)
            ->withRaw(false);
    }

    public static function forget(Request $request): Cookie
    {
        return Cookie::create(self::NAME, '')
            ->withExpires(1)
            ->withPath(self::path($request))
            ->withSecure($request->isSecure())
            ->withHttpOnly(true)
            ->withSameSite(Cookie::SAMESITE_STRICT);
    }

    private static function path(Request $request): string
    {
        $base = rtrim($request->getBaseUrl(), '/');

        return $base === '' ? '/' : $base;
    }
}
