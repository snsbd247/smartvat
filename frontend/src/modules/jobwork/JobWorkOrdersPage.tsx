import { type FormEvent, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Link } from 'react-router-dom'
import { Plus, Trash2 } from 'lucide-react'
import { Banner, Button, Field, Modal, PageHeader, Table, inputClass } from '../../shared/ui/primitives'
import { apiError } from '../../shared/lib/errors'
import { money } from '../../shared/lib/tax'
import { Customers, JobWork, Products, Warehouses, type JobWorkOrderRow, type JwLine, type JwMeta } from '../../shared/lib/resources'

export type JwFocus = 'orders' | 'material-receipt' | 'consumption' | 'output' | 'delivery' | 'processing-fee'
type Action = 'receive' | 'consume' | 'output' | 'deliver'

const FOCUS: Record<JwFocus, { title: string; subtitle: string; canCreate: boolean; actions: Action[]; invoice: boolean }> = {
  orders: { title: 'Job Work Orders', subtitle: 'Customer-owned material custody and processing (service) invoicing', canCreate: true, actions: ['receive', 'consume', 'output', 'deliver'], invoice: true },
  'material-receipt': { title: 'Customer Material Receipt', subtitle: 'Receive customer-owned material into custody (not company stock)', canCreate: true, actions: ['receive'], invoice: false },
  consumption: { title: 'Material Consumption', subtitle: 'Consume customer material against a job work order', canCreate: false, actions: ['consume'], invoice: false },
  output: { title: 'Production Output', subtitle: 'Finished goods made from customer material come into custody; the inputs used are consumed', canCreate: false, actions: ['output'], invoice: false },
  delivery: { title: 'Finished Goods Delivery', subtitle: 'Deliver produced goods (or unused material) back to the customer — Mushak-6.4 challan', canCreate: false, actions: ['deliver'], invoice: false },
  'processing-fee': { title: 'Processing Fee Invoice', subtitle: 'Bill the processing (service) charge with VAT — Dr AR / Cr processing income / Cr output VAT', canCreate: false, actions: [], invoice: true },
}

const ACTION_LABEL: Record<Action, string> = { receive: 'Receive', consume: 'Consume', output: 'Output', deliver: 'Deliver' }
const DOC_LABEL = { receipt: 'Receipt', consumption: 'Consumption', output: 'Output', delivery: 'Delivery' }

type Row = { product_id: string; qty: string }
const blank = (): Row => ({ product_id: '', qty: '' })
const toLines = (rows: Row[]): JwLine[] => rows.filter((r) => r.product_id && r.qty).map((r) => ({ product_id: Number(r.product_id), qty: Number(r.qty) }))

