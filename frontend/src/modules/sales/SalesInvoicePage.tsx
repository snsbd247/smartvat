import { type FormEvent, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Plus, Trash2 } from 'lucide-react'
import { Banner, Button, Field, PageHeader, inputClass } from '../../shared/ui/primitives'
import { apiError } from '../../shared/lib/errors'
import { Link } from 'react-router-dom'
import { Customers, PriceDeclarations, Products, Sales } from '../../shared/lib/resources'
import { lineTax, money } from '../../shared/lib/tax'

interface Line {
  product_id: string
  qty: string
  unit_price: string
  sd_rate: string
  vat_rate: string
}

const blank = (): Line => ({ product_id: '', qty: '', unit_price: '', sd_rate: '0', vat_rate: '15' })
const taxOf = (l: Line) => lineTax(Number(l.qty || 0) * Number(l.unit_price || 0), Number(l.sd_rate || 0), Number(l.vat_rate || 0))

export function SalesInvoicePage() {
  const qc = useQueryClient()
  const { data: customers } = useQuery({ queryKey: ['customers'], queryFn: Customers.list })
  const { data: products } = useQuery({ queryKey: ['products'], queryFn: Products.list })
  const { data: declared = {} } = useQuery({ queryKey: ['declared-prices'], queryFn: PriceDeclarations.currentMap })

  const [customer, setCustomer] = useState('')
  const [lines, setLines] = useState<Line[]>([blank()])
  const [msg, setMsg] = useState<{ kind: 'error' | 'success'; text: string } | null>(null)
  const [posted, setPosted] = useState<{ id: number; inv_no: string } | null>(null)

  const value = lines.reduce((s, l) => s + Number(l.qty || 0) * Number(l.unit_price || 0), 0)
  const sdTotal = lines.reduce((s, l) => s + taxOf(l).sd, 0)
  const vatTotal = lines.reduce((s, l) => s + taxOf(l).vat, 0)
  const total = value + sdTotal + vatTotal
  const belowDeclared = lines.filter((l) => {
    const d = declared[Number(l.product_id)]
    return d != null && l.unit_price !== '' && Number(l.unit_price) < d
  })

  const mutation = useMutation({
    mutationFn: () =>
      Sales.invoice({
        customer_id: Number(customer),
        lines: lines.map((l) => ({
          product_id: Number(l.product_id),
          qty: Number(l.qty),
          unit_price: Number(l.unit_price),
          line_total: Number(l.qty) * Number(l.unit_price),
          sd_rate: Number(l.sd_rate || 0),
          vat_rate: Number(l.vat_rate || 0),
        })),
      }),
    onSuccess: (res: unknown) => {
      const inv = res as { id: number; inv_no: string }
      setMsg({ kind: 'success', text: `Sales invoice ${inv.inv_no} posted — AR, revenue, SD and output VAT updated.` })
      setPosted(inv)
      setLines([blank()])
      qc.invalidateQueries({ queryKey: ['dashboard'] })
    },
    onError: (e) => setMsg({ kind: 'error', text: apiError(e) }),
  })

  function submit(e: FormEvent) {
    e.preventDefault()
    setMsg(null)
    setPosted(null)
    mutation.mutate()
  }

  const setLine = (i: number, k: keyof Line, v: string) =>
    setLines((s) => s.map((l, idx) => (idx === i ? { ...l, [k]: v } : l)))

  return (
    <div>
      <PageHeader
        title="Sales Invoice"
        subtitle="Local sale (Mushak 6.3) — posts Dr AR / Cr Revenue, SD payable and output VAT (deliver separately for stock-out)"
        action={<Link className="text-sm font-medium text-brand hover:underline" to="/sales/invoices">All invoices →</Link>}
      />
      {msg && <Banner kind={msg.kind}>{msg.text}</Banner>}
      {posted && (
        <div className="mb-4">
          <Link className="text-sm font-semibold text-brand hover:underline" to={`/print/mushak-6-3/${posted.id}`} target="_blank">
            Print Mushak 6.3 tax invoice {posted.inv_no}
          </Link>
        </div>
      )}

      <form onSubmit={submit} className="space-y-5 rounded-xl border border-slate-200 bg-white p-5">
        <Field label="Customer">
          <select className={`${inputClass} sm:max-w-sm`} value={customer} onChange={(e) => setCustomer(e.target.value)} required>
            <option value="">Select customer…</option>
            {customers?.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
        </Field>

        <div className="space-y-2">
          <div className="grid grid-cols-12 gap-2 text-xs font-medium text-muted">
            <span className="col-span-4">Product</span>
            <span className="col-span-1">Qty</span>
            <span className="col-span-2">Unit price</span>
            <span className="col-span-1">SD %</span>
            <span className="col-span-1">VAT %</span>
            <span className="col-span-2 text-right">Value / taxes</span>
          </div>
          {lines.map((l, i) => {
            const decl = declared[Number(l.product_id)]
            const below = decl != null && l.unit_price !== '' && Number(l.unit_price) < decl
            return (
            <div key={i}>
              <div className="grid grid-cols-12 items-center gap-2">
                <select className={`${inputClass} col-span-4`} value={l.product_id}
                  onChange={(e) => setLine(i, 'product_id', e.target.value)} required>
                  <option value="">Product…</option>
                  {products?.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
                </select>
                <input className={`${inputClass} col-span-1`} placeholder="Qty" type="number" step="any"
                  value={l.qty} onChange={(e) => setLine(i, 'qty', e.target.value)} required />
                <input className={`${inputClass} col-span-2 ${below ? 'border-rose-400 focus:border-rose-400 focus:ring-rose-200' : ''}`} placeholder="Price" type="number" step="any"
                  value={l.unit_price} onChange={(e) => setLine(i, 'unit_price', e.target.value)} required />
                <input className={`${inputClass} col-span-1`} placeholder="SD %" type="number" step="any" min="0" max="500"
                  value={l.sd_rate} onChange={(e) => setLine(i, 'sd_rate', e.target.value)} />
                <input className={`${inputClass} col-span-1`} placeholder="VAT %" type="number" step="any" min="0" max="100"
                  value={l.vat_rate} onChange={(e) => setLine(i, 'vat_rate', e.target.value)} />
                <div className="col-span-2 text-right text-xs leading-tight text-ink">
                  <div className="text-sm">৳ {money(Number(l.qty || 0) * Number(l.unit_price || 0))}</div>
                  <div className="text-muted">SD {money(taxOf(l).sd)} · VAT {money(taxOf(l).vat)}</div>
                </div>
                <button type="button" className="col-span-1 grid place-items-center rounded-lg border border-slate-300 text-muted hover:bg-slate-50"
                  onClick={() => setLines((s) => s.filter((_, idx) => idx !== i))}>
                  <Trash2 size={15} />
                </button>
              </div>
              {decl != null && (
                <div className={`col-span-12 pl-1 pt-0.5 text-xs ${below ? 'text-rose-600' : 'text-muted'}`}>
                  Declared price ৳ {decl.toLocaleString()}
                  {' · '}
                  <button type="button" className="font-medium text-brand hover:underline" onClick={() => setLine(i, 'unit_price', String(decl))}>use</button>
                  {below && ' — selling below the declared value'}
                </div>
              )}
            </div>
          )})}
          <Button variant="ghost" onClick={() => setLines((s) => [...s, blank()])}>
            <Plus size={15} /> Add line
          </Button>
        </div>

        {belowDeclared.length > 0 && (
          <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700">
            {belowDeclared.length} line(s) are priced below the declared VAT value. You can still post, but review the price declaration.
          </div>
        )}

        <div className="space-y-1 border-t border-slate-100 pt-4 text-sm">
          <div className="flex justify-between"><span className="text-muted">Value</span><span>৳ {money(value)}</span></div>
          <div className="flex justify-between"><span className="text-muted">Supplementary duty</span><span>৳ {money(sdTotal)}</span></div>
          <div className="flex justify-between"><span className="text-muted">VAT</span><span>৳ {money(vatTotal)}</span></div>
          <div className="flex justify-between text-lg font-semibold text-ink"><span>Total</span><span>৳ {money(total)}</span></div>
        </div>
        <div className="flex justify-end">
          <Button type="submit" disabled={mutation.isPending}>
            {mutation.isPending ? 'Posting…' : 'Post Sales Invoice'}
          </Button>
        </div>
      </form>
    </div>
  )
}
