import { createClient } from '@/lib/supabase/server'
import { selectWithOptionalEmbed } from '@/lib/supabase/optional-embed'
import { calcChargesTotal, calcNetDue } from '@/lib/checkout/totals'
import { todayDhaka, addDaysIso, daysBetweenIso } from '@/lib/dates'
import type {
  CheckoutRow,
  CheckoutWithFull,
  CheckoutChargeWithRefs,
  CheckoutPaymentRow,
  BookingRow,
  BookingWithRooms,
  CheckoutStatus,
} from '@/lib/supabase/types'

function coerceCheckout(r: any): CheckoutRow {
  return {
    ...r,
    advance_amount: Number(r.advance_amount ?? 0),
    charges_total:  Number(r.charges_total ?? 0),
    payments_total: Number(r.payments_total ?? 0),
    net_due:        Number(r.net_due ?? 0),
    refund_amount:  Number(r.refund_amount ?? 0),
  }
}

function coerceCharge(r: any): CheckoutChargeWithRefs {
  return {
    ...r,
    quantity:   Number(r.quantity ?? 0),
    unit_price: Number(r.unit_price ?? 0),
    amount:     Number(r.amount ?? 0),
  }
}

function coercePayment(r: any): CheckoutPaymentRow {
  return { ...r, amount: Number(r.amount ?? 0) }
}

/**
 * Single-round-trip data fetch for `/checkout/[bookingId]`. Pulls booking
 * (full row including jsonb), booking_rooms, checkout (if any), checkout
 * charges (with category + item refs), and payments — all in one nested
 * Supabase query.
 *
 * Replaces the previous chain of getBookingById → getCheckoutByBooking →
 * Promise.all([charges, payments]) which was 3 sequential round-trips.
 */
export async function getBookingDetailWithCheckout(bookingId: string): Promise<{
  booking:  BookingWithRooms
  checkout: CheckoutRow | null
  charges:  CheckoutChargeWithRefs[]
  payments: CheckoutPaymentRow[]
} | null> {
  const supabase = createClient()
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const db = supabase as any
  const CHECKOUT_EMBED = `
      checkouts (
        *,
        charges:checkout_charges (
          *,
          category:charge_categories!inner (id, slug, display_name),
          charge_item:charge_items (id, name)
        ),
        payments:checkout_payments (*)
      )`
  const { data, error } = await selectWithOptionalEmbed<any>(  // eslint-disable-line @typescript-eslint/no-explicit-any
    (select) => db.from('bookings').select(select).eq('id', bookingId).maybeSingle(),
    `*, booking_rooms(*), booking_days(*, rooms:booking_day_rooms(*)), ${CHECKOUT_EMBED}`,
    `*, booking_rooms(*), ${CHECKOUT_EMBED}`,
  )
  if (error) throw new Error(`getBookingDetailWithCheckout: ${(error as { message?: string }).message}`)
  if (!data) return null

  const { checkouts, ...bookingFields } = data as any  // eslint-disable-line @typescript-eslint/no-explicit-any
  // checkouts comes back as an array (1:N relationship on bookings → checkouts).
  // There's a UNIQUE constraint on booking_id so it's effectively 0–1 rows.
  const checkoutRaw: any = Array.isArray(checkouts) ? checkouts[0] ?? null : checkouts ?? null  // eslint-disable-line @typescript-eslint/no-explicit-any
  const booking: BookingWithRooms = {
    ...bookingFields,
    rooms: bookingFields.booking_rooms ?? [],
    days:  bookingFields.package_type === 'group' ? (bookingFields.booking_days ?? []) : undefined,
  }

  if (!checkoutRaw) {
    return { booking, checkout: null, charges: [], payments: [] }
  }
  const charges  = (checkoutRaw.charges ?? []) as any[]   // eslint-disable-line @typescript-eslint/no-explicit-any
  const payments = (checkoutRaw.payments ?? []) as any[]  // eslint-disable-line @typescript-eslint/no-explicit-any
  // Sort to match the previous order (added_at / paid_at ascending)
  charges.sort((a, b) => (a.added_at ?? '').localeCompare(b.added_at ?? ''))
  payments.sort((a, b) => (a.paid_at ?? '').localeCompare(b.paid_at ?? ''))
  return {
    booking,
    checkout: coerceCheckout(checkoutRaw),
    charges:  charges.map(coerceCharge),
    payments: payments.map(coercePayment),
  }
}

