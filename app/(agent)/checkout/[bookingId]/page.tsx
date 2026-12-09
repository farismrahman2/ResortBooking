import Link from 'next/link'
import { notFound, redirect } from 'next/navigation'
import { ArrowLeft, Phone } from 'lucide-react'
import { Topbar } from '@/components/layout/Topbar'
import { Button } from '@/components/ui/Button'
import { MigrationErrorBanner } from '@/components/checkout/MigrationErrorBanner'
import { CheckoutSummary } from '@/components/checkout/CheckoutSummary'
import { PaymentForm } from '@/components/checkout/PaymentForm'
import { PayerCard } from '@/components/checkout/PayerPrompt'
import { FinalizeAndVoid } from '@/components/checkout/FinalizeAndVoid'
import { NoShowButton } from '@/components/checkout/NoShowButton'
import { DiscountButton } from '@/components/checkout/DiscountButton'
import { GuestCountAdjustButton } from '@/components/checkout/GuestCountAdjustButton'
import { StartCheckoutButton } from '@/components/checkout/StartCheckoutButton'
import { BookingChargesTab } from '@/components/checkout/BookingChargesTab'
import { CHECKOUT_STATUS_BADGE, CHECKOUT_STATUS_LABELS } from '@/components/checkout/labels'
import { getBookingDetailWithCheckout } from '@/lib/queries/checkout'
import { getBookingById } from '@/lib/queries/bookings'
import { listPaymentAccounts } from '@/lib/queries/payment-accounts'
import { isMissingRelation } from '@/lib/supabase/errors'
import { todayDhaka, addDaysIso } from '@/lib/dates'
import { calcChargesTotal, calcPaymentsTotal, calcNetDue } from '@/lib/checkout/totals'
import { getExtraGuestUnitPrice } from '@/lib/checkout/extras-pricing'
import {
  requirePermission,
  hasPermission,
  isAdmin as checkAdmin,
  getCurrentUserContext,
} from '@/lib/auth/permissions'
import { formatDate, formatDateRange } from '@/lib/formatters/dates'
import { formatBDT } from '@/lib/formatters/currency'

export const dynamic = 'force-dynamic'

interface PageProps {
  params: { bookingId: string }
}

