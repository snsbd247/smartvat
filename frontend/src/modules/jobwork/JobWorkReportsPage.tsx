import { useQuery } from '@tanstack/react-query'
import { JobWork } from '../../shared/lib/resources'
import { PageHeader, Table } from '../../shared/ui/primitives'

/**
 * Customer-owned material custody: received, produced, consumed, delivered and
 * balance per customer and product, kept apart from the company's own inventory.
 */
export function JobWorkReportsPage() {
  const { data, isLoading } = useQuery({ queryKey: ['jobwork-recon'], queryFn: JobWork.reconciliation })
  const rows = data ?? []

  return (
    <div>
      <PageHeader title="Job Work Ledger & Reports" subtitle="Customer material custody: received, produced, consumed, delivered and balance on hand." />
      <Table head={['Customer', 'Product', 'Received', 'Produced', 'Consumed', 'Delivered', 'Balance']}>
        {rows.map((r) => (
          <tr key={`${r.customer_id}-${r.product_id}`} className="text-ink">
            <td className="px-4 py-2.5">{r.customer}</td>
            <td className="px-4 py-2.5">{r.product}</td>
            <td className="px-4 py-2.5">{r.received}</td>
            <td className="px-4 py-2.5">{r.produced}</td>
            <td className="px-4 py-2.5">{r.consumed}</td>
            <td className="px-4 py-2.5">{r.delivered}</td>
            <td className="px-4 py-2.5 font-semibold">{r.balance}</td>
          </tr>
        ))}
        {!isLoading && rows.length === 0 && (
          <tr><td colSpan={7} className="px-4 py-8 text-center text-muted">No customer material on record.</td></tr>
        )}
      </Table>
    </div>
  )
}
