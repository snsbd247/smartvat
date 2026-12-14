<?php

namespace App\Modules\Vat\Services;

use App\Modules\Vat\Models\VatRate;
use App\Shared\Support\Num;
use InvalidArgumentException;

/**
 * VAT and Supplementary Duty (SD) for invoice lines, Mushak 6.3 style:
 *   SD  = value × SD%
 *   VAT = (value + SD) × VAT%
 * A line may name a configured VAT rate by code (vat_rate_code, preferred) or give
 * the percentage directly (vat_rate). Every taxed line is also handed to the
 * Mushak 9.1 classifier, which maps it to a verified Note Number or flags it for
 * review — it never guesses.
 */
class InvoiceTax
{
    public function __construct(private VatClassifier $classifier) {}

    /**
     * Check that qty × unit_price agrees with line_total when both are given.
     */
    public function assertLineTotal(array $line): void
    {
        if (isset($line['qty'], $line['unit_price'], $line['line_total'])) {
            $expected = Num::mul((string) $line['qty'], (string) $line['unit_price']);
            $diff = Num::sub($expected, (string) $line['line_total']);
            if (Num::cmp(Num::isNegative($diff) ? Num::sub(0, $diff) : $diff, '0.01') > 0) {
                throw new InvalidArgumentException("Line total {$line['line_total']} does not equal qty × unit price ({$expected}).");
            }
        }
    }

    /** @return array{0:string,1:?string} [percentage, rate code] */
    public function vatRate(array $line): array
    {
        if (! empty($line['vat_rate_code'])) {
            $rate = VatRate::where('code', $line['vat_rate_code'])->first();
            if ($rate === null) {
                throw new InvalidArgumentException("Unknown VAT rate code '{$line['vat_rate_code']}'.");
            }

            return [Num::add((string) $rate->rate, 0), $rate->code];
        }

        $pct = Num::add((string) ($line['vat_rate'] ?? 0), 0);
        $this->assertPercent($pct, 'VAT', 100);
        // Name the matching configured rate when there is exactly one, for the classifier.
        $codes = VatRate::where('status', 'active')->get()->filter(fn ($r) => Num::eq((string) $r->rate, $pct));

        return [$pct, $codes->count() === 1 ? $codes->first()->code : null];
    }

    public function sdRate(array $line): string
    {
        $pct = Num::add((string) ($line['sd_rate'] ?? 0), 0);
        $this->assertPercent($pct, 'SD', 500);

        return $pct;
    }

    /** SD and VAT for a value (base currency). @return array{sd:string, vat:string} */
    public function compute(string $value, string $sdRate, string $vatRate): array
    {
        $sd = Num::div(Num::mul($value, $sdRate, 8), '100');
        $vat = Num::div(Num::mul(Num::add($value, $sd, 8), $vatRate, 8), '100');

        return ['sd' => $sd, 'vat' => $vat];
    }

    public function treatment(?string $given, bool $export, string $vatRate): string
    {
        if ($given) {
            return $given;
        }
        if ($export) {
            return 'zero_rated';
        }

        return Num::isZero($vatRate) ? 'exempt' : 'standard';
    }

    /** Record a Mushak 9.1 classification for one invoice line. */
    public function classify(string $transactionType, string $treatment, ?string $rateCode, string $date,
        string $taxable, string $vat, string $sourceType, int $sourceId, string $lineRef, string $sd = '0'): void
    {
        $this->classifier->classify([
            'transaction_type' => $transactionType,
            'tax_treatment' => $treatment,
            'vat_rate' => $rateCode,
            'date' => $date,
            'taxable_amount' => $taxable,
            'sd_amount' => $sd,
            'vat_amount' => $vat,
            'source_type' => $sourceType,
            'source_id' => $sourceId,
            'line_ref' => $lineRef,
        ]);
    }

    private function assertPercent(string $pct, string $label, int $max): void
    {
        if (Num::isNegative($pct) || Num::cmp($pct, $max) > 0) {
            throw new InvalidArgumentException("{$label} rate must be between 0 and {$max} percent.");
        }
    }
}
