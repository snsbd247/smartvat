import { fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { describe, expect, it, vi } from 'vitest'

const invoice = vi.fn().mockResolvedValue({ id: 9, inv_no: 'INV-00009' })
vi.mock('../../shared/lib/resources', () => ({
  Customers: { list: vi.fn().mockResolvedValue([{ id: 1, code: 'C1', name: 'Big Buyer Ltd' }]) },
  Products: { list: vi.fn().mockResolvedValue([{ id: 3, code: 'FG1', name: 'PP Chair' }]) },
  PriceDeclarations: { currentMap: vi.fn().mockResolvedValue({}) },
  Sales: { invoice: (...a: unknown[]) => invoice(...a) },
}))

import { SalesInvoicePage } from './SalesInvoicePage'

describe('Sales invoice form', () => {
  it('previews SD and VAT, posts the rates and offers the Mushak 6.3 print', async () => {
    render(
      <QueryClientProvider client={new QueryClient()}>
        <MemoryRouter><SalesInvoicePage /></MemoryRouter>
      </QueryClientProvider>,
    )
    await screen.findByText('Big Buyer Ltd')
    fireEvent.change(screen.getAllByRole('combobox')[0], { target: { value: '1' } })
    await screen.findByText('PP Chair')
    fireEvent.change(screen.getAllByRole('combobox')[1], { target: { value: '3' } })
    fireEvent.change(screen.getByPlaceholderText('Qty'), { target: { value: '10' } })
    fireEvent.change(screen.getByPlaceholderText('Price'), { target: { value: '100' } })
    fireEvent.change(screen.getByPlaceholderText('SD %'), { target: { value: '10' } })

    expect(screen.getByText('৳ 1,265.00')).toBeInTheDocument() // 1000 + SD 100 + VAT 165

    fireEvent.click(screen.getByText('Post Sales Invoice'))
    expect(await screen.findByText('Print Mushak 6.3 tax invoice INV-00009')).toBeInTheDocument()
    expect(invoice.mock.calls[0][0].lines[0]).toMatchObject({ qty: 10, unit_price: 100, line_total: 1000, sd_rate: 10, vat_rate: 15 })
  })
})
