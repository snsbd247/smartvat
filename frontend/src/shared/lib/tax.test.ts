import { describe, expect, it } from 'vitest'
import { lineTax, money, monthRange, round2 } from './tax'
import { apiError } from './errors'

describe('Mushak 6.3 tax arithmetic', () => {
  it('computes SD on value and VAT on value + SD', () => {
    expect(lineTax(1000, 10, 15)).toEqual({ sd: 100, vat: 165, total: 1265 })
  })
  it('handles no SD and zero-rated lines', () => {
    expect(lineTax(200, 0, 15)).toEqual({ sd: 0, vat: 30, total: 230 })
    expect(lineTax(200, 0, 0)).toEqual({ sd: 0, vat: 0, total: 200 })
  })
  it('rounds to the paisa', () => {
    expect(round2(1.005)).toBe(1.01)
    expect(lineTax(33.33, 0, 7.5).vat).toBe(2.5)
  })
  it('formats money with two decimals', () => {
    expect(money(1265)).toBe('1,265.00')
    expect(money('99.5')).toBe('99.50')
    expect(money(null)).toBe('0.00')
  })
  it('gives the current month range', () => {
    expect(monthRange(new Date(2026, 11, 14))).toEqual({ from: '2026-12-01', to: '2026-12-14' })
  })
})

describe('apiError', () => {
  it('prefers the first validation message', () => {
    expect(apiError({ response: { data: { message: 'x', errors: { qty: ['Qty is too high.'] } } } })).toBe('Qty is too high.')
  })
  it('falls back to the message, then a generic text', () => {
    expect(apiError({ response: { data: { message: 'Period closed.' } } })).toBe('Period closed.')
    expect(apiError(new Error('boom'))).toBe('Something went wrong.')
  })
})
