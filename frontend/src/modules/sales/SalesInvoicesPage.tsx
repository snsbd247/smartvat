import { useQuery } from '@tanstack/react-query'
import { Link } from 'react-router-dom'
import { Printer } from 'lucide-react'
import { Sales } from '../../shared/lib/resources'
import { PageHeader, Table } from '../../shared/ui/primitives'
import { money } from '../../shared/lib/tax'

/** Posted sales invoices with their SD / VAT and a Mushak 6.3 print link. */
export function SalesInvoicesPage() {
  const { data, isLoading } = useQuery({ queryKey: ['sales-invoices'], queryFn: Sales.invoices })

  return (
    <div>
      <PageHeader
        title="Sales Invoices (Mushak 6.3)"
        subtitle="Posted tax invoices — print the Mushak 6.3 for any invoice"
        action={<Link className="text-sm font-medium text-brand hover:underline" to="/sales/invoice">New invoice →</Link>}
      />
      <Table head={['Invoice', 'Date', 'Customer', 'Kind', 'Value', 'SD', 'VAT', 'Total', '']}>
        {isLoading && (
          <tr><td className="px-4 py-3 text-muted" colSpan={9}>Loading…</td></tr>
        )}
        {!isLoading && (data ?? []).length === 0 && (
          <tr><td className="px-4 py-3 text-muted" colSpan={9}>No invoices yet.</td></tr>
        )}
        {(data ?? []).map((inv) => (
          <tr key={inv.id}>
            <td className="px-4 py-2 font-medium">{inv.inv_no}</td>
            <td className="px-4 py-2">{String(inv.date).slice(0, 10)}</td>
            <td className="px-4 py-2">{inv.customer?.name}</td>
            <td className="px-4 py-2 capitalize">{inv.kind}</td>
            <td className="px-4 py-2 text-right">{money(inv.subtotal)}</td>
            <td className="px-4 py-2 text-right">{money(inv.sd_total)}</td>
            <td className="px-4 py-2 text-right">{money(inv.vat_total)}</td>
            <td className="px-4 py-2 text-right font-semibold">{money(inv.total)}</td>
            <td className="px-4 py-2 text-right">
              <Link className="inline-flex items-center gap-1 text-brand hover:underline" to={`/print/mushak-6-3/${inv.id}`} target="_blank">
                <Printer size={14} /> 6.3
              </Link>
            </td>
          </tr>
        ))}
      </Table>
    </div>
  )
}
