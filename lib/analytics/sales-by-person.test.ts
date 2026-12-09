import { describe, expect, it } from 'vitest'
import { monthRange, nextMonth, prevMonth, salesByPerson, type SalesBookingRow } from './sales-by-person'

const b = (over: Partial<SalesBookingRow>): SalesBookingRow => ({
  visit_date: '2026-12-10', sales_employee_id: 'a', status: 'confirmed', total: 10000, advance_paid: 0, ...over,
})
const NAMES = new Map([['a', 'Shakibul'], ['b', 'Shible'], ['c', 'Farid']])

describe('who brought in how much', () => {
  it('credits each booking to its sales person, in the month of the visit', () => {
    const r = salesByPerson('2026-12', [
      b({}), b({ total: 5000 }), b({ sales_employee_id: 'b', total: 20000 }),
      b({ visit_date: '2027-01-02', total: 99999 }),             // next month: not counted
    ], NAMES)
    expect(r.rows.map((x) => [x.name, x.bookings, x.revenue])).toEqual([['Shible', 1, 20000], ['Shakibul', 2, 15000]])
    expect(r.total).toMatchObject({ bookings: 3, revenue: 35000 })
    expect(r.rows[0].share).toBe(57.1)
  })

  it('a no-show counts only its advance; cancelled counts nothing', () => {
    const r = salesByPerson('2026-12', [
      b({ status: 'no_show', total: 30000, advance_paid: 6000 }),
      b({ status: 'cancelled', total: 50000 }),
    ], NAMES)
    expect(r.rows).toHaveLength(1)
    expect(r.rows[0]).toMatchObject({ bookings: 1, revenue: 6000 })
  })

  it('compares with last month, keeps people who sold nothing this month, and lists no sales person last', () => {
    const r = salesByPerson('2026-12', [
      b({ total: 15000 }), b({ visit_date: '2026-11-20', total: 10000 }),
      b({ sales_employee_id: 'c', visit_date: '2026-11-05', total: 8000 }),
      b({ sales_employee_id: null, total: 40000 }),
    ], NAMES)
    expect(r.rows.map((x) => x.name)).toEqual(['Shakibul', 'Farid', 'No sales person'])
    expect(r.rows[0]).toMatchObject({ lastRevenue: 10000, changePct: 50 })
    expect(r.rows[1]).toMatchObject({ bookings: 0, revenue: 0, lastRevenue: 8000, changePct: -100 })
    expect(r.rows[2].changePct).toBeNull()                       // nothing last month
    expect(r.total).toMatchObject({ revenue: 55000, lastRevenue: 18000 })
  })

  it('month helpers cross the year', () => {
    expect(prevMonth('2027-01')).toBe('2026-12')
    expect(nextMonth('2026-12')).toBe('2027-01')
    expect(monthRange('2027-02')).toEqual({ from: '2027-02-01', to: '2027-02-28' })
  })
})
