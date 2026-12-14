import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { describe, expect, it, vi } from 'vitest'
import type { ReactNode } from 'react'

const output = vi.fn().mockResolvedValue({ document: { id: 9, doc_no: 'JWO-00001' } })
vi.mock('../../shared/lib/resources', () => ({
  Customers: { list: vi.fn().mockResolvedValue([{ id: 1, code: 'C1', name: 'Brand Owner Ltd' }]) },
  Products: { list: vi.fn().mockResolvedValue([{ id: 3, code: 'FG', name: 'Bottle' }, { id: 4, code: 'RM', name: 'Resin' }]) },
  Warehouses: { list: vi.fn().mockResolvedValue([]) },
  JobWork: {
    orders: vi.fn().mockResolvedValue([{ id: 2, order_no: 'JW-00002', customer_id: 1, manufacturing_contract_id: null, product_id: 3, planned_qty: '100', status: 'open' }]),
    contracts: vi.fn().mockResolvedValue([]),
    processingInvoices: vi.fn().mockResolvedValue([]),
    output: (...a: unknown[]) => output(...a),
    document: vi.fn().mockResolvedValue({
      seller: { name: 'Acme Plastics', address: 'Dhaka', bin: '000123', phone: null },
      document: {
        id: 9, doc_no: 'JWD-00001', type: 'delivery', date: '2026-12-14', customer_challan_no: null, vehicle_no: 'DM-1', note: null,
        customer: { name: 'Brand Owner Ltd', address: 'Gazipur', bin: '000999' }, order: { order_no: 'JW-00002' },
        lines: [{ id: 1, direction: 'out', qty: '30.0000', product: { id: 3, code: 'FG', name: 'Bottle', base_uom: 'PCS' } }],
      },
    }),
  },
}))

import { JobWorkOrdersPage } from './JobWorkOrdersPage'
import { JobWorkChallanPrintPage } from './JobWorkChallanPrintPage'

function wrap(path: string, route: string, el: ReactNode) {
  return render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <MemoryRouter initialEntries={[path]}><Routes><Route path={route} element={el} /></Routes></MemoryRouter>
    </QueryClientProvider>,
  )
}

describe('Job work', () => {
  it('records production output with the material used and offers the challan print', async () => {
    wrap('/jw', '/jw', <JobWorkOrdersPage focus="output" />)
    await screen.findByText('Brand Owner Ltd')
    fireEvent.click(screen.getByRole('button', { name: 'Output' }))
    await screen.findByText('Finished goods produced')
    fireEvent.change(screen.getByLabelText('Finished goods produced qty'), { target: { value: '40' } })
    fireEvent.change(screen.getByLabelText('Customer material used product'), { target: { value: '4' } })
    fireEvent.change(screen.getByLabelText('Customer material used qty'), { target: { value: '80' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))

    await waitFor(() => expect(output).toHaveBeenCalled())
    expect(output.mock.calls[0].slice(0, 3)).toEqual([2, [{ product_id: 3, qty: 40 }], [{ product_id: 4, qty: 80 }]])
    expect(await screen.findByRole('link', { name: 'Print challan' })).toHaveAttribute('href', '/print/job-work/9')
  })

  it('prints a delivery as the Mushak-6.4 challan', async () => {
    wrap('/print/job-work/9', '/print/job-work/:id', <JobWorkChallanPrintPage />)
    expect(await screen.findByText('Contractual Production Challan')).toBeInTheDocument()
    expect(screen.getByText('Mushak-6.4')).toBeInTheDocument()
    expect(screen.getByText('FG — Bottle')).toBeInTheDocument()
  })
})
