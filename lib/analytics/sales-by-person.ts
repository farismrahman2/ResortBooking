import { bookingRevenue, type BookingRevenueRow } from '@/lib/reports/booking-revenue'

/**
 * Who brought in how much: bookings and revenue per Sales person for one
 * month, by the month of the stay / visit, with the previous month alongside.
 * Revenue is the booking total (a no-show counts only its forfeited advance;
 * cancelled bookings count nothing) — the same rule as every revenue report.
 */

export interface SalesBookingRow extends BookingRevenueRow {
  visit_date:        string
  sales_employee_id: string | null
}

export interface SalesPersonRow {
  /** Employee id, or null for bookings with no Sales person. */
  id:            string | null
  name:          string
  bookings:      number
  revenue:       number
  /** Share of the month's revenue, 0–100. */
  share:         number
  lastBookings:  number
  lastRevenue:   number
  /** Revenue change vs last month in %, null when last month was 0. */
  changePct:     number | null
}

export interface SalesByPerson {
  month:       string   // YYYY-MM
  lastMonth:   string
  rows:        SalesPersonRow[]
  total:       { bookings: number; revenue: number; lastBookings: number; lastRevenue: number; changePct: number | null }
}

/** "2026-12" → "2026-11". */
export function prevMonth(month: string): string {
  const [y, m] = month.split('-').map(Number)
  return m === 1 ? `${y - 1}-12` : `${y}-${String(m - 1).padStart(2, '0')}`
}

/** "2026-12" → "2027-01". */
export function nextMonth(month: string): string {
  const [y, m] = month.split('-').map(Number)
  return m === 12 ? `${y + 1}-01` : `${y}-${String(m + 1).padStart(2, '0')}`
}

/** First and last date of a month, inclusive. */
export function monthRange(month: string): { from: string; to: string } {
  const [y, m] = month.split('-').map(Number)
  const last = new Date(Date.UTC(y, m, 0)).getUTCDate()
  return { from: `${month}-01`, to: `${month}-${String(last).padStart(2, '0')}` }
}

const pct = (now: number, before: number) => (before > 0 ? Math.round(((now - before) / before) * 1000) / 10 : null)

export function salesByPerson(
  month: string,
  bookings: SalesBookingRow[],
  names: Map<string, string>,
): SalesByPerson {
  const lastMonth = prevMonth(month)
  const agg = new Map<string, { bookings: number; revenue: number; lastBookings: number; lastRevenue: number }>()
  const key = (id: string | null) => id ?? '__none'

  for (const b of bookings) {
    const m = b.visit_date.slice(0, 7)
    if (m !== month && m !== lastMonth) continue
    const rev = bookingRevenue(b)
    // Cancelled bookings (and quotes) bring nothing — leave them out of the counts too.
    if (rev === 0 && (b.status === 'cancelled' || !b.status)) continue
    const a = agg.get(key(b.sales_employee_id)) ?? { bookings: 0, revenue: 0, lastBookings: 0, lastRevenue: 0 }
    if (m === month) { a.bookings += 1; a.revenue += rev } else { a.lastBookings += 1; a.lastRevenue += rev }
    agg.set(key(b.sales_employee_id), a)
  }

  const totalRevenue = [...agg.values()].reduce((s, a) => s + a.revenue, 0)
  const rows: SalesPersonRow[] = [...agg.entries()].map(([k, a]) => {
    const id = k === '__none' ? null : k
    return {
      id,
      name: id ? names.get(id) ?? 'Unknown employee' : 'No sales person',
      ...a,
      share: totalRevenue > 0 ? Math.round((a.revenue / totalRevenue) * 1000) / 10 : 0,
      changePct: pct(a.revenue, a.lastRevenue),
    }
  })
  // Highest this month first; people with nothing this month go to the bottom
  // (ordered by last month), and "No sales person" is always last.
  rows.sort((x, y) => {
    if ((x.id === null) !== (y.id === null)) return x.id === null ? 1 : -1
    return y.revenue - x.revenue || y.lastRevenue - x.lastRevenue || x.name.localeCompare(y.name)
  })

  const sum = (f: (r: SalesPersonRow) => number) => rows.reduce((s, r) => s + f(r), 0)
  const total = {
    bookings: sum((r) => r.bookings), revenue: sum((r) => r.revenue),
    lastBookings: sum((r) => r.lastBookings), lastRevenue: sum((r) => r.lastRevenue),
    changePct: null as number | null,
  }
  total.changePct = pct(total.revenue, total.lastRevenue)
  return { month, lastMonth, rows, total }
}
