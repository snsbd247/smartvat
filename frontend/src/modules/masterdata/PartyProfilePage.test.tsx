import { fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { describe, expect, it, vi } from 'vitest'

vi.mock('../../shared/lib/resources', () => ({
  Profiles: {
    customer: vi.fn().mockResolvedValue({
      party: { id: 1, code: 'C1', name: 'Buyer Ltd', bin: '111', status: 'active' },
      summary: { outstanding: '920', invoiced: '1150', returned: '230', received: '0', processing_billed: '0',
        counts: { sales_invoices: 1, delivery_challans: 1, sales_orders: 0, sales_returns: 0, receipts: 0, job_work_orders: 0, processing_invoices: 0 } },
      sales_invoices: [{ id: 5, number: 'INV-00005', date: '2026-12-14', kind: 'local', status: 'posted', subtotal: '1000', sd: '0', vat: '150', total: '1150',
        lines: [{ product: 'FG1 — Chair', qty: '10', unit_price: '100', line_total: '1000', sd_amount: '0', vat_amount: '150' }] }],
      delivery_challans: [{ id: 7, number: 'DC-00007', date: '2026-12-14', invoice_no: 'INV-00005', status: 'posted', lines: [{ product: 'FG1 — Chair', qty: '6' }] }],
    }),
    supplier: vi.fn(),
  },
}))

import { PartyProfilePage } from './PartyProfilePage'

describe('Customer profile', () => {
  it('shows balances, invoices with lines and delivery challans', async () => {
    render(
      <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
        <MemoryRouter initialEntries={['/master-data/customers/1']}>
          <Routes><Route path="/master-data/customers/:id" element={<PartyProfilePage kind="customer" />} /></Routes>
        </MemoryRouter>
      </QueryClientProvider>,
    )
    expect(await screen.findByText('Buyer Ltd')).toBeInTheDocument()
    expect(screen.getByText('INV-00005')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Print' })).toHaveAttribute('href', '/print/mushak-6-3/5')

    fireEvent.click(screen.getByLabelText('Show lines'))
    expect(screen.getByText('FG1 — Chair')).toBeInTheDocument()

    fireEvent.click(screen.getByRole('tab', { name: /Delivery Challans/ }))
    expect(screen.getByText('DC-00007')).toBeInTheDocument()
  })
})
