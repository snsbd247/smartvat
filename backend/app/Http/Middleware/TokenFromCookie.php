<?php

namespace App\Http\Middleware;

use App\Shared\Security\AuthCookie;
use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

/**
 * Turns the SPA's httpOnly auth cookie into a Bearer token for Sanctum.
 * The cookie is honoured only with the X-Requested-With: XMLHttpRequest
 * header, which a cross-site form or link cannot send (CSRF guard).
 * An explicit Authorization header always wins (API clients).
 */
class TokenFromCookie
{
    public function handle(Request $request, Closure $next): Response
    {
        $token = $request->cookies->get(AuthCookie::NAME);

        if (is_string($token) && $token !== ''
            && ! $request->headers->has('Authorization')
            && $request->headers->get('X-Requested-With') === 'XMLHttpRequest') {
            $request->headers->set('Authorization', 'Bearer '.$token);
        }

        return $next($request);
    }
}
