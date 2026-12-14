<?php

namespace App\Shared\Security;

/**
 * Maker-checker: the user who created a statutory record (VAT note mapping, VDS
 * rule, price declaration) may not approve it. A super-admin may override, so a
 * one-person company is never locked out.
 */
class MakerChecker
{
    public static function assertDifferentApprover(?int $createdBy): void
    {
        $user = auth()->user();
        if ($createdBy !== null && $user !== null && $createdBy === (int) $user->id && ! $user->hasRole('super-admin')) {
            abort(422, 'This record must be approved by a different user than the one who created it.');
        }
    }
}
