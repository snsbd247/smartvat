import { useQuery } from '@tanstack/react-query'
import { useParams } from 'react-router-dom'
import { JobWork } from '../../shared/lib/resources'

const cell = 'border border-slate-400 px-1.5 py-1'
const TITLE = {
  receipt: 'Receipt of Customer Material (contract manufacturing)',
  consumption: 'Consumption of Customer Material (contract manufacturing)',
  output: 'Production Output from Customer Material (contract manufacturing)',
  delivery: 'Contractual Production Challan',
}

/**
 * Printable job work document (A4 portrait). A delivery back to the owner is the
 * Mushak-6.4 challan; the other movements print as internal custody records.
 */
export function JobWorkChallanPrintPage() {
  const { id = '' } = useParams()
  const { data, isLoading, isError } = useQuery({
    queryKey: ['jw-document', id],
    queryFn: () => JobWork.document(Number(id)),
    enabled: id !== '',
  })

  if (isLoading) return <div className="p-8 text-sm text-muted">Loading document…</div>
  if (isError || !data) return <div className="p-8 text-sm text-rose-600">Document not found.</div>

  const { document: d, seller } = data
  const isChallan = d.type === 'delivery'

  return (
    <div className="min-h-full bg-slate-100 py-6 print:bg-white print:py-0">
      <div className="print-hide mx-auto mb-4 flex max-w-[210mm] justify-end">
        <button className="rounded-lg bg-brand px-4 py-2 text-sm font-semibold text-white" onClick={() => window.print()}>Print</button>
      </div>
      <div className="print-sheet mx-auto max-w-[210mm] bg-white p-[12mm] text-[11px] leading-snug text-black shadow print:shadow-none">
        {isChallan && <div className="text-right font-semibold">Mushak-6.4</div>}
        <div className="text-center">
          {isChallan && <div>Government of the People&apos;s Republic of Bangladesh</div>}
          {isChallan && <div>National Board of Revenue</div>}
          <div className="mt-1 text-base font-bold">{TITLE[d.type]}</div>
        </div>

        <table className="mt-4 w-full border-collapse">
          <tbody>
            <tr>
              <td className={`${cell} w-1/2 align-top`}>
                <div className="font-semibold">Contract manufacturer</div>
                <div>{seller.name}</div>
                <div>{seller.address}</div>
                <div>BIN: {seller.bin ?? '—'}</div>
              </td>
              <td className={`${cell} align-top`}>
                <div className="font-semibold">Owner of the goods (customer)</div>
                <div>{d.customer.name}</div>
                <div>{d.customer.address}</div>
                <div>BIN: {d.customer.bin ?? '—'}</div>
              </td>
            </tr>
            <tr>
              <td className={cell}>Document no: <b>{d.doc_no}</b> &nbsp; Date: {d.date?.slice(0, 10)}</td>
              <td className={cell}>Job work order: {d.order.order_no}{d.customer_challan_no ? ` · Customer challan: ${d.customer_challan_no}` : ''}</td>
            </tr>
            <tr>
              <td className={cell} colSpan={2}>Vehicle: {d.vehicle_no ?? '—'}{d.note ? ` · Note: ${d.note}` : ''}</td>
            </tr>
          </tbody>
        </table>

        <table className="mt-4 w-full border-collapse">
          <thead>
            <tr className="bg-slate-50">
              <th className={`${cell} w-8`}>SL</th>
              <th className={cell}>Description of goods</th>
              <th className={`${cell} w-20`}>Unit</th>
              <th className={`${cell} w-24`}>{d.type === 'output' ? 'In / Out' : 'Direction'}</th>
              <th className={`${cell} w-24`}>Quantity</th>
            </tr>
          </thead>
          <tbody>
            {d.lines.map((l, i) => (
              <tr key={l.id}>
                <td className={`${cell} text-center`}>{i + 1}</td>
                <td className={cell}>{l.product.code} — {l.product.name}</td>
                <td className={`${cell} text-center`}>{l.product.base_uom ?? ''}</td>
                <td className={`${cell} text-center`}>{l.direction === 'in' ? 'Into custody' : 'Out of custody'}</td>
                <td className={`${cell} text-right tabular-nums`}>{l.qty}</td>
              </tr>
            ))}
          </tbody>
        </table>

        <p className="mt-3 text-[10px]">The goods listed are owned by the customer and held under contract manufacturing; they are not the stock of the contract manufacturer.</p>

        <div className="mt-12 grid grid-cols-2 gap-8 text-center">
          <div className="border-t border-slate-500 pt-1">Received by</div>
          <div className="border-t border-slate-500 pt-1">Authorised signature, name and designation</div>
        </div>
      </div>
    </div>
  )
}
