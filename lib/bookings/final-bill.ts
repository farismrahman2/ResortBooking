import { calcChargesTotal, calcNetDue } from '@/lib/checkout/totals'

/**
 * A booking's bill as it stands after checkout: the booking total plus extras
 * charged at checkout (extra guests, food, activities) less the checkout
 * discount, against the advance plus what was paid at checkout. Without this
 * the bookings list showed only the original booking — a guest who paid every
 * extra at checkout still looked like they owed the booking balance.
 */
export interface FinalBill {
  /** Extras charged at checkout. */
  extras:           number
  checkoutDiscount: number
  /** Booking total + extras − checkout discount. */
  finalTotal:       number
  /** Advance + payments at checkout. */
  paid:             number
  /** Still owed (0 when settled). */
  due:              number
  /** Paid more than the bill — to refund. */
  refund:           number
  /** 'draft' | 'finalized' | null (no checkout started). */
  checkoutStatus:   string | null
}

interface CheckoutLike {
  status?:          string | null
  discount_amount?: number | string | null
  charges?:         Array<{ amount?: number | string | null; quantity?: number | string | null; unit_price?: number | string | null }> | null
  payments?:        Array<{ amount?: number | string | null }> | null
}

export function finalBill(b: {
  status?: string | null; total?: number | null; advance_paid?: number | null
  checkout?: CheckoutLike | CheckoutLike[] | null
}): FinalBill {
  const total   = Number(b.total ?? 0)
  const advance = Number(b.advance_paid ?? 0)
  const raw     = Array.isArray(b.checkout) ? b.checkout[0] : b.checkout
  // A voided checkout was undone — treat it as none.
  const co      = raw && raw.status !== 'voided' ? raw : null

  const extras           = co ? calcChargesTotal((co.charges ?? []) as never[]) : 0
  const checkoutDiscount = co ? Number(co.discount_amount ?? 0) : 0
  const payments         = co ? (co.payments ?? []).reduce((s, p) => s + Number(p.amount ?? 0), 0) : 0

  // A no-show keeps only the advance; nothing more is owed or refunded.
  if (b.status === 'no_show') {
    return { extras: 0, checkoutDiscount: 0, finalTotal: advance, paid: advance, due: 0, refund: 0, checkoutStatus: co?.status ?? null }
  }
  const net = calcNetDue({ bookingTotal: total, chargesTotal: extras, advance, paymentsTotal: payments, discountAmount: checkoutDiscount })
  return {
    extras, checkoutDiscount,
    finalTotal: Math.round((total + extras - checkoutDiscount) * 100) / 100,
    paid: Math.round((advance + payments) * 100) / 100,
    due: net > 0.5 ? net : 0,
    refund: net < -0.5 ? -net : 0,
    checkoutStatus: co?.status ?? null,
  }
}
