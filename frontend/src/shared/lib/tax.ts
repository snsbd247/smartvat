/**
 * Client-side mirror of the server's Mushak 6.3 arithmetic, for previews only —
 * the server recomputes and is authoritative.
 *   SD  = value × SD%
 *   VAT = (value + SD) × VAT%
 */
export function round2(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100
}

export function lineTax(value: number, sdRate: number, vatRate: number) {
  const sd = round2((value * sdRate) / 100)
  const vat = round2(((value + sd) * vatRate) / 100)
  return { sd, vat, total: round2(value + sd + vat) }
}

export function money(n: number | string | null | undefined): string {
  const v = Number(n ?? 0)
  return v.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
}

/** Today and the first day of this month as YYYY-MM-DD (local time). */
export function monthRange(today = new Date()): { from: string; to: string } {
  const pad = (x: number) => String(x).padStart(2, '0')
  const y = today.getFullYear()
  const m = pad(today.getMonth() + 1)
  return { from: `${y}-${m}-01`, to: `${y}-${m}-${pad(today.getDate())}` }
}