export async function getCheckoutByBooking(bookingId: string): Promise<CheckoutRow | null> {
  const supabase = createClient()
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const db = supabase as any
  const { data } = await db
    .from('checkouts')
    .select('*')
    .eq('booking_id', bookingId)
    .maybeSingle()
  return data ? coerceCheckout(data) : null
}

export async function getChargesByCheckout(checkoutId: string): Promise<CheckoutChargeWithRefs[]> {
  const supabase = createClient()
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const db = supabase as any
  const { data, error } = await db
    .from('checkout_charges')
    .select(`
      *,
      category:charge_categories!inner (id, slug, display_name),
      charge_item:charge_items (id, name)
    `)
    .eq('checkout_id', checkoutId)
    .order('added_at', { ascending: true })
  if (error) throw new Error(`getChargesByCheckout: ${error.message}`)
  return (data ?? []).map(coerceCharge)
}

export async function getPaymentsByCheckout(checkoutId: string): Promise<CheckoutPaymentRow[]> {
  const supabase = createClient()
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const db = supabase as any
  const { data, error } = await db
    .from('checkout_payments')
    .select('*')
    .eq('checkout_id', checkoutId)
    .order('paid_at', { ascending: true })
  if (error) throw new Error(`getPaymentsByCheckout: ${error.message}`)
  return (data ?? []).map(coercePayment)
}

/**
 * Full join used by /checkout/[bookingId] and the PDF invoice route.
 */
export async function getCheckoutFull(bookingId: string): Promise<CheckoutWithFull | null> {
  const supabase = createClient()
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const db = supabase as any

  const { data: booking } = await db
    .from('bookings')
    .select('*')
    .eq('id', bookingId)
    .maybeSingle()
  if (!booking) return null

  const { data: checkout } = await db
    .from('checkouts')
    .select('*')
    .eq('booking_id', bookingId)
    .maybeSingle()
  if (!checkout) return null

  const [charges, payments] = await Promise.all([
    getChargesByCheckout(checkout.id),
    getPaymentsByCheckout(checkout.id),
  ])

  return {
    ...coerceCheckout(checkout),
    booking: booking as BookingRow,
    charges,
    payments,
  }
}

/**
 * Used by the booking detail Charges tab. Returns the existing draft if any,
 * otherwise null. The action layer creates one lazily on first charge add.
 */
export async function getDraftCheckoutForBooking(bookingId: string): Promise<CheckoutRow | null> {
  const supabase = createClient()
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const db = supabase as any
  const { data } = await db
    .from('checkouts')
    .select('*')
    .eq('booking_id', bookingId)
    .eq('status', 'draft')
    .maybeSingle()
  return data ? coerceCheckout(data) : null
}

/**
 * For the /checkout list page — returns all bookings in the relevant set,
 * optionally filtered by status. Result rows include the matching checkout
 * row (if any) so the list can show status, totals, etc.
 */
export interface CheckoutListRow {
  booking_id:    string
  booking_number: string
  customer_name:  string
  customer_phone: string
  visit_date:     string
  check_out_date: string | null
  package_type:   'daylong' | 'night' | 'group'
  total:          number
  advance_paid:   number
  remaining:      number
  booking_status: 'draft' | 'sent' | 'confirmed' | 'cancelled' | 'checked_out'
  checkout: CheckoutRow | null
  /** What the guest still owes, whether or not a checkout was ever started. */
  outstanding:  number
  /** Days since the guest left. 0 = left today, negative = still here. */
  days_overdue: number
}

/** How far back the Past due tab looks. */
export const PAST_DUE_WINDOW_DAYS = 30

