<?php

namespace App\Shared\Support;

/**
 * Precise fixed-point decimal arithmetic (bcmath) for money and quantities.
 * All ERP monetary/quantity math goes through here to avoid binary float drift.
 * Default working scale is 4 decimal places.
 */
class Num
{
    public const SCALE = 4;

    public static function add(string|float|int $a, string|float|int $b, int $scale = self::SCALE): string
    {
        return bcadd(self::s($a), self::s($b), $scale);
    }

    public static function sub(string|float|int $a, string|float|int $b, int $scale = self::SCALE): string
    {
        return bcsub(self::s($a), self::s($b), $scale);
    }

    public static function mul(string|float|int $a, string|float|int $b, int $scale = self::SCALE): string
    {
        // Work at extra precision, then round half-up (bcmath alone truncates, which
        // biases every amount down and leaves residues such as 99.9999 for 100).
        return self::round(bcmul(self::s($a), self::s($b), $scale + 6), $scale);
    }

    public static function div(string|float|int $a, string|float|int $b, int $scale = self::SCALE): string
    {
        if (self::isZero($b)) {
            return self::zero($scale);
        }

        return self::round(bcdiv(self::s($a), self::s($b), $scale + 6), $scale);
    }

    /** -1 if a<b, 0 if equal, 1 if a>b (at the given scale). */
    public static function cmp(string|float|int $a, string|float|int $b, int $scale = self::SCALE): int
    {
        return bccomp(self::s($a), self::s($b), $scale);
    }

    public static function eq(string|float|int $a, string|float|int $b, int $scale = self::SCALE): bool
    {
        return self::cmp($a, $b, $scale) === 0;
    }

    public static function isZero(string|float|int $a, int $scale = self::SCALE): bool
    {
        return self::cmp($a, 0, $scale) === 0;
    }

    public static function isNegative(string|float|int $a, int $scale = self::SCALE): bool
    {
        return self::cmp($a, 0, $scale) < 0;
    }

    public static function zero(int $scale = self::SCALE): string
    {
        return number_format(0, $scale, '.', '');
    }

    /** Round half away from zero to the given scale. */
    public static function round(string|float|int $a, int $scale = self::SCALE): string
    {
        $v = self::s($a);
        $half = '0.'.str_repeat('0', $scale).'5';

        return bccomp($v, '0', $scale + 6) < 0
            ? bcsub($v, $half, $scale)
            : bcadd($v, $half, $scale);
    }

    private static function s(string|float|int $v): string
    {
        return is_float($v) ? number_format($v, 8, '.', '') : (string) $v;
    }
}
