import { render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { describe, expect, it, vi } from 'vitest'

const returnForm = vi.fn()
vi.mock('../../shared/lib/resources', () => ({ Vat: { returnForm: (...a: unknown[]) => returnForm(...a) } }))

import { Mushak91PrintPage } from './Mushak91PrintPage'

const base = {
  taxpayer: { name: 'Acme Plastics Ltd', bin: '000123456-0101', address: 'Dhaka', phone: null, email: null },
  period: { from: '2026-11-01', to: '2026-11-30' },
  parts: [{
    part: 'Part A',
    notes: [{ id: 1, code: 'N1', title: 'Configured note', subform: null, legal_ref: 'r', verified: true, count: 1, value: '1000', sd: '100', vat: '165' }],
    totals: { value: '1000', sd: '100', vat: '165' },
  }],
  ledger: { output_vat: '165', input_vat: '0', vat_payable: '165', sd_payable: '100', sd_output: '100', non_rebatable_vat: '0' },
}

function show() {
  return render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <MemoryRouter initialEntries={['/print/mushak-9-1?from=2026-11-01&to=2026-11-30']}>
        <Routes><Route path="/print/mushak-9-1" element={<Mushak91PrintPage />} /></Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

describe('Mushak 9.1 return form', () => {
  it('lays out the configured parts and notes with value, SD and VAT', async () => {
    returnForm.mockResolvedValue({ ...base, status: 'ready', issues: [], review_required: { count: 0, value: '0', sd: '0', vat: '0' } })
    show()
    expect(await screen.findByText('Configured note')).toBeInTheDocument()
    expect(returnForm).toHaveBeenCalledWith('2026-11-01', '2026-11-30')
    expect(screen.getByText('000123456-0101')).toBeInTheDocument()
    expect(screen.getByText('Total — Part A')).toBeInTheDocument()
    expect(screen.queryByText('DRAFT')).not.toBeInTheDocument()
  })

  it('marks the return as draft and lists what blocks it', async () => {
    returnForm.mockResolvedValue({
      ...base, status: 'draft', issues: ['1 line(s) have no verified note mapping (review required).'],
      review_required: { count: 1, value: '500', sd: '0', vat: '75' },
    })
    show()
    expect(await screen.findByText('DRAFT')).toBeInTheDocument()
    expect(screen.getByRole('alert')).toHaveTextContent('no verified note mapping')
    expect(screen.getByText(/Not yet classified to a verified note/)).toBeInTheDocument()
  })
})