export async function listCheckoutCandidates(opts: {
  filter?: 'today' | 'drafts' | 'finalized' | 'past_due' | 'all'
  /** Cap visit_date to this ISO date (inclusive). Used to scope front_desk to a near-term window. */
  maxVisitDate?: string
  /** Floor visit_date at this ISO date (inclusive). Used to scope front_desk to a recent window. */
  minVisitDate?: string
  /** Guest name, phone or booking number. Searches every past booking, not just the last 30 days. */
  search?: string
} = {}): Promise<CheckoutListRow[]> {
  const supabase = createClient()
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const db = supabase as any

  // Business dates in Asia/Dhaka: the UTC calendar is a day behind from
  // midnight to 6am local, which put "today's checkouts" on the wrong tab
  // exactly when the early shift starts.
  const today = todayDhaka()
  const thirtyDaysAgoIso = addDaysIso(today, -30)

  // Caller-supplied minVisitDate wins over the default 30-day floor (front desk
  // gets a tighter window). Pull all confirmed/checked-out bookings whose stay
  // overlaps the resulting window. We over-fetch slightly and filter in JS —
  // list size is small (single resort).
  // Past due ages from the day the guest LEFT, so the fetch has to reach
  // further back than 30 days on visit_date — a three-week stay that started
  // 40 days ago checked out well inside the window. 60 days covers any
  // realistic stay; the exact cut is applied on the departure date below.
  const isPastDue = opts.filter === 'past_due'
  const term = (opts.search ?? '').trim().replace(/[%,()*]/g, ' ').trim()
  const fromIso = isPastDue
    ? addDaysIso(today, -(PAST_DUE_WINDOW_DAYS * 2))
    // A search reaches all history (a guest asking for last year's bill);
    // a caller's own floor (the front desk window) still applies.
    : (opts.minVisitDate ?? (term ? '1900-01-01' : thirtyDaysAgoIso))
  let query = db
    .from('bookings')
    .select(`
      id, booking_number, customer_name, customer_phone, visit_date, check_out_date,
      package_type, total, advance_paid, remaining, status
    `)
    .in('status', ['confirmed', 'checked_out'])
    .gte('visit_date', fromIso)
    .order('visit_date', { ascending: false })
    // ~110 bookings a month, so a 60-day window needs well over the default.
    .limit(isPastDue ? 500 : 200)
  if (opts.maxVisitDate) query = query.lte('visit_date', opts.maxVisitDate)
  if (term) {
    // Also find the checkout by who paid the bill (payer's name or phone).
    const digits = term.replace(/\D/g, '')
    const payerOr = [`payer_name.ilike.%${term}%`, ...(digits.length >= 4 ? [`payer_phone.ilike.%${digits}%`] : [])].join(',')
    const { data: byPayer } = await db.from('checkouts').select('booking_id').or(payerOr).limit(200)
    const payerIds = ((byPayer ?? []) as Array<{ booking_id: string }>).map((r) => r.booking_id)
    query = query.or([
      `customer_name.ilike.%${term}%`, `customer_phone.ilike.%${term}%`, `booking_number.ilike.%${term}%`,
      ...(payerIds.length ? [`id.in.(${payerIds.join(',')})`] : []),
    ].join(','))
  }
  const { data: bookings } = await query

  const ids = (bookings ?? []).map((b: any) => b.id) as string[]
  const checkoutsByBooking = new Map<string, CheckoutRow>()
  if (ids.length > 0) {
    const { data: checkoutRows } = await db.from('checkouts').select('*').in('booking_id', ids)
    for (const c of (checkoutRows ?? []) as any[]) {
      checkoutsByBooking.set(c.booking_id, coerceCheckout(c))
    }
  }

  // charges_total / payments_total on the checkout row are snapshots written
  // at FINALIZE — on a draft they are still 0, so the list's Net Due ignored
  // every charge added and payment taken so far. Sum them live for drafts.
  const draftIds = [...checkoutsByBooking.values()]
    .filter((c) => c.status === 'draft')
    .map((c) => c.id)
  const liveCharges  = new Map<string, number>()
  const livePayments = new Map<string, number>()
  if (draftIds.length > 0) {
    const [{ data: chargeRows }, { data: paymentRows }] = await Promise.all([
      db.from('checkout_charges').select('checkout_id, amount, quantity, unit_price').in('checkout_id', draftIds),
      db.from('checkout_payments').select('checkout_id, amount').in('checkout_id', draftIds),
    ])
    for (const r of (chargeRows ?? []) as any[]) {
      liveCharges.set(r.checkout_id, (liveCharges.get(r.checkout_id) ?? 0) + calcChargesTotal([r]))
    }
    for (const r of (paymentRows ?? []) as any[]) {
      livePayments.set(r.checkout_id, (livePayments.get(r.checkout_id) ?? 0) + Number(r.amount ?? 0))
    }
  }

  const rows: CheckoutListRow[] = (bookings ?? []).map((b: any) => {
    const c = checkoutsByBooking.get(b.id) ?? null
    // Override DB-generated net_due with the corrected formula that includes
    // booking.total AND the discount. For drafts, advance/charges/payments are
    // not snapshotted yet → use the live values. Mirrors lib/checkout/totals.ts::calcNetDue.
    if (c) {
      const isDraft        = c.status !== 'finalized'
      const bookingTotal   = Number(b.total ?? 0)
      const advance        = isDraft ? Number(b.advance_paid ?? 0) : c.advance_amount
      const chargesTotal   = isDraft ? (liveCharges.get(c.id) ?? 0) : c.charges_total
      const paymentsTotal  = isDraft ? (livePayments.get(c.id) ?? 0) : c.payments_total
      const discountAmount = Number(c.discount_amount ?? 0)
      c.charges_total  = chargesTotal
      c.payments_total = paymentsTotal
      c.net_due = calcNetDue({
        bookingTotal, chargesTotal, advance, paymentsTotal, discountAmount,
      })
    }

    // What is still owed, whether or not anyone started a checkout. A guest
    // who left with no checkout at all owes the booking less the advance —
    // and those are exactly the ones that get forgotten, so they must carry a
    // figure rather than a dash. A voided checkout is treated as no checkout.
    const outstanding = c && c.status !== 'voided'
      ? c.net_due
      : calcNetDue({
          bookingTotal:  Number(b.total ?? 0),
          chargesTotal:  0,
          advance:       Number(b.advance_paid ?? 0),
          paymentsTotal: 0,
        })

    const leftOn = (b.check_out_date ?? b.visit_date) as string
    return {
      outstanding,
      days_overdue: daysBetweenIso(leftOn, today),
      booking_id:     b.id,
      booking_number: b.booking_number,
      customer_name:  b.customer_name,
      customer_phone: b.customer_phone,
      visit_date:     b.visit_date,
      check_out_date: b.check_out_date,
      package_type:   b.package_type,
      total:          Number(b.total ?? 0),
      advance_paid:   Number(b.advance_paid ?? 0),
      remaining:      Number(b.remaining ?? 0),
      booking_status: b.status,
      checkout:       c,
    }
  })

  function effectiveCheckOutDate(r: CheckoutListRow): string {
    return r.check_out_date ?? r.visit_date   // daylong → visit_date IS check-out
  }

  switch (opts.filter ?? 'today') {
    case 'today':
      return rows.filter((r) => effectiveCheckOutDate(r) === today && r.checkout?.status !== 'finalized')
    case 'drafts':
      return rows.filter((r) => r.checkout?.status === 'draft')
    case 'finalized':
      // Checked out: the checkout was finalized (or the booking was closed as checked out).
      return rows.filter((r) => r.checkout?.status === 'finalized' || r.booking_status === 'checked_out')
    case 'past_due':
      // Guests who have LEFT and still owe. Today's departures are excluded —
      // they are not late, they are the desk's current work, and they already
      // have their own tab. Worst first: oldest, then largest.
      return rows
        .filter((r) =>
          r.days_overdue >= 1 &&
          r.days_overdue <= PAST_DUE_WINDOW_DAYS &&
          r.outstanding > 0.5)          // a paisa of rounding is not a debt
        .sort((a, b) => b.days_overdue - a.days_overdue || b.outstanding - a.outstanding)
    case 'all':
    default:
      return rows
  }
}

export async function getRecentFinalizedCount(): Promise<number> {
  const supabase = createClient()
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const db = supabase as any
  const { count } = await db
    .from('checkouts')
    .select('id', { count: 'exact', head: true })
    .eq('status', 'finalized')
  return count ?? 0
}

export type { CheckoutStatus }
