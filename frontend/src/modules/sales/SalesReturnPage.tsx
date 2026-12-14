import { type FormEvent, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Plus, Trash2 } from 'lucide-react'
import { Banner, Button, Field, PageHeader, inputClass } from '../../shared/ui/primitives'
import { apiError } from '../../shared/lib/errors'
import { Customers, Products, Sales, Warehouses } from '../../shared/lib/resources'

interface Line {
  product_id: string
  qty: string
  unit_price: string
}

export function SalesReturnPage() {
  const qc = useQueryClient()
  const { data: customers } = useQuery({ queryKey: ['customers'], queryFn: Customers.list })
  const { data: products } = useQuery({ queryKey: ['products'], queryFn: Products.list })
  const { data: warehouses } = useQuery({ queryKey: ['warehouses'], queryFn: Warehouses.list })
  const { data: invoices } = useQuery({ queryKey: ['sales-invoices'], queryFn: Sales.invoices })
  const [customer, setCustomer] = useState('')
  const [invoice, setInvoice] = useState('')
  const [warehouse, setWarehouse] = useState('')
  const [lines, setLines] = useState<Line[]>([{ product_id: '', qty: '', unit_price: '' }])
  const [msg, setMsg] = useState<{ kind: 'error' | 'success'; text: string } | null>(null)

  const m = useMutation({
    mutationFn: () =>
      Sales.returnGoods({
        customer_id: Number(customer),
        warehouse_id: Number(warehouse),
        ...(invoice ? { sales_invoice_id: Number(invoice) } : {}),
        // Against an invoice a blank price means "the invoiced price".
        lines: lines.map((l) => ({
          product_id: Number(l.product_id),
          qty: Number(l.qty),
          ...(l.unit_price !== '' ? { unit_price: Number(l.unit_price) } : {}),
        })),
      }),
    onSuccess: (r: unknown) => {
      setMsg({ kind: 'success', text: `Sales return ${(r as { return_no?: string }).return_no ?? ''} posted — goods back + credit note.` })
      setLines([{ product_id: '', qty: '', unit_price: '' }])
      qc.invalidateQueries({ queryKey: ['stock'] })
      qc.invalidateQueries({ queryKey: ['dashboard'] })
    },
    onError: (e) => setMsg({ kind: 'error', text: apiError(e) }),
  })
  const set = (i: number, k: keyof Line, v: string) => setLines((s) => s.map((l, idx) => (idx === i ? { ...l, [k]: v } : l)))

  return (
    <div>
      <PageHeader title="Sales Return & Credit Note" subtitle="Goods back into inventory + credit note; against an invoice, SD and VAT are reversed at the invoice rates and quantity / price are capped" />
      {msg && <Banner kind={msg.kind}>{msg.text}</Banner>}
      <form onSubmit={(e: FormEvent) => { e.preventDefault(); setMsg(null); m.mutate() }} className="space-y-5 rounded-xl border border-slate-200 bg-white p-5">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Customer">
            <select className={inputClass} value={customer} onChange={(e) => { setCustomer(e.target.value); setInvoice('') }} required>
              <option value="">Select customer…</option>
              {customers?.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </Field>
          <Field label="Warehouse">
            <select className={inputClass} value={warehouse} onChange={(e) => setWarehouse(e.target.value)} required>
              <option value="">Select warehouse…</option>
              {warehouses?.map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}
            </select>
          </Field>
          <Field label="Against invoice (recommended)">
            <select className={inputClass} value={invoice} onChange={(e) => setInvoice(e.target.value)}>
              <option value="">No invoice</option>
              {(invoices ?? []).filter((v) => String(v.customer?.id) === customer).map((v) => (
                <option key={v.id} value={v.id}>{v.inv_no} — {String(v.date).slice(0, 10)}</option>
              ))}
            </select>
          </Field>
        </div>
        <div className="space-y-2">
          {lines.map((l, i) => (
            <div key={i} className="grid grid-cols-12 gap-2">
              <select className={`${inputClass} col-span-6`} value={l.product_id} onChange={(e) => set(i, 'product_id', e.target.value)} required>
                <option value="">Product…</option>
                {products?.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
              </select>
              <input className={`${inputClass} col-span-2`} placeholder="Qty" type="number" step="any" value={l.qty} onChange={(e) => set(i, 'qty', e.target.value)} required />
              <input className={`${inputClass} col-span-3`} placeholder={invoice ? 'Invoice price' : 'Unit price'} type="number" step="any" value={l.unit_price} onChange={(e) => set(i, 'unit_price', e.target.value)} required={!invoice} />
              <button type="button" className="col-span-1 grid place-items-center rounded-lg border border-slate-300 text-muted hover:bg-slate-50" onClick={() => setLines((s) => s.filter((_, idx) => idx !== i))}><Trash2 size={15} /></button>
            </div>
          ))}
          <Button variant="ghost" onClick={() => setLines((s) => [...s, { product_id: '', qty: '', unit_price: '' }])}><Plus size={15} /> Add line</Button>
        </div>
        <div className="flex justify-end"><Button type="submit" disabled={m.isPending}>{m.isPending ? 'Posting…' : 'Post Return'}</Button></div>
      </form>
    </div>
  )
}
