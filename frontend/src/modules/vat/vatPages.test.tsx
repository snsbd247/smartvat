import { render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { describe, expect, it, vi } from 'vitest'
import type { ReactNode } from 'react'

vi.mock('../../shared/lib/resources', () => ({
  Sales: {
    invoiceDetail: vi.fn().mockResolvedValue({
      seller: { name: 'Acme Plastics Ltd', address: 'Dhaka', bin: '000123456-0101', phone: null },
      invoice: {
        id: 5, inv_no: 'INV-00005', kind: 'local', currency: 'BDT', exchange_rate: '1', date: '2026-12-14',
        created_at: '2026-12-14T10:30:00Z', status: 'posted',
        subtotal: '1000', sd_total: '100', vat_total: '165', total: '1265',
        customer: { name: 'Big Buyer Ltd', address: 'Chattogram', bin: '000999888-0202' },
        lines: [{
          id: 1, description: null, qty: '10', unit_price: '100', line_total: '1000',
          sd_rate: '10', sd_amount: '100', vat_rate: '15', vat_amount: '165',
          product: { id: 1, code: 'FG1', name: 'PP Chair', base_uom: 'PCS' },
        }],
      },
    }),
    vatReturnSummary: vi.fn().mockResolvedValue({
      period: { from: '2026-12-01', to: '2026-12-14' },
      sales: [{ treatment: 'standard', value: '1000', sd: '100', vat: '165', lines: 1 }],
      output: { sd: '100', vat: '165' },
      credit_notes: { count: 1, value: '200', sd: '20', vat: '33' },
      purchases: { value: '600', input_vat: '90', non_rebatable_vat: '0' },
      debit_notes: { count: 0, value: '0', vat: '0' },
      net: { output_vat: '132', input_vat: '90', vat_payable: '42', sd_payable: '80' },
    }),
  },
}))

import { Mushak63PrintPage } from './Mushak63PrintPage'
import { VatReturnSummaryPage } from './VatReturnSummaryPage'

function wrap(path: string, route: string, el: ReactNode) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[path]}>
        <Routes><Route path={route} element={el} /></Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

describe('Mushak 6.3 print', () => {
  it('shows seller and buyer BIN, line taxes and totals', async () => {
    wrap('/print/5', '/print/:id', <Mushak63PrintPage />)
    expect(await screen.findByText('INV-00005')).toBeInTheDocument()
    expect(screen.getByText('Mushak-6.3')).toBeInTheDocument()
    expect(screen.getByText('000123456-0101')).toBeInTheDocument()
    expect(screen.getByText(/000999888-0202/)).toBeInTheDocument()
    expect(screen.getByText('PP Chair')).toBeInTheDocument()
    expect(screen.getAllByText('1,265.00').length).toBeGreaterThan(0)
    expect(screen.getAllByText('165.00').length).toBeGreaterThan(0)
  })
})

describe('Mushak 9.1 summary', () => {
  it('shows net VAT and SD payable', async () => {
    wrap('/', '/', <VatReturnSummaryPage />)
    expect(await screen.findByText('Net VAT payable (output − input)')).toBeInTheDocument()
    expect(screen.getByText('42.00')).toBeInTheDocument()
    expect(screen.getByText('Standard-rated supplies')).toBeInTheDocument()
    expect(screen.getAllByText('80.00').length).toBeGreaterThan(0)
  })
})