export default async function CheckoutDetailPage({ params }: PageProps) {
  // Single nested-select pulls booking + checkout + charges + payments in
  // one DB round-trip; permission checks ride along on the cached
  // getCurrentUserContext. Errors are kept, not swallowed: `.catch(() => null)`
  // here used to turn ANY transient DB error into a 404 + a false "migration
  // missing" banner.
  const [bundleRes, canWrite, isAdmin, ctx] = await Promise.all([
    getBookingDetailWithCheckout(params.bookingId).then(
      (bundle) => ({ ok: true as const, bundle }),
      (err: unknown) => ({ ok: false as const, message: err instanceof Error ? err.message : String(err) }),
    ),
    hasPermission('checkout', 'write'),
    checkAdmin(),
    getCurrentUserContext(),
  ])
  // Destinations for the payment form — empty until migration 004 runs.
  const paymentAccounts = await listPaymentAccounts().catch(() => [])
  await requirePermission('checkout', 'read')

  let bundle = bundleRes.ok ? bundleRes.bundle : null
  let migrationError: string | null = null
  if (!bundleRes.ok) {
    // Only a genuinely missing table means "run the migration". Anything else
    // (network blip, RLS refusal) should surface as an error, not a fake 404.
    if (!isMissingRelation({ message: bundleRes.message })) {
      throw new Error(bundleRes.message)
    }
    migrationError = 'Checkout tables missing — apply migrations/checkout-module/000_create_checkout_tables.sql.'
    const fallback = await getBookingById(params.bookingId)
    if (fallback) bundle = { booking: fallback, checkout: null, charges: [], payments: [] }
  }

  const booking = bundle?.booking
  if (!booking) notFound()

  // Front desk is scoped to bookings within today − 3 days through today + 2
  // days (Dhaka calendar). Block direct URL access outside that window.
  if (ctx?.profile.role.slug === 'front_desk') {
    const today = todayDhaka()
    const maxIso = addDaysIso(today, 2)
    const minIso = addDaysIso(today, -3)
    if (booking.visit_date > maxIso || booking.visit_date < minIso) {
      redirect('/403?from=checkout')
    }
  }

  const checkout = bundle?.checkout ?? null
  const charges  = bundle?.charges  ?? []
  const payments = bundle?.payments ?? []

  const bookingTotal   = Number(booking.total)
  const advance        = Number(booking.advance_paid)
  const chargesTotal   = calcChargesTotal(charges)
  const paymentsTotal  = calcPaymentsTotal(payments)
  const discountAmount = Number(checkout?.discount_amount ?? 0)
  const netDue         = calcNetDue({
    bookingTotal,
    chargesTotal,
    advance,
    paymentsTotal,
    discountAmount,
  })

  const isLocked = checkout?.status === 'finalized' || checkout?.status === 'voided'
  // Who paid the bill — one payer per checkout (NULL on older checkouts).
  const booker = { name: booking.customer_name, phone: booking.customer_phone ?? null }
  const payer = { name: checkout?.payer_name ?? null, phone: checkout?.payer_phone ?? null, isBooker: !!checkout?.payer_is_booker }

  return (
    <div className="flex h-full flex-col">
      <Topbar title={`Checkout — ${booking.booking_number}`} subtitle={booking.customer_name} />

      <div className="flex-1 overflow-y-auto px-4 py-6 sm:px-6 space-y-5">
        {migrationError && <MigrationErrorBanner error={migrationError} />}

        {/* Back nav */}
        <div className="flex items-center justify-between">
          <Link href="/checkout" className="inline-flex items-center gap-1 text-sm text-gray-600 hover:text-violet-700">
            <ArrowLeft size={14} /> Back to list
          </Link>
          {checkout && (
            <span className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[10px] font-semibold ${CHECKOUT_STATUS_BADGE[checkout.status]}`}>
              {CHECKOUT_STATUS_LABELS[checkout.status]}
            </span>
          )}
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          {/* LEFT — Booking + Charges + Payments */}
          <div className="lg:col-span-2 space-y-5">
            {/* Guest header */}
            <div className="rounded-xl border border-gray-200 bg-white p-4 sm:p-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <p className="text-xs uppercase tracking-wider font-semibold text-gray-500">Guest</p>
                  <p className="mt-0.5 text-base font-semibold text-gray-900">{booking.customer_name}</p>
                  <p className="text-xs text-gray-500 inline-flex items-center gap-1.5">
                    <Phone size={11} /> {booking.customer_phone}
                  </p>
                </div>
                <div className="text-right">
                  <p className="text-xs uppercase tracking-wider font-semibold text-gray-500">Stay</p>
                  <p className="mt-0.5 text-sm text-gray-900">
                    {booking.check_out_date
                      ? formatDateRange(booking.visit_date, booking.check_out_date)
                      : `${formatDate(booking.visit_date)} (Daylong)`}
                  </p>
                  <p className="text-xs text-gray-500">
                    {booking.adults} adult{booking.adults === 1 ? '' : 's'}
                    {(booking.children_paid + booking.children_free) > 0
                      ? `, ${booking.children_paid + booking.children_free} children`
                      : ''}
                  </p>
                </div>
              </div>
              <div className="mt-3 grid grid-cols-2 sm:grid-cols-4 gap-3 border-t border-gray-100 pt-3 text-sm">
                <div>
                  <p className="text-[10px] uppercase font-semibold text-gray-500">Package</p>
                  <p className="text-gray-900 truncate" title={booking.package_snapshot?.name ?? ''}>
                    {booking.package_snapshot?.name ?? '—'}
                  </p>
                </div>
                <div>
                  <p className="text-[10px] uppercase font-semibold text-gray-500">Booking Total</p>
                  <p className="font-mono tabular-nums text-gray-900">{formatBDT(booking.total)}</p>
                </div>
                <div>
                  <p className="text-[10px] uppercase font-semibold text-gray-500">Advance Paid</p>
                  <p className="font-mono tabular-nums text-gray-900">{formatBDT(booking.advance_paid)}</p>
                </div>
                <div>
                  <p className="text-[10px] uppercase font-semibold text-gray-500">Booking Status</p>
                  <p className="text-gray-700 capitalize">{booking.status.replace('_', ' ')}</p>
                </div>
              </div>

              {/* Rooms */}
              {booking.rooms && booking.rooms.length > 0 && (
                <div className="mt-3 border-t border-gray-100 pt-3">
                  <p className="text-[10px] uppercase font-semibold text-gray-500 mb-1.5">Rooms</p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {booking.rooms.map((r) => (
                      <div key={r.id} className="rounded-lg border border-gray-200 bg-gray-50 px-2.5 py-1.5 text-xs">
                        <div className="flex items-baseline justify-between">
                          <span className="font-medium text-gray-900 capitalize">
                            {r.room_type.replace('_', ' ')}
                            {r.unit_price === 0 && (
                              <span className="ml-1.5 inline-flex items-center rounded-full bg-emerald-100 text-emerald-700 px-1.5 py-0.5 text-[9px] font-semibold uppercase">comp</span>
                            )}
                          </span>
                          <span className="font-mono tabular-nums text-gray-700">
                            {r.qty} × {formatBDT(Number(r.unit_price))}
                          </span>
                        </div>
                        {r.room_numbers && r.room_numbers.length > 0 && (
                          <p className="text-[10px] text-gray-500 mt-0.5">
                            Room {r.room_numbers.join(', ')}
                          </p>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Line items breakdown (per-night, drivers, kids, extras, etc.) */}
              {booking.line_items && booking.line_items.length > 0 && (
                <details className="mt-3 border-t border-gray-100 pt-3">
                  <summary className="text-[10px] uppercase font-semibold text-gray-500 cursor-pointer hover:text-gray-700">
                    Pricing breakdown ({booking.line_items.length} items)
                  </summary>
                  <table className="mt-2 w-full text-xs">
                    <tbody className="divide-y divide-gray-100">
                      {booking.line_items.map((li, i) => (
                        <tr key={i}>
                          <td className="py-1 text-gray-700">{li.label}</td>
                          <td className="py-1 text-right font-mono text-gray-500 tabular-nums whitespace-nowrap">
                            {li.qty} × {formatBDT(Number(li.unit_price))}
                            {li.nights ? ` × ${li.nights}n` : ''}
                          </td>
                          <td className="py-1 pl-3 text-right font-mono tabular-nums font-semibold text-gray-900 whitespace-nowrap">
                            {formatBDT(Number(li.subtotal))}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </details>
              )}
            </div>

            {/* Charges */}
            {!migrationError && (
              <div className="rounded-xl border border-gray-200 bg-white p-4 sm:p-5">
                <BookingChargesTab
                  bookingId={booking.id}
                  canWrite={canWrite}
                  checkoutStatus={checkout?.status ?? null}
                  charges={charges}
                  snapshot={booking.package_snapshot}
                  nights={booking.nights}
                  extraGuestRate={getExtraGuestUnitPrice(booking)}
                />
              </div>
            )}

            {/* Payments */}
            {!migrationError && checkout && (
              <div className="rounded-xl border border-gray-200 bg-white p-4 sm:p-5 space-y-3">
                <h3 className="text-sm font-semibold text-gray-900">Payments at Checkout</h3>
                {/* Phones: the payer sits right above the payments. */}
                <PayerCard className="lg:hidden" checkoutId={checkout.id} booker={booker} payer={payer} editable={canWrite && !isLocked} />
                <PaymentForm
                  checkoutId={checkout.id}
                  payments={payments}
                  accounts={paymentAccounts}
                  suggestedAmount={netDue > 0 ? netDue : undefined}
                  disabled={isLocked}
                  payer={payer}
                  booker={canWrite ? booker : undefined}
                />
              </div>
            )}
          </div>

          {/* RIGHT — Sticky bill summary + actions */}
          <div className="space-y-4 lg:sticky lg:top-4 lg:self-start">
            {/* Computers: the payer sits with the summary. */}
            {!migrationError && checkout && (
              <PayerCard className="hidden lg:flex" checkoutId={checkout.id} booker={booker} payer={payer} editable={canWrite && !isLocked} />
            )}
            <CheckoutSummary
              bookingTotal={bookingTotal}
              advance={advance}
              chargesTotal={chargesTotal}
              paymentsTotal={paymentsTotal}
              netDue={netDue}
              discountAmount={discountAmount}
            />

            {checkout && canWrite && (
              <DiscountButton
                checkoutId={checkout.id}
                subtotal={bookingTotal + chargesTotal}
                current={{
                  amount: discountAmount,
                  pct:    Number(checkout.discount_pct ?? 0),
                  reason: checkout.discount_reason,
                }}
                disabled={isLocked}
              />
            )}

            {checkout && canWrite && (
              <GuestCountAdjustButton
                checkoutId={checkout.id}
                bookedAdults={booking.adults}
                bookedChildren={booking.children_paid + booking.children_free}
                current={{
                  adults:   checkout.actual_adults,
                  children: checkout.actual_children,
                  reason:   checkout.guest_reduction_reason,
                }}
                disabled={isLocked}
              />
            )}

            {checkout ? (
              <FinalizeAndVoid
                checkout={{
                  ...checkout,
                  booking,
                  charges,
                  payments,
                }}
                totals={{ bookingTotal, advance, chargesTotal, paymentsTotal, netDue }}
                isAdmin={isAdmin}
                canWrite={canWrite}
              />
            ) : canWrite ? (
              <StartCheckoutButton bookingId={booking.id} />
            ) : (
              <div className="rounded-xl border border-gray-200 bg-gray-50 p-3 text-xs text-gray-600">
                No checkout has been started for this booking yet.
              </div>
            )}

            {canWrite && (booking.status === 'confirmed' || booking.status === 'no_show') && (
              <NoShowButton
                bookingId={booking.id}
                bookingStatus={booking.status}
                advancePaid={advance}
                customerName={booking.customer_name}
              />
            )}

            {checkout?.refund_expense_id && (
              <div className="rounded-xl border border-teal-200 bg-teal-50 p-3 text-xs text-teal-900">
                Refund of <span className="font-mono font-bold">{formatBDT(Number(checkout.refund_amount))}</span>{' '}
                recorded as expense.{' '}
                <Link href={`/expenses/${checkout.refund_expense_id}`} className="underline font-semibold">
                  View expense →
                </Link>
              </div>
            )}

            {checkout?.status === 'voided' && (
              <div className="rounded-xl border border-gray-300 bg-gray-100 p-3 text-xs text-gray-700">
                <p className="font-semibold">Voided</p>
                {checkout.void_reason && <p className="mt-1 italic">Reason: {checkout.void_reason}</p>}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
