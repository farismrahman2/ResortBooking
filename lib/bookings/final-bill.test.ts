import { describe, expect, it } from 'vitest'
import { finalBill } from './final-bill'

describe('a booking bill after checkout', () => {
  it('adds extra guests charged at checkout and counts checkout payments (GCR-B-2026-1555)', () => {
    const f = finalBill({
      status: 'checked_out', total: 27300, advance_paid: 5000,
      checkout: [{ status: 'finalized', discount_amount: '0.00', charges: [{ amount: '21450.00', quantity: 11, unit_price: 1950 }], payments: [{ amount: '43750.00' }] }],
    })
    expect(f).toMatchObject({ extras: 21450, finalTotal: 48750, paid: 48750, due: 0, refund: 0, checkoutStatus: 'finalized' })
  })

  it('no checkout yet: the booking balance is still owed', () => {
    expect(finalBill({ status: 'confirmed', total: 20000, advance_paid: 5000, checkout: null }))
      .toMatchObject({ extras: 0, finalTotal: 20000, paid: 5000, due: 15000 })
  })

  it('applies the checkout discount and shows an overpayment as a refund', () => {
    expect(finalBill({ status: 'checked_out', total: 10000, advance_paid: 2000,
      checkout: { status: 'finalized', discount_amount: 500, charges: [], payments: [{ amount: 9000 }] } }))
      .toMatchObject({ finalTotal: 9500, paid: 11000, due: 0, refund: 1500 })
  })

  it('ignores a voided checkout and keeps only the advance on a no-show', () => {
    expect(finalBill({ status: 'confirmed', total: 8000, advance_paid: 0, checkout: { status: 'voided', charges: [{ amount: 999 }], payments: [] } }).finalTotal).toBe(8000)
    expect(finalBill({ status: 'no_show', total: 30000, advance_paid: 6000 })).toMatchObject({ finalTotal: 6000, due: 0 })
  })
})
