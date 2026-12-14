import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Link } from 'react-router-dom'
import { Sales } from '../../shared/lib/resources'
import { Button, Field, PageHeader, inputClass } from '../../shared/ui/primitives'
import { apiError } from '../../shared/lib/errors'
import { money, monthRange } from '../../shared/lib/tax'

const label: Record<string, string> = {
  standard: 'Standard-rated supplies',
  zero_rated: 'Zero-rated supplies (export)',
  exempt: 'Exempted supplies',
}

/**
 * Mushak 9.1 period summary built from posted invoices, credit notes and debit
 * notes. Note-number mapping for the official form is in the note-wise report.
 */
export function VatReturnSummaryPage() {
  const [range, setRange] = useState(() => monthRange())
  const { data, isLoading, error } = useQuery({
    queryKey: ['vat-return-summary', range.from, range.to],
    queryFn: () => Sales.vatReturnSummary(range.from, range.to),
  })

  const row = (title: string, value?: string, sd?: string, vat?: string, strong = false) => (
    <tr className={strong ? 'font-semibold' : ''}>
      <td className="border border-slate-300 px-3 py-1.5">{title}</td>
      <td className="border border-slate-300 px-3 py-1.5 text-right">{value === undefined ? '' : money(value)}</td>
      <td className="border border-slate-300 px-3 py-1.5 text-right">{sd === undefined ? '' : money(sd)}</td>
      <td className="border border-slate-300 px-3 py-1.5 text-right">{vat === undefined ? '' : money(vat)}</td>
    </tr>
  )

  return (
    <div>
      <div className="print-hide">
        <PageHeader
          title="Mushak 9.1 — VAT Return Summary"
          subtitle="Output tax, credit notes, input tax and debit notes for the tax period, tied to the ledger"
          action={<Link className="text-sm font-medium text-brand hover:underline" to="/reports/view/vat-note-summary">Note-wise summary →</Link>}
        />
        <div className="mb-4 flex flex-wrap items-end gap-3">
          <Field label="From">
            <input className={inputClass} type="date" value={range.from} onChange={(e) => setRange((r) => ({ ...r, from: e.target.value }))} />
          </Field>
          <Field label="To">
            <input className={inputClass} type="date" value={range.to} onChange={(e) => setRange((r) => ({ ...r, to: e.target.value }))} />
          </Field>
          <Button variant="ghost" onClick={() => window.print()}>Print</Button>
          <Link
            className="rounded-lg bg-brand px-4 py-2 text-sm font-semibold text-white"
            to={`/print/mushak-9-1?from=${range.from}&to=${range.to}`}
            target="_blank"
          >
            Full Mushak 9.1 form
          </Link>
        </div>
      </div>

      {isLoading && <div className="text-sm text-muted">Loading…</div>}
      {error && <div className="text-sm text-rose-600">{apiError(error)}</div>}
      {data && (
        <div className="print-sheet rounded-xl border border-slate-200 bg-white p-5 text-sm">
          <div className="mb-3 text-center">
            <div className="font-semibold">Mushak 9.1 summary</div>
            <div className="text-muted">Tax period {data.period.from} to {data.period.to}</div>
          </div>
          <table className="w-full border-collapse">
            <thead>
              <tr className="bg-slate-50 text-left text-xs text-muted">
                <th className="border border-slate-300 px-3 py-1.5">Part</th>
                <th className="border border-slate-300 px-3 py-1.5 text-right">Value (Tk)</th>
                <th className="border border-slate-300 px-3 py-1.5 text-right">SD (Tk)</th>
                <th className="border border-slate-300 px-3 py-1.5 text-right">VAT (Tk)</th>
              </tr>
            </thead>
            <tbody>
              <tr><td className="bg-slate-50 px-3 py-1 text-xs font-semibold" colSpan={4}>Supplies — output tax</td></tr>
              {data.sales.length === 0 && row('No supplies in this period')}
              {data.sales.map((s) => row(label[s.treatment] ?? s.treatment, s.value, s.sd, s.vat))}
              {row('Less: credit notes (sales returns)', data.credit_notes.value, data.credit_notes.sd, data.credit_notes.vat)}
              {row('Net output tax', undefined, data.net.sd_payable, data.net.output_vat, true)}

              <tr><td className="bg-slate-50 px-3 py-1 text-xs font-semibold" colSpan={4}>Purchases — input tax</td></tr>
              {row('Purchases (rebatable input VAT)', data.purchases.value, undefined, data.purchases.input_vat)}
              {row('Less: debit notes (purchase returns)', data.debit_notes.value, undefined, data.debit_notes.vat)}
              {row('Net input tax', undefined, undefined, data.net.input_vat, true)}
              {row('Non-rebatable VAT (cost, not credited)', undefined, undefined, data.purchases.non_rebatable_vat)}

              <tr><td className="bg-slate-50 px-3 py-1 text-xs font-semibold" colSpan={4}>Payable</td></tr>
              {row('Supplementary duty payable', undefined, data.net.sd_payable, undefined, true)}
              {row('Net VAT payable (output − input)', undefined, undefined, data.net.vat_payable, true)}
            </tbody>
          </table>
          <p className="mt-3 text-xs text-muted">
            VDS deducted by buyers, treasury deposits and other adjustments are entered on the official return as applicable.
          </p>
        </div>
      )}
    </div>
  )
}
