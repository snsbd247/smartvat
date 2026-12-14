import { Fragment, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Link, useParams } from 'react-router-dom'
import { ChevronDown, ChevronRight } from 'lucide-react'
import { Field, PageHeader, inputClass } from '../../shared/ui/primitives'
import { apiError } from '../../shared/lib/errors'
import { Profiles, type ProfileDoc, type ProfileLine } from '../../shared/lib/resources'
import { money } from '../../shared/lib/tax'

type Kind = 'customer' | 'supplier'
type Col = { key: string; label: string; money?: boolean }
type Tab = { key: string; label: string; cols: Col[]; lineCols?: Col[]; print?: (d: ProfileDoc) => string }

const qtyCol: Col = { key: 'qty', label: 'Qty' }
const productCol: Col = { key: 'product', label: 'Product' }

const TABS: Record<Kind, Tab[]> = {
  customer: [
    {
      key: 'sales_invoices', label: 'Sales Invoices',
      cols: [{ key: 'number', label: 'Invoice' }, { key: 'date', label: 'Date' }, { key: 'kind', label: 'Kind' }, { key: 'status', label: 'Status' },
        { key: 'subtotal', label: 'Value', money: true }, { key: 'sd', label: 'SD', money: true }, { key: 'vat', label: 'VAT', money: true }, { key: 'total', label: 'Total', money: true }],
      lineCols: [productCol, qtyCol, { key: 'unit_price', label: 'Price', money: true }, { key: 'line_total', label: 'Value', money: true },
        { key: 'sd_amount', label: 'SD', money: true }, { key: 'vat_amount', label: 'VAT', money: true }],
      print: (d) => `/print/mushak-6-3/${d.id}`,
    },
    {
      key: 'delivery_challans', label: 'Delivery Challans',
      cols: [{ key: 'number', label: 'Challan' }, { key: 'date', label: 'Date' }, { key: 'invoice_no', label: 'Against invoice' }, { key: 'reference', label: 'Reference' }, { key: 'status', label: 'Status' }],
      lineCols: [productCol, qtyCol],
    },
    {
      key: 'sales_orders', label: 'Sales Orders',
      cols: [{ key: 'number', label: 'Order' }, { key: 'date', label: 'Date' }, { key: 'kind', label: 'Kind' }, { key: 'status', label: 'Status' }, { key: 'total', label: 'Total', money: true }],
      lineCols: [productCol, qtyCol, { key: 'unit_price', label: 'Price', money: true }, { key: 'line_total', label: 'Value', money: true }],
    },
    {
      key: 'sales_returns', label: 'Returns / Credit Notes',
      cols: [{ key: 'number', label: 'Return' }, { key: 'date', label: 'Date' }, { key: 'invoice_no', label: 'Against invoice' }, { key: 'status', label: 'Status' }, { key: 'amount', label: 'Amount', money: true }],
      lineCols: [productCol, qtyCol, { key: 'unit_price', label: 'Price', money: true }, { key: 'line_total', label: 'Value', money: true }],
    },
    {
      key: 'receipts', label: 'Receipts',
      cols: [{ key: 'number', label: 'Receipt' }, { key: 'date', label: 'Date' }, { key: 'currency', label: 'Currency' }, { key: 'reference', label: 'Reference' }, { key: 'amount', label: 'Amount', money: true }],
    },
    {
      key: 'job_work_orders', label: 'Job Work Orders',
      cols: [{ key: 'number', label: 'Order' }, { key: 'product', label: 'Product' }, { key: 'planned_qty', label: 'Planned qty' }, { key: 'status', label: 'Status' }],
    },
    {
      key: 'processing_invoices', label: 'Processing Invoices',
      cols: [{ key: 'number', label: 'Invoice' }, { key: 'date', label: 'Date' }, { key: 'qty', label: 'Qty' }, { key: 'rate', label: 'Rate', money: true }, { key: 'amount', label: 'Amount', money: true }],
    },
  ],
  supplier: [
    {
      key: 'purchase_challans', label: 'Purchase Challans',
      cols: [{ key: 'challan_no', label: 'Supplier challan' }, { key: 'challan_date', label: 'Challan date' }, { key: 'number', label: 'GRN' }, { key: 'date', label: 'Received' },
        { key: 'po_no', label: 'PO' }, { key: 'value', label: 'Value', money: true }],
      lineCols: [productCol, qtyCol, { key: 'unit_cost', label: 'Unit cost', money: true }, { key: 'line_value', label: 'Value', money: true }],
    },
    {
      key: 'purchase_invoices', label: 'Purchase Invoices',
      cols: [{ key: 'number', label: 'Invoice' }, { key: 'date', label: 'Date' }, { key: 'supplier_invoice_no', label: 'Supplier bill' }, { key: 'grn_no', label: 'GRN' },
        { key: 'type', label: 'Type' }, { key: 'subtotal', label: 'Value', money: true }, { key: 'vat', label: 'VAT', money: true }, { key: 'total', label: 'Total', money: true }],
      lineCols: [productCol, qtyCol, { key: 'unit_price', label: 'Price', money: true }, { key: 'line_total', label: 'Value', money: true }, { key: 'vat_amount', label: 'VAT', money: true }],
    },
    {
      key: 'goods_receipts', label: 'GRN',
      cols: [{ key: 'number', label: 'GRN' }, { key: 'date', label: 'Date' }, { key: 'po_no', label: 'PO' }, { key: 'challan_no', label: 'Supplier challan' },
        { key: 'reference', label: 'Reference' }, { key: 'value', label: 'Value', money: true }],
      lineCols: [productCol, qtyCol, { key: 'unit_cost', label: 'Unit cost', money: true }, { key: 'line_value', label: 'Value', money: true }],
    },
    {
      key: 'purchase_orders', label: 'Purchase Orders',
      cols: [{ key: 'number', label: 'PO' }, { key: 'date', label: 'Date' }, { key: 'status', label: 'Status' }, { key: 'reference', label: 'Reference' }, { key: 'total', label: 'Total', money: true }],
      lineCols: [productCol, qtyCol, { key: 'unit_price', label: 'Price', money: true }, { key: 'line_total', label: 'Value', money: true }],
    },
    {
      key: 'purchase_returns', label: 'Returns / Debit Notes',
      cols: [{ key: 'number', label: 'Return' }, { key: 'date', label: 'Date' }, { key: 'status', label: 'Status' }, { key: 'amount', label: 'Amount', money: true }],
      lineCols: [productCol, qtyCol, { key: 'unit_price', label: 'Price', money: true }, { key: 'line_total', label: 'Value', money: true }],
    },
    {
      key: 'payments', label: 'Payments',
      cols: [{ key: 'number', label: 'Payment' }, { key: 'date', label: 'Date' }, { key: 'reference', label: 'Reference' }, { key: 'amount', label: 'Amount', money: true }],
    },
  ],
}

