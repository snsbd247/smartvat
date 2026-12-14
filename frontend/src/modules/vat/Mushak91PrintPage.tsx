import { useQuery } from '@tanstack/react-query'
import { useSearchParams } from 'react-router-dom'
import { Vat } from '../../shared/lib/resources'
import { money, monthRange } from '../../shared/lib/tax'

const cell = 'border border-slate-400 px-1.5 py-1'
const num = `${cell} text-right tabular-nums`

/**
 * Full Mushak 9.1 VAT return, printable on A4 portrait. Parts, note numbers and
 * titles come from the company's note master, which a VAT practitioner enters
 * and verifies; the page only lays out what is configured.
 */
export function Mushak91PrintPage() {
  const [params] = useSearchParams()
  const fallback = monthRange()
  const from = params.get('from') ?? fallback.from
  const to = params.get('to') ?? fallback.to
  const { data, isLoading, isError } = useQuery({
    queryKey: ['vat-return-form', from, to],
    queryFn: () => Vat.returnForm(from, to),
  })

  if (isLoading) return <div className="p-8 text-sm text-muted">Loading return…</div>
  if (isError || !data) return <div className="p-8 text-sm text-rose-600">Could not load the return.</div>

  const draft = data.status !== 'ready'

  return (
    <div className="min-h-full bg-slate-100 py-6 print:bg-white print:py-0">
      <div className="print-hide mx-auto mb-4 flex max-w-[210mm] items-center justify-between gap-2">
        <div className="text-sm text-muted">Tax period {from} to {to}</div>
        <button className="rounded-lg bg-brand px-4 py-2 text-sm font-semibold text-white" onClick={() => window.print()}>
          Print
        </button>
      </div>

      <div className="print-sheet relative mx-auto max-w-[210mm] bg-white p-[12mm] text-[11px] leading-snug text-black shadow print:shadow-none">
        {draft && (
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center text-[64px] font-bold text-slate-200 [transform:rotate(-30deg)]">
            DRAFT
          </div>
        )}
        <div className="relative">
          <div className="text-right font-semibold">Mushak-9.1</div>
          <div className="text-center">
            <div>Government of the People&apos;s Republic of Bangladesh</div>
            <div>National Board of Revenue</div>
            <div className="mt-1 text-base font-bold">VAT Return</div>
          </div>

          {draft && (
            <div className="mt-3 rounded border border-amber-400 bg-amber-50 p-2 text-amber-800" role="alert">
              <div className="font-semibold">Draft — not ready to submit</div>
              <ul className="ml-4 list-disc">
                {data.issues.map((i) => <li key={i}>{i}</li>)}
              </ul>
            </div>
          )}

          <table className="mt-3 w-full border-collapse">
            <tbody>
              <tr><td className={`${cell} w-1/3 font-semibold`}>Taxpayer name</td><td className={cell}>{data.taxpayer.name ?? ''}</td></tr>
              <tr><td className={`${cell} font-semibold`}>BIN</td><td className={cell}>{data.taxpayer.bin ?? ''}</td></tr>
              <tr><td className={`${cell} font-semibold`}>Address</td><td className={cell}>{data.taxpayer.address ?? ''}</td></tr>
              <tr><td className={`${cell} font-semibold`}>Tax period</td><td className={cell}>{data.period.from} to {data.period.to}</td></tr>
            </tbody>
          </table>

          {data.parts.length === 0 && (
            <div className="mt-4 text-center text-muted">No note numbers are configured. Add them under VAT &amp; Mushak → Mushak Form Catalogue.</div>
          )}

          {data.parts.map((p) => (
            <table key={p.part} className="mt-4 w-full border-collapse">
              <thead>
                <tr><th colSpan={6} className={`${cell} bg-slate-100 text-left`}>{p.part}</th></tr>
                <tr className="bg-slate-50">
                  <th className={`${cell} w-16`}>Note</th>
                  <th className={cell}>Description</th>
                  <th className={`${cell} w-14`}>Subform</th>
                  <th className={`${cell} w-24`}>Value (Tk)</th>
                  <th className={`${cell} w-20`}>SD (Tk)</th>
                  <th className={`${cell} w-24`}>VAT (Tk)</th>
                </tr>
              </thead>
              <tbody>
                {p.notes.map((n) => (
                  <tr key={n.id}>
                    <td className={`${cell} text-center`}>{n.code}</td>
                    <td className={cell}>
                      {n.title}
                      {!n.verified && <span className="ml-1 text-[9px] font-semibold text-amber-700">(not verified)</span>}
                    </td>
                    <td className={`${cell} text-center`}>{n.subform ?? ''}</td>
                    <td className={num}>{money(n.value)}</td>
                    <td className={num}>{money(n.sd)}</td>
                    <td className={num}>{money(n.vat)}</td>
                  </tr>
                ))}
                <tr className="font-semibold">
                  <td className={cell} colSpan={3}>Total — {p.part}</td>
                  <td className={num}>{money(p.totals.value)}</td>
                  <td className={num}>{money(p.totals.sd)}</td>
                  <td className={num}>{money(p.totals.vat)}</td>
                </tr>
              </tbody>
            </table>
          ))}

          {data.review_required.count > 0 && (
            <table className="mt-4 w-full border-collapse">
              <tbody>
                <tr className="text-amber-800">
                  <td className={cell}>Not yet classified to a verified note ({data.review_required.count} line(s))</td>
                  <td className={`${num} w-24`}>{money(data.review_required.value)}</td>
                  <td className={`${num} w-20`}>{money(data.review_required.sd)}</td>
                  <td className={`${num} w-24`}>{money(data.review_required.vat)}</td>
                </tr>
              </tbody>
            </table>
          )}

          <table className="mt-4 w-full border-collapse">
            <thead>
              <tr><th colSpan={2} className={`${cell} bg-slate-100 text-left`}>Net tax per the ledger</th></tr>
            </thead>
            <tbody>
              <tr><td className={cell}>Output VAT (after credit notes)</td><td className={`${num} w-32`}>{money(data.ledger.output_vat)}</td></tr>
              <tr><td className={cell}>Input VAT credit (after debit notes)</td><td className={num}>{money(data.ledger.input_vat)}</td></tr>
              <tr className="font-semibold"><td className={cell}>Net VAT payable</td><td className={num}>{money(data.ledger.vat_payable)}</td></tr>
              <tr className="font-semibold"><td className={cell}>SD payable</td><td className={num}>{money(data.ledger.sd_payable)}</td></tr>
            </tbody>
          </table>

          <div className="mt-10 grid grid-cols-2 gap-8 text-center">
            <div className="border-t border-slate-500 pt-1">Prepared by</div>
            <div className="border-t border-slate-500 pt-1">Authorised signature, name and designation</div>
          </div>
        </div>
      </div>
    </div>
  )
}
