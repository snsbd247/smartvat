import { useQuery } from '@tanstack/react-query'
import { useParams } from 'react-router-dom'
import { Sales } from '../../shared/lib/resources'
import { money } from '../../shared/lib/tax'

const cell = 'border border-slate-400 px-1.5 py-1'

/**
 * Mushak 6.3 tax invoice, printable on A4 portrait. Rendered outside the app
 * shell so the print contains only the form.
 */
export function Mushak63PrintPage() {
  const { id = '' } = useParams()
  const { data, isLoading, isError } = useQuery({
    queryKey: ['sales-invoice', id],
    queryFn: () => Sales.invoiceDetail(Number(id)),
    enabled: id !== '',
  })

  if (isLoading) return <div className="p-8 text-sm text-muted">Loading invoice…</div>
  if (isError || !data) return <div className="p-8 text-sm text-rose-600">Invoice not found.</div>

  const { invoice, seller } = data
  const issued = new Date(invoice.created_at)

  return (
    <div className="min-h-full bg-slate-100 py-6 print:bg-white print:py-0">
      <div className="print-hide mx-auto mb-4 flex max-w-[210mm] justify-end gap-2">
        <button className="rounded-lg bg-brand px-4 py-2 text-sm font-semibold text-white" onClick={() => window.print()}>
          Print
        </button>
      </div>

      <div className="print-sheet mx-auto max-w-[210mm] bg-white p-[12mm] text-[11px] leading-snug text-black shadow print:shadow-none">
        <div className="text-right font-semibold">Mushak-6.3</div>
        <div className="text-center">
          <div>Government of the People&apos;s Republic of Bangladesh</div>
          <div>National Board of Revenue</div>
          <div className="mt-1 text-base font-bold">Tax Invoice</div>
          <div className="text-[10px]">[See clauses (c) and (f) of sub-rule (1) of rule 40]</div>
        </div>

        <div className="mt-3 space-y-0.5">
          <div>Name of registered person: <b>{seller.name}</b></div>
          <div>BIN of registered person: <b>{seller.bin ?? '—'}</b></div>
          <div>Address of invoice issuing location: {seller.address ?? '—'}</div>
        </div>

        <div className="mt-3 grid grid-cols-2 gap-4">
          <div className="space-y-0.5">
            <div>Name of buyer: <b>{invoice.customer.name}</b></div>
            <div>BIN of buyer: {invoice.customer.bin ?? invoice.customer.vat_reg_no ?? '—'}</div>
            <div>Delivery address: {invoice.customer.address ?? '—'}</div>
          </div>
          <div className="space-y-0.5 text-right">
            <div>Invoice no.: <b>{invoice.inv_no}</b></div>
            <div>Date of issue: {String(invoice.date).slice(0, 10)}</div>
            <div>Time of issue: {issued.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}</div>
            {invoice.kind === 'export' && <div>Currency: {invoice.currency} @ {invoice.exchange_rate}</div>}
          </div>
        </div>

        <table className="mt-3 w-full border-collapse">
          <thead>
            <tr className="bg-slate-100 text-center">
              <th className={cell}>SL</th>
              <th className={cell}>Description of goods / services</th>
              <th className={cell}>Unit</th>
              <th className={cell}>Quantity</th>
              <th className={cell}>Unit price (Tk)</th>
              <th className={cell}>Total price (Tk)</th>
              <th className={cell}>SD rate</th>
              <th className={cell}>SD (Tk)</th>
              <th className={cell}>VAT rate</th>
              <th className={cell}>VAT (Tk)</th>
              <th className={cell}>Total incl. all duties and taxes (Tk)</th>
            </tr>
          </thead>
          <tbody>
            {invoice.lines.map((l, i) => {
              const rate = Number(invoice.exchange_rate || 1)
              const value = Number(l.line_total) * rate
              return (
                <tr key={l.id}>
                  <td className={`${cell} text-center`}>{i + 1}</td>
                  <td className={cell}>{l.product?.name ?? l.description}</td>
                  <td className={`${cell} text-center`}>{l.product?.base_uom ?? ''}</td>
                  <td className={`${cell} text-right`}>{Number(l.qty).toLocaleString('en-US')}</td>
                  <td className={`${cell} text-right`}>{money(Number(l.unit_price) * rate)}</td>
                  <td className={`${cell} text-right`}>{money(value)}</td>
                  <td className={`${cell} text-right`}>{Number(l.sd_rate)}%</td>
                  <td className={`${cell} text-right`}>{money(l.sd_amount)}</td>
                  <td className={`${cell} text-right`}>{Number(l.vat_rate)}%</td>
                  <td className={`${cell} text-right`}>{money(l.vat_amount)}</td>
                  <td className={`${cell} text-right`}>{money(value + Number(l.sd_amount) + Number(l.vat_amount))}</td>
                </tr>
              )
            })}
            <tr className="font-semibold">
              <td className={cell} colSpan={5}>Total</td>
              <td className={`${cell} text-right`}>{money(invoice.subtotal)}</td>
              <td className={cell} />
              <td className={`${cell} text-right`}>{money(invoice.sd_total)}</td>
              <td className={cell} />
              <td className={`${cell} text-right`}>{money(invoice.vat_total)}</td>
              <td className={`${cell} text-right`}>{money(invoice.total)}</td>
            </tr>
          </tbody>
        </table>

        <div className="mt-16 grid grid-cols-2">
          <div />
          <div className="border-t border-black pt-1 text-center">
            Name, designation and signature of the authorised person
          </div>
        </div>
      </div>
    </div>
  )
}
