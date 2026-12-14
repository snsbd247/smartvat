import { type FormEvent, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Pencil, Plus, ShieldCheck } from 'lucide-react'
import { Banner, Button, Field, Modal, PageHeader, Table, inputClass } from '../../shared/ui/primitives'
import { apiError } from '../../shared/lib/errors'
import { Vat, type VatNote } from '../../shared/lib/resources'

type Form = { code: string; title: string; form_part: string; sort_order: string; subform: string; legal_ref: string }
const empty: Form = { code: '', title: '', form_part: '', sort_order: '0', subform: '', legal_ref: '' }

/**
 * Mushak 9.1 note catalogue. Notes are entered by staff and verified by a VAT
 * practitioner (a different user with the vat.verify permission) against the
 * official form; the 9.1 return is laid out from this list.
 */
export function VatNotesPage() {
  const qc = useQueryClient()
  const { data: notes } = useQuery({ queryKey: ['vat-notes'], queryFn: Vat.notes })
  const { data: queue } = useQuery({ queryKey: ['vat-verification-queue'], queryFn: Vat.verificationQueue })
  const [editing, setEditing] = useState<VatNote | 'new' | null>(null)
  const [form, setForm] = useState<Form>(empty)
  const [error, setError] = useState<string | null>(null)
  const [pageError, setPageError] = useState<string | null>(null)

  const refresh = () => {
    qc.invalidateQueries({ queryKey: ['vat-notes'] })
    qc.invalidateQueries({ queryKey: ['vat-verification-queue'] })
  }
  const save = useMutation({
    mutationFn: () => {
      const body = { ...form, sort_order: Number(form.sort_order) || 0 }
      if (editing === 'new') return Vat.createNote(body as unknown as Record<string, string>)
      const { code: _code, ...rest } = body
      void _code
      return Vat.updateNote((editing as VatNote).id, rest)
    },
    onSuccess: () => { refresh(); setEditing(null) },
    onError: (e) => setError(apiError(e)),
  })
  const verify = useMutation({
    mutationFn: (id: number) => Vat.verifyNote(id),
    onSuccess: () => { setPageError(null); refresh() },
    onError: (e) => setPageError(apiError(e)),
  })

  const open = (n: VatNote | 'new') => {
    setError(null)
    setEditing(n)
    setForm(n === 'new' ? empty : {
      code: n.code, title: n.title, form_part: n.form_part ?? '', sort_order: String(n.sort_order ?? 0),
      subform: n.subform ?? '', legal_ref: n.legal_ref ?? '',
    })
  }
  const set = (k: keyof Form) => (e: { target: { value: string } }) => setForm((s) => ({ ...s, [k]: e.target.value }))

  return (
    <div>
      <PageHeader
        title="Mushak 9.1 Note Numbers"
        subtitle="Note catalogue that lays out the 9.1 return. Each note must be verified by a VAT practitioner against the official form."
        action={<Button onClick={() => open('new')}><Plus size={16} /> New Note</Button>}
      />
      {queue && (queue.notes.length > 0 || queue.mappings.length > 0 || queue.review_required_lines > 0) && (
        <div className="mb-4 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-800">
          Waiting for practitioner: {queue.notes.length} note(s) to verify, {queue.mappings.length} mapping(s) to approve,
          {' '}{queue.review_required_lines} transaction line(s) without a verified note.
        </div>
      )}
      {pageError && <Banner kind="error">{pageError}</Banner>}
      <Table head={['Order', 'Part', 'Note', 'Title', 'Legal reference', 'Verification', '']}>
        {(notes ?? []).map((n) => (
          <tr key={n.id} className="text-ink">
            <td className="px-4 py-2.5">{n.sort_order}</td>
            <td className="px-4 py-2.5">{n.form_part ?? '—'}</td>
            <td className="px-4 py-2.5 font-medium">{n.code}</td>
            <td className="px-4 py-2.5">{n.title}</td>
            <td className="px-4 py-2.5">{n.legal_ref ?? '—'}</td>
            <td className="px-4 py-2.5">
              <span className={n.verification_status === 'verified' ? 'text-emerald-600' : 'text-amber-600'}>
                {n.verification_status === 'verified' ? 'verified' : 'requires review'}
              </span>
            </td>
            <td className="flex gap-1 px-4 py-2.5">
              <Button variant="ghost" onClick={() => open(n)}><Pencil size={14} /> Edit</Button>
              {n.verification_status !== 'verified' && (
                <Button variant="ghost" onClick={() => verify.mutate(n.id)}><ShieldCheck size={14} /> Verify</Button>
              )}
            </td>
          </tr>
        ))}
        {(notes ?? []).length === 0 && (
          <tr><td colSpan={7} className="px-4 py-8 text-center text-muted">No notes yet.</td></tr>
        )}
      </Table>

      {editing && (
        <Modal title={editing === 'new' ? 'New Note' : `Edit note ${editing.code}`} onClose={() => setEditing(null)}>
          {error && <Banner kind="error">{error}</Banner>}
          <p className="mb-3 text-xs text-muted">Changing the title, subform or legal reference sends the note back for verification.</p>
          <form onSubmit={(e: FormEvent) => { e.preventDefault(); setError(null); save.mutate() }} className="grid gap-4 sm:grid-cols-2">
            <Field label="Note Number">
              <input className={inputClass} value={form.code} onChange={set('code')} required disabled={editing !== 'new'} />
            </Field>
            <Field label="Order on the form">
              <input className={inputClass} type="number" min={0} value={form.sort_order} onChange={set('sort_order')} />
            </Field>
            <Field label="Title">
              <input className={inputClass} value={form.title} onChange={set('title')} required />
            </Field>
            <Field label="Part of the form">
              <input className={inputClass} value={form.form_part} onChange={set('form_part')} placeholder="As printed on the official form" />
            </Field>
            <Field label="Subform">
              <input className={inputClass} value={form.subform} onChange={set('subform')} />
            </Field>
            <Field label="Legal reference (needed to verify)">
              <input className={inputClass} value={form.legal_ref} onChange={set('legal_ref')} />
            </Field>
            <div className="col-span-full mt-2 flex justify-end gap-2">
              <Button variant="ghost" onClick={() => setEditing(null)}>Cancel</Button>
              <Button type="submit" disabled={save.isPending}>{save.isPending ? 'Saving…' : 'Save'}</Button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  )
}
