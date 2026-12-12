import { listCashReceivers } from '@/lib/queries/advance-payments'
import { notFound, redirect } from 'next/navigation'
import { requireRecordAccess } from '@/lib/auth/permissions'
import { Topbar } from '@/components/layout/Topbar'
import { QuoteForm } from '@/components/quotes/QuoteForm'
import { getQuoteById } from '@/lib/queries/quotes'
import { getActivePackagesWithPrices } from '@/lib/queries/packages'
import { getRoomInventory, getSettings, getHolidayDates } from '@/lib/queries/settings'
import { listSalesEmployees } from '@/lib/queries/employees'
import { listAccounts } from '@/lib/queries/crm'
import type { CorporateAccountOption } from '@/components/quotes/CorporateBookingFields'
import type { SalesEmployee } from '@/lib/supabase/types'

export const dynamic = 'force-dynamic'

const ROOM_LABELS: Record<string, string> = {
  cottage:        'Cottage',
  eco_deluxe:      'Eco Deluxe',
  deluxe:          'Deluxe',
  superior_deluxe: 'Superior Deluxe',
  premium_deluxe:  'Premium Deluxe',
  premium:        'Premium',
  super_premium:  'Super Premium',
  tree_house:     'Tree House',
  villa_2br:     'Two-bedroom Villa',
  pool_villa:    'Pool-Side Main Villa',
  super_premium_canopy: 'Super Premium Canopy',
  premium_deluxe_canopy: 'Premium Deluxe Canopy',
  deluxe_canopy: 'Deluxe Canopy',
  conference_room: 'Conference Room',
}

interface PageProps {
  params: { id: string }
}

export default async function EditQuotePage({ params }: PageProps) {
  const [quote, packages, rooms, settings, holidays] = await Promise.all([
    getQuoteById(params.id),
    getActivePackagesWithPrices(),
    getRoomInventory(),
    getSettings(),
    getHolidayDates(),
  ])

  if (!quote) notFound()
  // Corporate Sales open only what they made.
  await requireRecordAccess((quote as { created_by?: string | null }).created_by)

  // Draft and sent quotes are always editable. A `confirmed` quote is also
  // editable ONLY while it hasn't been converted to a booking yet — this is
  // the recovery path when a pre-picked room gets taken by someone else at
  // convert time. Once converted, the booking is the source of truth.
  const isEditable =
    ['draft', 'sent'].includes(quote.status) ||
    (quote.status === 'confirmed' && !quote.converted_to_booking_id)
  if (!isEditable) {
    redirect(`/quotes/${params.id}`)
  }

  // Pricing uses only dates marked to charge the holiday rate.
  const holidayDates = holidays.filter((h) => h.holiday_rate !== false).map((h) => h.date)

  // Map stored quote_rooms → RoomSelection[]
  const prefilledRooms = quote.rooms.map((r) => ({
    room_type:    r.room_type,
    display_name: ROOM_LABELS[r.room_type] ?? r.room_type.replace(/_/g, ' '),
    qty:          r.qty,
    unit_price:   r.unit_price,
    room_numbers: r.room_numbers ?? [],
    evening_rooms: r.evening_rooms ?? [],
  }))

  // Recover flat discount from the stored effective discount
  const storedPct       = (quote as any).discount_pct ?? 0
  const storedPctAmount = Math.round(quote.subtotal * storedPct / 100)
  const flatDiscount    = Math.max(0, quote.discount - storedPctAmount)

  const initialValues = {
    customer_name:      quote.customer_name,
    customer_phone:     quote.customer_phone,
    customer_notes:     quote.customer_notes ?? '',
    // A day-only group's primary snapshot IS its day package.
    package_id:         quote.package_type === 'group' && quote.package_snapshot.type === 'daylong'
                          ? '' : quote.package_snapshot.package_id,
    day_package_id:     quote.package_type === 'group'
                          ? (quote.day_package_snapshot?.package_id
                             ?? (quote.package_snapshot.type === 'daylong' ? quote.package_snapshot.package_id : null))
                          : null,
    days:               (quote.days ?? []).map((d) => ({
                          day_date: d.day_date, stay_kind: d.stay_kind,
                          adults: d.adults, adults_comp: d.adults_comp ?? 0,
                          children_paid: d.children_paid, children_free: d.children_free,
                          drivers: d.drivers, extra_beds: d.extra_beds ?? 0, notes: d.notes ?? null,
                          rooms: (d.rooms ?? []).map((r) => ({
                            room_type: r.room_type, qty: r.qty, unit_price: r.unit_price, room_numbers: r.room_numbers ?? [],
                            evening_rooms: r.evening_rooms ?? [],
                          })),
                        })),
    package_type:       quote.package_type,
    visit_date:         quote.visit_date,
    check_out_date:     quote.check_out_date ?? '',
    adults:             quote.adults,
    children_paid:      quote.children_paid,
    children_free:      quote.children_free,
    drivers:            quote.drivers,
    extra_beds:         quote.extra_beds,
    rooms:              prefilledRooms,
    discount:           flatDiscount,
    discount_pct:       storedPct,
    service_charge_pct: quote.service_charge_pct ?? 0,
    vat_pct:            quote.vat_pct ?? 0,
    advance_required:   quote.advance_required,
    advance_paid:       quote.advance_paid,
    advance_method:     ((quote as { advance_method?: 'bkash' | 'bank_transfer' | 'cash' }).advance_method ?? 'bkash'),
    advance_received_by_employee_id: (quote as any).advance_received_by_employee_id ?? null,
    advance_received_by_name:        (quote as any).advance_received_by_name ?? null,
    sales_employee_id:  (quote as any).sales_employee_id ?? null,
    is_corporate:         (quote as any).is_corporate ?? false,
    company_name:         (quote as any).company_name ?? null,
    corporate_account_id: (quote as any).corporate_account_id ?? null,
  }

  const initialExtraItems = (quote as any).extra_items ?? []

  let salesEmployees: SalesEmployee[] = []
  try { salesEmployees = await listSalesEmployees() } catch { salesEmployees = [] }

  let corporateAccounts: CorporateAccountOption[] = []
  try {
    const accs = await listAccounts({ ownerView: 'all' })
    corporateAccounts = accs.map((a) => ({ id: a.id, company_name: a.company_name, account_code: a.account_code }))
  } catch { corporateAccounts = [] }
  const cashReceivers = await listCashReceivers().catch(() => [])

  return (
    <div className="flex h-full flex-col">
      <Topbar
        title={`Edit ${quote.quote_number}`}
        subtitle="Update quote details and pricing"
      />
      <div className="flex-1 overflow-y-auto px-6 py-6">
        <QuoteForm
          packages={packages}
          rooms={rooms}
          holidayDates={holidayDates}
          settings={settings}
          salesEmployees={salesEmployees}
          corporateAccounts={corporateAccounts}
          cashReceivers={cashReceivers}
          quoteId={params.id}
          initialValues={initialValues}
          initialExtraItems={initialExtraItems}
        />
      </div>
    </div>
  )
}