export function JobWorkOrdersPage({ focus = 'orders' }: { focus?: JwFocus }) {
  const cfg = FOCUS[focus]
  const qc = useQueryClient()
  const { data: orders } = useQuery({ queryKey: ['jw-orders'], queryFn: JobWork.orders })
  const { data: customers } = useQuery({ queryKey: ['customers'], queryFn: Customers.list })
  const { data: contracts } = useQuery({ queryKey: ['jw-contracts'], queryFn: JobWork.contracts })
  const { data: products } = useQuery({ queryKey: ['products'], queryFn: Products.list })
  const { data: warehouses } = useQuery({ queryKey: ['warehouses'], queryFn: Warehouses.list })
  const { data: invoices } = useQuery({ queryKey: ['jw-invoices'], queryFn: JobWork.processingInvoices, enabled: cfg.invoice })

  const [open, setOpen] = useState(false)
  const [form, setForm] = useState<Record<string, string>>({})
  const [msg, setMsg] = useState<{ kind: 'error' | 'success'; text: string; docId?: number } | null>(null)
  const [move, setMove] = useState<{ order: JobWorkOrderRow; action: Action } | null>(null)
  const [rows, setRows] = useState<Row[]>([blank()])
  const [used, setUsed] = useState<Row[]>([])
  const [meta, setMeta] = useState<JwMeta>({})
  const [bill, setBill] = useState<JobWorkOrderRow | null>(null)
  const [billForm, setBillForm] = useState({ qty: '', rate: '', vat_rate: '15', description: '' })
  const [docsFor, setDocsFor] = useState<JobWorkOrderRow | null>(null)
  const { data: docs } = useQuery({ queryKey: ['jw-docs', docsFor?.id], queryFn: () => JobWork.documents(docsFor!.id), enabled: docsFor !== null })

  const cName = (id: number) => customers?.find((c) => c.id === id)?.name ?? `#${id}`
  const set = (k: string, v: string) => setForm((s) => ({ ...s, [k]: v }))
  const refresh = () => {
    qc.invalidateQueries({ queryKey: ['jw-orders'] })
    qc.invalidateQueries({ queryKey: ['jw-docs'] })
    qc.invalidateQueries({ queryKey: ['jobwork-recon'] })
  }

  const create = useMutation({
    mutationFn: () => JobWork.createOrder({
      customer_id: Number(form.customer_id),
      ...(form.manufacturing_contract_id ? { manufacturing_contract_id: Number(form.manufacturing_contract_id) } : {}),
      ...(form.product_id ? { product_id: Number(form.product_id) } : {}),
      warehouse_id: Number(form.warehouse_id),
      planned_qty: Number(form.planned_qty || 0),
    }),
    onSuccess: () => { refresh(); setOpen(false); setForm({}) },
    onError: (e) => setMsg({ kind: 'error', text: apiError(e) }),
  })

  const movement = useMutation({
    mutationFn: () => {
      const { order, action } = move!
      const lines = toLines(rows)
      if (action === 'receive') return JobWork.receiveMaterial(order.id, lines, meta)
      if (action === 'consume') return JobWork.consumeMaterial(order.id, lines, meta)
      if (action === 'output') return JobWork.output(order.id, lines, toLines(used), meta)
      return JobWork.deliver(order.id, lines, meta)
    },
    onSuccess: (res) => {
      setMsg({ kind: 'success', text: `${res.document.doc_no} saved (customer-owned, not company inventory).`, docId: res.document.id })
      setMove(null)
      refresh()
    },
    onError: (e) => setMsg({ kind: 'error', text: apiError(e) }),
  })

  const complete = useMutation({
    mutationFn: (id: number) => JobWork.complete(id),
    onSuccess: () => { setMsg({ kind: 'success', text: 'Order completed.' }); refresh() },
    onError: (e) => setMsg({ kind: 'error', text: apiError(e) }),
  })

  const invoice = useMutation({
    mutationFn: () => JobWork.processingInvoice({
      customer_id: bill!.customer_id,
      job_work_order_id: bill!.id,
      qty: Number(billForm.qty),
      ...(billForm.rate !== '' ? { rate: Number(billForm.rate) } : {}),
      vat_rate: Number(billForm.vat_rate || 0),
      ...(billForm.description ? { description: billForm.description } : {}),
    }),
    onSuccess: (res: { invoice_no?: string }) => {
      setMsg({ kind: 'success', text: `Processing invoice ${res.invoice_no ?? ''} posted.` })
      setBill(null)
      qc.invalidateQueries({ queryKey: ['jw-invoices'] })
      qc.invalidateQueries({ queryKey: ['dashboard'] })
    },
    onError: (e) => setMsg({ kind: 'error', text: apiError(e) }),
  })

  const startMove = (order: JobWorkOrderRow, action: Action) => {
    setMsg(null)
    setMeta({})
    setRows([{ product_id: action === 'output' && order.product_id ? String(order.product_id) : '', qty: '' }])
    setUsed(action === 'output' ? [blank()] : [])
    setMove({ order, action })
  }
  const contractRate = (o: JobWorkOrderRow) => contracts?.find((c) => c.id === o.manufacturing_contract_id)?.processing_rate

  const lineEditor = (label: string, list: Row[], setList: (f: (r: Row[]) => Row[]) => void) => (
    <div className="col-span-full space-y-2">
      <div className="text-sm font-medium text-ink">{label}</div>
      {list.map((r, i) => (
        <div key={i} className="grid grid-cols-12 gap-2">
          <select className={`${inputClass} col-span-7`} value={r.product_id} aria-label={`${label} product`}
            onChange={(e) => setList((s) => s.map((x, j) => (j === i ? { ...x, product_id: e.target.value } : x)))}>
            <option value="">Product…</option>
            {products?.map((p) => <option key={p.id} value={p.id}>{p.code} — {p.name}</option>)}
          </select>
          <input className={`${inputClass} col-span-4`} type="number" step="any" placeholder="Qty" aria-label={`${label} qty`} value={r.qty}
            onChange={(e) => setList((s) => s.map((x, j) => (j === i ? { ...x, qty: e.target.value } : x)))} />
          <button type="button" className="col-span-1 grid place-items-center rounded-lg border border-slate-300 text-muted hover:bg-slate-50"
            aria-label="Remove line" onClick={() => setList((s) => s.filter((_, j) => j !== i))}>
            <Trash2 size={14} />
          </button>
        </div>
      ))}
      <Button variant="ghost" onClick={() => setList((s) => [...s, blank()])}><Plus size={14} /> Add line</Button>
    </div>
  )

  return (
    <div>
      <PageHeader title={cfg.title} subtitle={cfg.subtitle}
        action={cfg.canCreate && <Button onClick={() => { setOpen(true); setMsg(null) }}><Plus size={16} /> New Order</Button>} />
      {msg && (
        <Banner kind={msg.kind}>
          {msg.text}
          {msg.docId && <Link className="ml-2 font-semibold underline" to={`/print/job-work/${msg.docId}`} target="_blank">Print challan</Link>}
        </Banner>
      )}

      <Table head={['Order', 'Customer', 'Planned', 'Status', 'Actions']}>
        {(orders ?? []).map((o) => (
          <tr key={o.id} className="text-ink">
            <td className="px-4 py-2.5 font-medium">{o.order_no}</td>
            <td className="px-4 py-2.5">{cName(o.customer_id)}</td>
            <td className="px-4 py-2.5">{o.planned_qty}</td>
            <td className="px-4 py-2.5">{o.status}</td>
            <td className="px-4 py-2.5">
              <div className="flex flex-wrap gap-2">
                {o.status !== 'completed' && cfg.actions.map((a) => (
                  <Button key={a} variant="ghost" onClick={() => startMove(o, a)}>{ACTION_LABEL[a]}</Button>
                ))}
                {cfg.invoice && (
                  <Button variant="ghost" onClick={() => { setMsg(null); setBillForm({ qty: '', rate: '', vat_rate: '15', description: '' }); setBill(o) }}>Invoice</Button>
                )}
                <Button variant="ghost" onClick={() => setDocsFor(o)}>Documents</Button>
                {focus === 'orders' && o.status !== 'completed' && (
                  <Button variant="ghost" onClick={() => { if (confirm(`Complete ${o.order_no}? No more movements can be recorded.`)) complete.mutate(o.id) }}>Complete</Button>
                )}
              </div>
            </td>
          </tr>
        ))}
        {(orders ?? []).length === 0 && <tr><td colSpan={5} className="px-4 py-8 text-center text-muted">No orders yet.</td></tr>}
      </Table>

      {cfg.invoice && (
        <div className="mt-6">
          <div className="mb-2 text-sm font-semibold text-ink">Processing invoices</div>
          <Table head={['Invoice', 'Date', 'Customer', 'Qty', 'Rate', 'Amount', 'VAT', 'Total']}>
            {(invoices ?? []).map((i) => (
              <tr key={i.id} className="text-ink">
                <td className="px-4 py-2.5">{i.invoice_no}</td>
                <td className="px-4 py-2.5">{i.date?.slice(0, 10)}</td>
                <td className="px-4 py-2.5">{cName(i.customer_id)}</td>
                <td className="px-4 py-2.5">{i.qty}</td>
                <td className="px-4 py-2.5 text-right">{money(i.rate)}</td>
                <td className="px-4 py-2.5 text-right">{money(i.amount)}</td>
                <td className="px-4 py-2.5 text-right">{money(i.vat_amount)}</td>
                <td className="px-4 py-2.5 text-right font-medium">{money(i.total)}</td>
              </tr>
            ))}
            {(invoices ?? []).length === 0 && <tr><td colSpan={8} className="px-4 py-6 text-center text-muted">No processing invoices yet.</td></tr>}
          </Table>
        </div>
      )}

      {open && (
        <Modal title="New Job Work Order" onClose={() => setOpen(false)}>
          <form onSubmit={(e: FormEvent) => { e.preventDefault(); create.mutate() }} className="grid gap-4 sm:grid-cols-2">
            <Field label="Customer">
              <select className={inputClass} value={form.customer_id ?? ''} onChange={(e) => set('customer_id', e.target.value)} required>
                <option value="">Select…</option>
                {customers?.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
            </Field>
            <Field label="Contract (optional)">
              <select className={inputClass} value={form.manufacturing_contract_id ?? ''} onChange={(e) => set('manufacturing_contract_id', e.target.value)}>
                <option value="">None</option>
                {contracts?.filter((c) => !form.customer_id || c.customer_id === Number(form.customer_id)).map((c) => <option key={c.id} value={c.id}>{c.contract_no}</option>)}
              </select>
            </Field>
            <Field label="Output Product (optional)">
              <select className={inputClass} value={form.product_id ?? ''} onChange={(e) => set('product_id', e.target.value)}>
                <option value="">None</option>
                {products?.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
              </select>
            </Field>
            <Field label="Warehouse">
              <select className={inputClass} value={form.warehouse_id ?? ''} onChange={(e) => set('warehouse_id', e.target.value)} required>
                <option value="">Select…</option>
                {warehouses?.map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}
              </select>
            </Field>
            <Field label="Planned Qty"><input className={inputClass} type="number" step="any" value={form.planned_qty ?? ''} onChange={(e) => set('planned_qty', e.target.value)} /></Field>
            <div className="col-span-full flex justify-end gap-2">
              <Button variant="ghost" onClick={() => setOpen(false)}>Cancel</Button>
              <Button type="submit" disabled={create.isPending}>{create.isPending ? 'Saving…' : 'Create Order'}</Button>
            </div>
          </form>
        </Modal>
      )}

      {move && (
        <Modal title={`${ACTION_LABEL[move.action]} — ${move.order.order_no}`} onClose={() => setMove(null)}>
          <form onSubmit={(e: FormEvent) => { e.preventDefault(); setMsg(null); movement.mutate() }} className="grid gap-4 sm:grid-cols-2">
            <Field label="Date"><input className={inputClass} type="date" value={meta.date ?? ''} onChange={(e) => setMeta((m) => ({ ...m, date: e.target.value || undefined }))} /></Field>
            {move.action === 'receive' && (
              <Field label="Customer's challan no.">
                <input className={inputClass} value={meta.customer_challan_no ?? ''} onChange={(e) => setMeta((m) => ({ ...m, customer_challan_no: e.target.value }))} />
              </Field>
            )}
            {(move.action === 'receive' || move.action === 'deliver') && (
              <Field label="Vehicle no.">
                <input className={inputClass} value={meta.vehicle_no ?? ''} onChange={(e) => setMeta((m) => ({ ...m, vehicle_no: e.target.value }))} />
              </Field>
            )}
            <Field label="Note"><input className={inputClass} value={meta.note ?? ''} onChange={(e) => setMeta((m) => ({ ...m, note: e.target.value }))} /></Field>
            {lineEditor(move.action === 'output' ? 'Finished goods produced' : 'Lines', rows, setRows)}
            {move.action === 'output' && lineEditor('Customer material used', used, setUsed)}
            <div className="col-span-full flex justify-end gap-2">
              <Button variant="ghost" onClick={() => setMove(null)}>Cancel</Button>
              <Button type="submit" disabled={movement.isPending || toLines(rows).length === 0}>{movement.isPending ? 'Saving…' : 'Save'}</Button>
            </div>
          </form>
        </Modal>
      )}

      {bill && (
        <Modal title={`Processing invoice — ${bill.order_no}`} onClose={() => setBill(null)}>
          <form onSubmit={(e: FormEvent) => { e.preventDefault(); setMsg(null); invoice.mutate() }} className="grid gap-4 sm:grid-cols-2">
            <Field label="Processed qty"><input className={inputClass} type="number" step="any" required value={billForm.qty} onChange={(e) => setBillForm((f) => ({ ...f, qty: e.target.value }))} /></Field>
            <Field label={`Rate per unit${contractRate(bill) ? ` (contract ${contractRate(bill)})` : ''}`}>
              <input className={inputClass} type="number" step="any" placeholder={contractRate(bill) ? 'Contract rate' : ''} required={!contractRate(bill)}
                value={billForm.rate} onChange={(e) => setBillForm((f) => ({ ...f, rate: e.target.value }))} />
            </Field>
            <Field label="VAT %"><input className={inputClass} type="number" step="any" value={billForm.vat_rate} onChange={(e) => setBillForm((f) => ({ ...f, vat_rate: e.target.value }))} /></Field>
            <Field label="Description"><input className={inputClass} value={billForm.description} onChange={(e) => setBillForm((f) => ({ ...f, description: e.target.value }))} /></Field>
            <div className="col-span-full flex justify-end gap-2">
              <Button variant="ghost" onClick={() => setBill(null)}>Cancel</Button>
              <Button type="submit" disabled={invoice.isPending}>{invoice.isPending ? 'Posting…' : 'Post invoice'}</Button>
            </div>
          </form>
        </Modal>
      )}

      {docsFor && (
        <Modal title={`Documents — ${docsFor.order_no}`} onClose={() => setDocsFor(null)}>
          {!docs && <div className="text-sm text-muted">Loading…</div>}
          {docs && (
            <div className="space-y-4 text-sm">
              <div>
                <div className="mb-1 font-semibold text-ink">Custody balance</div>
                <table className="w-full text-xs">
                  <thead><tr className="text-left text-muted"><th>Product</th><th>Received</th><th>Produced</th><th>Consumed</th><th>Delivered</th><th>Balance</th></tr></thead>
                  <tbody>
                    {docs.balances.map((b) => (
                      <tr key={b.product_id}><td>{b.product}</td><td>{b.received}</td><td>{b.produced}</td><td>{b.consumed}</td><td>{b.delivered}</td><td className="font-semibold">{b.balance}</td></tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {docs.documents.map((d) => (
                <div key={d.id} className="rounded-lg border border-slate-200 p-2">
                  <div className="flex justify-between">
                    <span className="font-medium">{d.doc_no} · {DOC_LABEL[d.type]} · {d.date?.slice(0, 10)}</span>
                    <Link className="text-brand hover:underline" to={`/print/job-work/${d.id}`} target="_blank">Print</Link>
                  </div>
                  <ul className="mt-1 text-xs text-muted">
                    {d.lines.map((l) => <li key={l.id}>{l.direction === 'in' ? '+' : '−'}{l.qty} {l.product.code} — {l.product.name}</li>)}
                  </ul>
                </div>
              ))}
              {docs.documents.length === 0 && <div className="text-muted">No movements yet.</div>}
            </div>
          )}
        </Modal>
      )}
    </div>
  )
}
