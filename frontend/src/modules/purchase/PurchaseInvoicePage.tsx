import { type FormEvent, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Plus, Trash2 } from 'lucide-react'
import { Banner, Button, Field, PageHeader, inputClass } from '../../shared/ui/primitives'
import { apiError } from '../../shared/lib/errors'
import { PurchaseApi, Products, Suppliers } from '../../shared/lib/resources'
import { money, round2 } from '../../shared/lib/tax'

interface Line {
  product_id: string
  line_total: string
  vat_rate: string
  vat_rebatable: boolean
}

const blank = (): Line => ({ product_id: '', line_total: '', vat_rate: '15', vat_rebatable: true })

export function PurchaseInvoicePage() {
  const qc = useQueryClient()
  const { data: suppliers } = useQuery({ queryKey: ['suppliers'], queryFn: Suppliers.list })
  const { data: products } = useQuery({ queryKey: ['products'], queryFn: Products.list })
  const [supplier, setSupplier] = useState('')
  const [lines, setLines] = useState<Line[]>([blank()])
  const [msg, setMsg] = useState<{ kind: 'error' | 'success'; text: string } | null>(null)

  const vatOf = (l: Line) => round2((Number(l.line_total || 0) * Number(l.vat_rate || 0)) / 100)
  const subtotal = lines.reduce((s, l) => s + Number(l.line_total || 0), 0)
  const inputVat = lines.filter((l) => l.vat_rebatable).reduce((s, l) => s + vatOf(l), 0)
  const otherVat = lines.filter((l) => !l.vat_rebatable).reduce((s, l) => s + vatOf(l), 0)

  const m = useMutation({
    mutationFn: () =>
      PurchaseApi.invoice({
        supplier_id: Number(supplier),
        type: 'material',
        lines: lines.map((l) => ({
          product_id: Number(l.product_id),
          line_total: Number(l.line_total),
          vat_rate: Number(l.vat_rate || 0),
          vat_rebatable: l.vat_rebatable,
        })),
      }),
    onSuccess: (r: unknown) => {
      setMsg({ kind: 'success', text: `Purchase invoice ${(r as { pi_no?: string }).pi_no ?? ''} posted (AP and input VAT updated).` })
      setLines([blank()])
      qc.invalidateQueries({ queryKey: ['dashboard'] })
    },
    onError: (e) => setMsg({ kind: 'error', text: apiError(e) }),
  })
  const set = <K extends keyof Line>(i: number, k: K, v: Line[K]) =>
    setLines((s) => s.map((l, idx) => (idx === i ? { ...l, [k]: v } : l)))

  return (
    <div>
      <PageHeader title="Purchase Invoice" subtitle="Material invoice — clears GRN-clearing into Accounts Payable; rebatable VAT becomes input VAT" />
      {msg && <Banner kind={msg.kind}>{msg.text}</Banner>}
      <form
        onSubmit={(e: FormEvent) => {
          e.preventDefault()
          setMsg(null)
          m.mutate()
        }}
        className="space-y-5 rounded-xl border border-slate-200 bg-white p-5"
      >
        <Field label="Supplier">
          <select className={`${inputClass} sm:max-w-sm`} value={supplier} onChange={(e) => setSupplier(e.target.value)} required>
            <option value="">Select supplier…</option>
            {suppliers?.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
        </Field>
        <div className="space-y-2">
          <div className="grid grid-cols-12 gap-2 text-xs font-medium text-muted">
            <span className="col-span-5">Product</span>
            <span className="col-span-2">Value (excl. VAT)</span>
            <span className="col-span-2">VAT %</span>
            <span className="col-span-2">Rebatable</span>
          </div>
          {lines.map((l, i) => (
            <div key={i} className="grid grid-cols-12 items-center gap-2">
              <select className={`${inputClass} col-span-5`} value={l.product_id} onChange={(e) => set(i, 'product_id', e.target.value)} required>
                <option value="">Product…</option>
                {products?.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
              <input className={`${inputClass} col-span-2`} placeholder="Value" type="number" step="any" value={l.line_total} onChange={(e) => set(i, 'line_total', e.target.value)} required />
              <input className={`${inputClass} col-span-2`} placeholder="VAT %" type="number" step="any" min="0" max="100" value={l.vat_rate} onChange={(e) => set(i, 'vat_rate', e.target.value)} />
              <label className="col-span-2 flex items-center gap-2 text-sm">
                <input type="checkbox" checked={l.vat_rebatable} onChange={(e) => set(i, 'vat_rebatable', e.target.checked)} />
                <span className="text-muted">৳ {money(vatOf(l))}</span>
              </label>
              <button type="button" className="col-span-1 grid place-items-center rounded-lg border border-slate-300 text-muted hover:bg-slate-50" onClick={() => setLines((s) => s.filter((_, idx) => idx !== i))}>
                <Trash2 size={15} />
              </button>
            </div>
          ))}
          <Button variant="ghost" onClick={() => setLines((s) => [...s, blank()])}>
            <Plus size={15} /> Add line
          </Button>
        </div>
        <div className="space-y-1 border-t border-slate-100 pt-4 text-sm">
          <div className="flex justify-between"><span className="text-muted">Value</span><span>৳ {money(subtotal)}</span></div>
          <div className="flex justify-between"><span className="text-muted">Input VAT (rebatable)</span><span>৳ {money(inputVat)}</span></div>
          <div className="flex justify-between"><span className="text-muted">Non-rebatable VAT</span><span>৳ {money(otherVat)}</span></div>
          <div className="flex justify-between text-lg font-semibold text-ink"><span>Payable to supplier</span><span>৳ {money(subtotal + inputVat + otherVat)}</span></div>
        </div>
        <div className="flex justify-end">
          <Button type="submit" disabled={m.isPending}>
            {m.isPending ? 'Posting…' : 'Post Invoice'}
          </Button>
        </div>
      </form>
    </div>
  )
}