const SUMMARY: Record<Kind, [string, string][]> = {
  customer: [['outstanding', 'Outstanding'], ['invoiced', 'Invoiced'], ['returned', 'Returned'], ['received', 'Received'], ['processing_billed', 'Processing billed']],
  supplier: [['outstanding', 'Outstanding'], ['invoiced', 'Invoiced'], ['received_value', 'Goods received'], ['returned', 'Returned'], ['paid', 'Paid']],
}

const show = (v: unknown, isMoney?: boolean) => (v === null || v === undefined || v === '' ? '—' : isMoney ? money(String(v)) : String(v))
const th = 'px-3 py-2 text-left text-xs font-semibold uppercase tracking-wide text-muted'
const td = 'px-3 py-2'

/** Customer or supplier profile: details, balances and every document raised for them. */
export function PartyProfilePage({ kind }: { kind: Kind }) {
  const { id = '' } = useParams()
  const [range, setRange] = useState({ from: '', to: '' })
  const [tab, setTab] = useState(TABS[kind][0].key)
  const [openRow, setOpenRow] = useState<number | null>(null)
  const { data, isLoading, error } = useQuery({
    queryKey: ['party-profile', kind, id, range.from, range.to],
    queryFn: () => (kind === 'customer' ? Profiles.customer : Profiles.supplier)(Number(id), range.from, range.to),
    enabled: id !== '',
  })

  const back = kind === 'customer' ? '/master-data/customers' : '/master-data/suppliers'
  if (isLoading) return <div className="text-sm text-muted">Loading profile…</div>
  if (error || !data) return <div className="text-sm text-rose-600">{error ? apiError(error) : 'Not found.'}</div>

  const p = data.party
  const current = TABS[kind].find((t) => t.key === tab) ?? TABS[kind][0]
  const rows = (data[current.key] as ProfileDoc[] | undefined) ?? []
  const colCount = current.cols.length + (current.lineCols ? 1 : 0) + (current.print ? 1 : 0)

  return (
    <div>
      <PageHeader
        title={String(p.name ?? '')}
        subtitle={`${kind === 'customer' ? 'Customer' : 'Supplier'} ${p.code ?? ''}`}
        action={<Link className="text-sm font-medium text-brand hover:underline" to={back}>← All {kind}s</Link>}
      />

      <div className="mb-4 grid gap-4 lg:grid-cols-3">
        <div className="rounded-xl border border-slate-200 bg-white p-4 text-sm">
          {[['Contact', p.contact_person], ['Phone', p.phone], ['Email', p.email], ['Address', p.address], ['BIN', p.bin], ['VAT reg. no', p.vat_reg_no], ['Status', p.status]].map(([k, v]) => (
            <div key={String(k)} className="flex justify-between gap-3 py-0.5">
              <span className="text-muted">{k}</span>
              <span className="text-right text-ink">{show(v)}</span>
            </div>
          ))}
        </div>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:col-span-2">
          {SUMMARY[kind].map(([k, label]) => (
            <div key={k} className="rounded-xl border border-slate-200 bg-white p-4">
              <div className="text-xs text-muted">{label}</div>
              <div className="mt-1 text-lg font-semibold text-ink">{money(data.summary[k] ?? '0')}</div>
            </div>
          ))}
        </div>
      </div>

      <div className="mb-3 flex flex-wrap items-end gap-3">
        <Field label="From">
          <input className={inputClass} type="date" value={range.from} onChange={(e) => setRange((r) => ({ ...r, from: e.target.value }))} />
        </Field>
        <Field label="To">
          <input className={inputClass} type="date" value={range.to} onChange={(e) => setRange((r) => ({ ...r, to: e.target.value }))} />
        </Field>
      </div>

      <div className="mb-3 flex flex-wrap gap-1 border-b border-slate-200" role="tablist">
        {TABS[kind].map((t) => (
          <button
            key={t.key}
            role="tab"
            aria-selected={t.key === current.key}
            className={`-mb-px border-b-2 px-3 py-2 text-sm font-medium ${t.key === current.key ? 'border-brand text-brand' : 'border-transparent text-muted hover:text-ink'}`}
            onClick={() => { setTab(t.key); setOpenRow(null) }}
          >
            {t.label} <span className="ml-1 rounded-full bg-slate-100 px-1.5 text-xs">{data.summary.counts[t.key] ?? 0}</span>
          </button>
        ))}
      </div>

      <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
        <table className="w-full text-sm">
          <thead className="bg-slate-50">
            <tr>
              {current.lineCols && <th className={th} />}
              {current.cols.map((c) => <th key={c.key} className={`${th} ${c.money ? 'text-right' : ''}`}>{c.label}</th>)}
              {current.print && <th className={th} />}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {rows.map((d) => (
              <Fragment key={d.id}>
                <tr className="text-ink">
                  {current.lineCols && (
                    <td className={td}>
                      <button aria-label="Show lines" onClick={() => setOpenRow(openRow === d.id ? null : d.id)} className="text-muted hover:text-ink">
                        {openRow === d.id ? <ChevronDown size={16} /> : <ChevronRight size={16} />}
                      </button>
                    </td>
                  )}
                  {current.cols.map((c) => <td key={c.key} className={`${td} ${c.money ? 'text-right tabular-nums' : ''}`}>{show(d[c.key], c.money)}</td>)}
                  {current.print && (
                    <td className={td}>
                      <Link className="text-brand hover:underline" to={current.print(d)} target="_blank">Print</Link>
                    </td>
                  )}
                </tr>
                {current.lineCols && openRow === d.id && (
                  <tr>
                    <td colSpan={colCount} className="bg-slate-50 px-6 py-2">
                      <table className="w-full text-xs">
                        <thead>
                          <tr>{current.lineCols.map((c) => <th key={c.key} className={`py-1 text-left font-semibold text-muted ${c.money ? 'text-right' : ''}`}>{c.label}</th>)}</tr>
                        </thead>
                        <tbody>
                          {(d.lines ?? []).map((l: ProfileLine, i: number) => (
                            <tr key={i}>
                              {current.lineCols!.map((c) => <td key={c.key} className={`py-1 ${c.money ? 'text-right tabular-nums' : ''}`}>{show(l[c.key], c.money)}</td>)}
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </td>
                  </tr>
                )}
              </Fragment>
            ))}
            {rows.length === 0 && (
              <tr><td colSpan={colCount} className="px-4 py-8 text-center text-muted">Nothing here yet.</td></tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  )
}
