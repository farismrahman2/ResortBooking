'use client'

import { CashReceiverField } from './CashReceiverField'
import { useState, useEffect, useCallback, useRef } from 'react'
import { useRouter } from 'next/navigation'
import { useForm, useWatch, Controller, type Control } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { Plus, Trash2 } from 'lucide-react'
import { CreateQuoteSchema, type CreateQuoteInput } from '@/lib/validators/quote'
import { createQuote, updateQuote } from '@/lib/actions/quotes'
import { calculateDaylong, calculateNight, calculateGroup, type CalculationResult, type RoomSelection } from '@/lib/engine/calculator'
import { GroupItineraryEditor } from '@/components/quotes/GroupItineraryEditor'
import { deriveGroupHeader } from '@/lib/bookings/group-itinerary'
import { itineraryLinesFor } from '@/lib/bookings/itinerary-lines'
import { itineraryLines, to12Hour, type ItineraryLine } from '@/lib/formatters/whatsapp'
import { internalHandoverLabel, guestHandoverLabel } from '@/lib/settings/handover'
import { getDayType } from '@/lib/formatters/dates'
import { Input } from '@/components/ui/Input'
import { NumberInput } from '@/components/ui/NumberInput'
import { Textarea } from '@/components/ui/Textarea'
import { Select } from '@/components/ui/Select'
import { Button } from '@/components/ui/Button'
import { Badge } from '@/components/ui/Badge'
import { WhatsAppLink } from '@/components/ui/WhatsAppLink'
import { PackageSelector } from '@/components/quotes/PackageSelector'
import { RoomSelector } from '@/components/quotes/RoomSelector'
import { isWholeDay } from '@/lib/config/rooms'
import { PercentInput } from '@/components/ui/PercentInput'
import { GuestInputs, type GuestValues } from '@/components/quotes/GuestInputs'
import { PricingBreakdown } from '@/components/quotes/PricingBreakdown'
import { DuplicateConfirmModal } from '@/components/quotes/DuplicateConfirmModal'
import { CorporateBookingFields, type CorporateAccountOption } from '@/components/quotes/CorporateBookingFields'
import { ReturningGuestBadge } from '@/components/qa/ReturningGuestBadge'
import { ROOM_NUMBERS, isComposite } from '@/lib/config/rooms'
import type { PackageWithPrices, RoomInventoryRow, SettingsMap, ExtraItem, RoomType } from '@/lib/supabase/types'
import type { DuplicateMatch } from '@/lib/queries/duplicate-bookings'
import type { SalesEmployee } from '@/lib/supabase/types'

interface QuoteFormProps {
  packages: PackageWithPrices[]
  rooms: RoomInventoryRow[]
  holidayDates: string[]
  settings: SettingsMap
  /** Active employees with is_sales=true. Empty array hides the dropdown. */
  salesEmployees?: SalesEmployee[]
  /** Active CRM corporate accounts. Empty array hides the picker (but the
   *  corporate-booking checkbox + free-text company name still work). */
  corporateAccounts?: CorporateAccountOption[]
  // Edit mode — when provided, form pre-fills and calls updateQuote
  quoteId?: string
  initialValues?: Partial<CreateQuoteInput>
  initialExtraItems?: ExtraItem[]
  /** Staff who can receive a cash advance. */
  cashReceivers?: Array<{ id: string; name: string; designation: string | null }>
}

const DAY_LABELS = {
  friday:  { label: 'Friday Rate', variant: 'warning' as const },
  holiday: { label: 'Holiday Rate', variant: 'danger' as const },
  weekday: { label: 'Weekday Rate', variant: 'default' as const },
}

export function QuoteForm({ packages, rooms, holidayDates, settings, salesEmployees, corporateAccounts, quoteId, initialValues, initialExtraItems, cashReceivers = [] }: QuoteFormProps) {
  const router = useRouter()
  const isEditMode = !!quoteId
  const [submitting,         setSubmitting]         = useState(false)
  const [errorMsg,           setErrorMsg]           = useState<string | null>(null)
  const [calcResult,         setCalcResult]         = useState<CalculationResult | null>(null)
  const [bookedRoomNumbers,    setBookedRoomNumbers]    = useState<string[]>([])
  const [noonRoomNumbers,      setNoonRoomNumbers]      = useState<string[]>([])
  const [eveningOnlyRoomNumbers,  setEveningOnlyRoomNumbers]  = useState<string[]>([])
  const [untilEveningRoomNumbers, setUntilEveningRoomNumbers] = useState<string[]>([])
  const [blockedReasons, setBlockedReasons] = useState<Record<string, string>>({})
  // Staff pickers show when the room really frees up; the WhatsApp draft
  // below shows the later time the guest is given.
  const handoverLabel      = internalHandoverLabel(settings)
  const guestHandoverText  = guestHandoverLabel(settings)
  const [extraItems,           setExtraItems]           = useState<ExtraItem[]>(initialExtraItems ?? [])
  const [roomAvailableAfterNoon, setRoomAvailableAfterNoon] = useState(false)
  // Duplicate detection — when set, the modal prompts for override
  const [duplicates,     setDuplicates]     = useState<DuplicateMatch[] | null>(null)
  const [pendingPayload, setPendingPayload] = useState<CreateQuoteInput | null>(null)

  // Separate complimentary rooms (unit_price=0) from paid rooms in initialValues
  // so RoomSelector only sees paid rooms
  // (A whole-day room is priced by hand, so a blank price is not a comp.)
  const paidInitialRooms = ((initialValues?.rooms ?? []) as RoomSelection[]).filter((r) => r.unit_price > 0 || isWholeDay(r.room_type))
  // Comp rooms track qty AND room_numbers (for fixed-number room types)
  type CompRoomRow = { qty: number; room_numbers: string[] }
  const compInitial: Record<string, CompRoomRow> = {}
  for (const r of (initialValues?.rooms ?? []) as RoomSelection[]) {
    if (r.unit_price === 0 && !isWholeDay(r.room_type)) {
      compInitial[r.room_type] = {
        qty: (compInitial[r.room_type]?.qty ?? 0) + r.qty,
        room_numbers: [...(compInitial[r.room_type]?.room_numbers ?? []), ...(r.room_numbers ?? [])],
      }
    }
  }
  const [compRoomData, setCompRoomData] = useState<Record<string, CompRoomRow>>(compInitial)

  const {
    register,
    handleSubmit,
    control,
    setValue,
    formState: { errors },
  } = useForm<CreateQuoteInput>({
    resolver: zodResolver(CreateQuoteSchema),
    defaultValues: {
      customer_name:    '',
      customer_phone:   '',
      customer_notes:   '',
      package_id:          '',
      package_type:        'daylong',
      visit_date:          '',
      check_out_date:      '',
      adults:              2,
      children_paid:       0,
      children_free:       0,
      drivers:             0,
      extra_beds:          0,
      discount:            0,
      discount_pct:        0,
      service_charge_pct:  0,
      vat_pct:             0,
      advance_required:    0,
      advance_paid:        0,
      advance_method:      'bkash',
      advance_received_by_employee_id: null,
      advance_received_by_name:        null,
      day_package_id:      null,
      days:                [],
      extra_items:         [],
      sales_employee_id:   null,
      is_corporate:         false,
      company_name:         null,
      corporate_account_id: null,
      // Spread initialValues last; rooms always overridden to paid-only list
      ...{ ...initialValues, rooms: paidInitialRooms },
    },
  })

  // Only the fields the pricing, pickers and preview depend on. watch() of
  // the whole form re-rendered all 1,400 lines on every keystroke — typing a
  // name or a note now leaves the form alone (the name and phone are watched
  // by the two small pieces that show them).
  const watchedArr = useWatch({ control, name: WATCHED_FIELDS })
  const watchedValues = Object.fromEntries(WATCHED_FIELDS.map((k, i) => [k, watchedArr[i]])) as Pick<CreateQuoteInput, WatchedField>
  const selectedPackageId = watchedValues.package_id
  const packageType = watchedValues.package_type
  const visitDate = watchedValues.visit_date
  const checkOutDate = watchedValues.check_out_date

  const selectedPackage = packages.find((p) => p.id === selectedPackageId) ?? null

  // Group itineraries: nights priced from package_id, day guests from day_package_id.
  const isGroup      = packageType === 'group'
  const days         = (watchedValues.days ?? []) as CreateQuoteInput['days']
  const dayPackageId = watchedValues.day_package_id ?? ''
  const nightPackage = isGroup ? (packages.find((p) => p.id === selectedPackageId && p.type === 'night') ?? null) : null
  const dayPackage   = isGroup ? (packages.find((p) => p.id === dayPackageId && p.type === 'daylong') ?? null) : null
  // The package whose name and timings head the message.
  const previewPackage = selectedPackage ?? dayPackage

  // When package changes, update package_type
  function handlePackageChange(pkg: PackageWithPrices | null | 'group') {
    if (!pkg) {
      setValue('package_id', '')
      return
    }
    if (pkg === 'group') {
      setValue('package_id', '')
      setValue('package_type', 'group')
      setValue('rooms', [])
      return
    }
    setValue('package_id', pkg.id)
    setValue('package_type', pkg.type)
    // Clear rooms when package changes
    setValue('rooms', [])
  }

  // A group's dates and headcount are derived from its itinerary. Keep the
  // form's header fields in step so validation and duplicate checks see them.
  useEffect(() => {
    if (!isGroup) return
    const h = deriveGroupHeader(days)
    if (!h) return
    setValue('visit_date', h.visit_date)
    setValue('check_out_date', h.check_out_date ?? '')
    setValue('adults', h.adults)
    setValue('children_paid', h.children_paid)
    setValue('children_free', h.children_free)
    setValue('drivers', h.drivers)
    setValue('extra_beds', h.extra_beds)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isGroup, JSON.stringify(days)])

  // Derive day type for badge display
  const dayType = visitDate
    ? getDayType(visitDate, holidayDates)
    : null

  // Live recalculation
  const recalculate = useCallback(() => {
    if (isGroup) {
      if (days.length === 0) { setCalcResult(null); return }
      const rates = (p: PackageWithPrices) => ({
        weekday_adult: p.weekday_adult, friday_adult: p.friday_adult, holiday_adult: p.holiday_adult,
        child_meal: p.child_meal, driver_price: p.driver_price, extra_person: p.extra_person, extra_bed: p.extra_bed,
      })
      try {
        setCalcResult(calculateGroup({
          segments:           days,
          nightRates:         nightPackage ? rates(nightPackage) : null,
          dayRates:           dayPackage ? rates(dayPackage) : null,
          holidayDates,
          discount:           watchedValues.discount,
          discount_pct:       watchedValues.discount_pct ?? 0,
          service_charge_pct: watchedValues.service_charge_pct ?? 0,
          vat_pct:            watchedValues.vat_pct ?? 0,
          advance_required:   watchedValues.advance_required,
          advance_paid:       watchedValues.advance_paid,
          extra_items:        extraItems,
        }))
      } catch {
        setCalcResult(null)   // a segment with no package to price it
      }
      return
    }
    if (!selectedPackage || !visitDate) {
      setCalcResult(null)
      return
    }

    const selectedRooms = (watchedValues.rooms ?? []) as RoomSelection[]
    // Night stays need at least one room to calculate; daylong can proceed with zero rooms
    if (packageType === 'night' && selectedRooms.length === 0) {
      setCalcResult(null)
      return
    }

    const rates = {
      weekday_adult:  selectedPackage.weekday_adult,
      friday_adult:   selectedPackage.friday_adult,
      holiday_adult:  selectedPackage.holiday_adult,
      child_meal:     selectedPackage.child_meal,
      driver_price:   selectedPackage.driver_price,
      extra_person:   selectedPackage.extra_person,
      extra_bed:      selectedPackage.extra_bed,
    }

    try {
      if (packageType === 'daylong') {
        const result = calculateDaylong({
          date:               new Date(visitDate + 'T00:00:00'),
          packageRates:       rates,
          rooms:              selectedRooms,
          adults:             watchedValues.adults,
          children_paid:      watchedValues.children_paid,
          children_free:      watchedValues.children_free,
          drivers:            watchedValues.drivers,
          holidayDates,
          discount:           watchedValues.discount,
          discount_pct:       watchedValues.discount_pct ?? 0,
          service_charge_pct: watchedValues.service_charge_pct ?? 0,
          vat_pct:            watchedValues.vat_pct ?? 0,
          advance_required:   watchedValues.advance_required,
          advance_paid:       watchedValues.advance_paid,
          extra_items:        extraItems,
        })
        setCalcResult(result)
      } else if (packageType === 'night' && checkOutDate && checkOutDate > visitDate) {
        const result = calculateNight({
          checkInDate:        new Date(visitDate + 'T00:00:00'),
          checkOutDate:       new Date(checkOutDate + 'T00:00:00'),
          packageRates:       rates,
          rooms:              selectedRooms,
          adults:             watchedValues.adults,
          children_paid:      watchedValues.children_paid,
          children_free:      watchedValues.children_free,
          drivers:            watchedValues.drivers,
          extra_beds:         watchedValues.extra_beds,
          holidayDates,
          discount:           watchedValues.discount,
          discount_pct:       watchedValues.discount_pct ?? 0,
          service_charge_pct: watchedValues.service_charge_pct ?? 0,
          vat_pct:            watchedValues.vat_pct ?? 0,
          advance_required:   watchedValues.advance_required,
          advance_paid:       watchedValues.advance_paid,
          extra_items:        extraItems,
        })
        setCalcResult(result)
      } else {
        setCalcResult(null)
      }
    } catch {
      setCalcResult(null)
    }
  }, [
    selectedPackage,
    visitDate,
    checkOutDate,
    packageType,
    watchedValues.rooms,
    watchedValues.adults,
    watchedValues.children_paid,
    watchedValues.children_free,
    watchedValues.drivers,
    watchedValues.extra_beds,
    watchedValues.discount,
    watchedValues.discount_pct,
    watchedValues.service_charge_pct,
    watchedValues.vat_pct,
    watchedValues.advance_required,
    watchedValues.advance_paid,
    extraItems,
    holidayDates,
    isGroup,
    days,
    nightPackage,
    dayPackage,
  ])

  useEffect(() => {
    recalculate()
  }, [recalculate])

  /**
   * Advance required is 50% of the total, re-derived whenever the total moves.
   * The resort's terms are a 50% advance, so keeping this in sync by hand after
   * every room/guest/discount tweak was pure busywork — and easy to forget,
   * which silently sent the guest the wrong number on the WhatsApp quote.
   *
   * Safe against a feedback loop: advance_required feeds due_advance only, it
   * never feeds `total`, so re-deriving from total can't change total.
   *
   * A manual override sticks until the total changes again, at which point the
   * 50% rule reasserts. In edit mode the first computed total is skipped so
   * opening an old quote with a bespoke advance doesn't silently rewrite it.
   */
  const lastAutoTotal = useRef<number | null>(null)
  const skipFirstAutoAdvance = useRef<boolean>(!!quoteId)
  useEffect(() => {
    const total = calcResult?.total ?? 0
    if (total <= 0) return
    if (skipFirstAutoAdvance.current) {
      skipFirstAutoAdvance.current = false
      lastAutoTotal.current = total
      return
    }
    if (lastAutoTotal.current === total) return
    lastAutoTotal.current = total
    setValue('advance_required', Math.round(total * 0.5), { shouldDirty: true })
  }, [calcResult?.total, setValue])

  // Fetch booked room numbers whenever dates change
  useEffect(() => {
    if (!visitDate) { setBookedRoomNumbers([]); setNoonRoomNumbers([]); return }
    const params = new URLSearchParams({ visitDate })
    if (checkOutDate) params.set('checkOutDate', checkOutDate)
    // Editing a confirmed quote: its own rooms are not "taken by someone else".
    if (quoteId) params.set('excludeQuoteId', quoteId)
    // Debounced, and the previous request aborted: typing a date passes
    // through several valid dates, and a late answer for an earlier one
    // used to overwrite the right one — showing the wrong rooms as taken.
    const ctrl  = new AbortController()
    const timer = setTimeout(() => {
      fetch(`/api/booked-room-numbers?${params}`, { signal: ctrl.signal })
        .then((r) => r.json())
        .then((d) => {
          setBookedRoomNumbers(d.takenRoomNumbers ?? [])
          setNoonRoomNumbers(d.noonRoomNumbers ?? [])
          setEveningOnlyRoomNumbers(d.eveningOnlyRoomNumbers ?? [])
          setUntilEveningRoomNumbers(d.untilEveningRoomNumbers ?? [])
          setBlockedReasons(d.blockedRoomReasons ?? {})
        })
        .catch((e) => {
          if (e?.name === 'AbortError') return
          setBookedRoomNumbers([]); setNoonRoomNumbers([]); setEveningOnlyRoomNumbers([]); setUntilEveningRoomNumbers([])
        })
    }, 250)
    return () => { clearTimeout(timer); ctrl.abort() }
  }, [visitDate, checkOutDate, quoteId])


  // Helper: build comp room selections for submission
  function buildCompRoomSelections(): RoomSelection[] {
    return Object.entries(compRoomData)
      .filter(([, row]) => row.qty > 0)
      .map(([room_type, row]) => ({
        room_type,
        display_name: rooms.find((r) => r.room_type === room_type)?.display_name ?? room_type,
        qty: row.qty,
        unit_price: 0,
        room_numbers: row.room_numbers.slice(0, row.qty),
      }))
  }

  async function submitCreate(payload: CreateQuoteInput, allowDuplicate: boolean) {
    const result = await createQuote(payload, allowDuplicate)
    if (result.success) {
      router.push(`/quotes/${result.data.quoteId}`)
      return { handled: true }
    }
    if (result.duplicate?.existing?.length) {
      setDuplicates(result.duplicate.existing)
      setPendingPayload(payload)
      return { handled: true }
    }
    setErrorMsg(result.error)
    return { handled: false }
  }

  async function onSubmit(data: CreateQuoteInput) {
    setSubmitting(true)
    setErrorMsg(null)
    setDuplicates(null)
    try {
      // Merge paid rooms (from react-hook-form) with complimentary rooms
      // Ensure room_numbers is always an array (RoomSelection has it optional)
      const allRooms = [...data.rooms, ...buildCompRoomSelections()].map((r) => ({
        ...r,
        room_numbers:  r.room_numbers ?? [],
        evening_rooms: (r.evening_rooms ?? []).filter((n) => (r.room_numbers ?? []).includes(n)),
      }))
      const payload = {
        ...data, extra_items: extraItems, rooms: isGroup ? [] : allRooms,
        days: isGroup ? days : [], day_package_id: isGroup ? (dayPackageId || null) : null,
      }
      if (isEditMode) {
        const result = await updateQuote(quoteId!, payload)
        if (result.success) {
          router.push(`/quotes/${quoteId}`)
        } else {
          setErrorMsg(result.error ?? 'Update failed')
        }
      } else {
        await submitCreate(payload, false)
      }
    } catch (err) {
      setErrorMsg(String(err))
    } finally {
      setSubmitting(false)
    }
  }

  function addExtraItem() {
    setExtraItems((prev) => [...prev, { label: '', qty: 1, unit_price: 0 }])
  }

  function removeExtraItem(index: number) {
    setExtraItems((prev) => prev.filter((_, i) => i !== index))
  }

  function updateExtraItem(index: number, field: keyof ExtraItem, value: string | number) {
    setExtraItems((prev) => prev.map((item, i) =>
      i === index ? { ...item, [field]: value } : item,
    ))
  }

  const currentRooms = (watchedValues.rooms ?? []) as RoomSelection[]

  // All rooms including complimentary — used for WhatsApp preview and noon-notice check
  const allRoomsWithComp: RoomSelection[] = [
    ...currentRooms,
    ...Object.entries(compRoomData)
      .filter(([, row]) => row.qty > 0)
      .map(([room_type, row]) => ({
        room_type,
        display_name: rooms.find((r) => r.room_type === room_type)?.display_name ?? room_type,
        qty: row.qty,
        unit_price: 0,
        room_numbers: row.room_numbers.slice(0, row.qty),
      })),
  ]

  // Check if any selected rooms have a night stay checking out on the visit date (daylong only)
  // Keyed on the set of room types, not the room array: a qty or room-number
  // tweak used to re-fetch even though the answer cannot change.
  const noonRoomTypes = [...new Set(allRoomsWithComp.map((r) => r.room_type))].sort().join(',')
  useEffect(() => {
    if (packageType !== 'daylong' || !visitDate || !noonRoomTypes) {
      setRoomAvailableAfterNoon(false)
      return
    }
    const ctrl  = new AbortController()
    const timer = setTimeout(() => {
      fetch(`/api/room-noon-notice?visitDate=${visitDate}&roomTypes=${noonRoomTypes}`, { signal: ctrl.signal })
        .then((r) => r.json())
        .then((d) => setRoomAvailableAfterNoon(d.hasConflict ?? false))
        .catch((e) => { if (e?.name !== 'AbortError') setRoomAvailableAfterNoon(false) })
    }, 250)
    return () => { clearTimeout(timer); ctrl.abort() }
  }, [packageType, visitDate, noonRoomTypes])

  const dayBadge = dayType ? DAY_LABELS[dayType] : null

  return (
    <>
    <DuplicateConfirmModal
      open={!!duplicates && duplicates.length > 0}
      existing={duplicates ?? []}
      attempting="quote"
      onCancel={() => { setDuplicates(null); setPendingPayload(null) }}
      onConfirm={async () => {
        if (!pendingPayload) return
        setSubmitting(true)
        setDuplicates(null)
        try {
          await submitCreate(pendingPayload, true)
        } finally {
          setSubmitting(false)
          setPendingPayload(null)
        }
      }}
      pending={submitting}
    />
    <form onSubmit={handleSubmit(onSubmit)} className="flex flex-col lg:flex-row gap-6 min-h-0">
      {/* ── LEFT: Form ─────────────────────────────────────────────────────────── */}
      <div className="flex-1 min-w-0 space-y-6 pb-8">

        {/* SECTION: Customer */}
        <FormSection title="Customer">
          <div className="grid grid-cols-2 gap-4">
            <Input
              label="Name"
              required
              placeholder="e.g. Rahim Uddin"
              error={errors.customer_name?.message}
              {...register('customer_name')}
            />
            <div className="w-full">
              <Input
                label="Phone"
                required
                placeholder="e.g. 01700000000"
                error={errors.customer_phone?.message}
                {...register('customer_phone')}
              />
              <PhoneExtras control={control} />
            </div>
          </div>

          <CorporateBookingFields
            control={control}
            setValue={setValue}
            watched={{
              is_corporate:         watchedValues.is_corporate,
              company_name:         watchedValues.company_name,
              corporate_account_id: watchedValues.corporate_account_id,
            }}
            accounts={corporateAccounts ?? []}
            errorMessage={errors.company_name?.message}
          />

          {/* Sales rep — only renders if any sales-eligible employees exist */}
          {salesEmployees && salesEmployees.length > 0 && (
            <Controller
              name="sales_employee_id"
              control={control}
              render={({ field }) => (
                <Select
                  label="Sales Rep (optional)"
                  value={field.value ?? ''}
                  onChange={(e) => field.onChange(e.target.value || null)}
                  hint="Tag the staff member who referred this customer for sales attribution."
                >
                  <option value="">— No rep assigned —</option>
                  {salesEmployees.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.full_name}
                      {s.sales_team ? ` · ${s.sales_team}` : ''}
                      {' '}
                      ({s.employee_code})
                    </option>
                  ))}
                </Select>
              )}
            />
          )}
        </FormSection>

        {/* SECTION: Package */}
        <FormSection title="Package">
          <Controller
            name="package_id"
            control={control}
            render={() => (
              <PackageSelector
                packages={packages}
                value={isGroup ? 'group' : (selectedPackageId ?? '')}
                onChange={handlePackageChange}
              />
            )}
          />
          {errors.package_id && (
            <p className="mt-1 text-xs text-red-600">{errors.package_id.message}</p>
          )}
        </FormSection>

        {/* SECTION: Group itinerary */}
        {isGroup && (
          <FormSection title="Itinerary">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <Select
                label="Night package (overnight rooms)"
                value={selectedPackageId ?? ''}
                onChange={(e) => setValue('package_id', e.target.value, { shouldDirty: true })}
                hint="Prices the rooms, extra persons and beds on overnight days"
              >
                <option value="">— none (day guests only) —</option>
                {packages.filter((p) => p.type === 'night').map((p) => (
                  <option key={p.id} value={p.id}>{p.name}{p.is_override ? ' ★' : ''}</option>
                ))}
              </Select>
              <Select
                label="Daylong package (day guests)"
                value={dayPackageId}
                onChange={(e) => setValue('day_package_id', e.target.value || null, { shouldDirty: true })}
                hint="Prices day guests per head at that day's rate"
              >
                <option value="">— none (overnight only) —</option>
                {packages.filter((p) => p.type === 'daylong').map((p) => (
                  <option key={p.id} value={p.id}>{p.name}{p.is_override ? ' ★' : ''}</option>
                ))}
              </Select>
            </div>
            {(errors.package_id || errors.day_package_id) && (
              <p className="text-xs text-red-600">{errors.package_id?.message ?? errors.day_package_id?.message}</p>
            )}
            <GroupItineraryEditor
              handoverLabel={handoverLabel}
              excludeQuoteId={quoteId}
              value={days}
              onChange={(next) => setValue('days', next.map((d) => ({
                ...d, notes: d.notes ?? null,
                rooms: d.rooms.map((r) => ({ ...r, evening_rooms: r.evening_rooms ?? [] })),
              })), { shouldDirty: true })}
              rooms={rooms}
              nightPackage={nightPackage}
              dayPackage={dayPackage}
              error={firstErrorMessage(errors.days)}
            />
          </FormSection>
        )}

        {!isGroup && (<>
        {/* SECTION: Date */}
        <FormSection title="Date">
          <div className="space-y-3">
            {packageType === 'daylong' ? (
              <div className="flex items-end gap-3">
                <Input
                  label="Visit Date"
                  type="date"
                  required
                  error={errors.visit_date?.message}
                  {...register('visit_date')}
                  className="max-w-[220px]"
                />
                {dayBadge && (
                  <div className="mb-0.5">
                    <Badge variant={dayBadge.variant}>{dayBadge.label}</Badge>
                  </div>
                )}
              </div>
            ) : (
              <div className="flex items-end gap-3 flex-wrap">
                <Input
                  label="Check-in Date"
                  type="date"
                  required
                  error={errors.visit_date?.message}
                  {...register('visit_date')}
                  className="max-w-[220px]"
                />
                <Input
                  label="Check-out Date"
                  type="date"
                  required
                  error={errors.check_out_date?.message}
                  {...register('check_out_date')}
                  className="max-w-[220px]"
                />
                {dayBadge && (
                  <div className="mb-0.5">
                    <Badge variant={dayBadge.variant}>{dayBadge.label}</Badge>
                  </div>
                )}
              </div>
            )}
          </div>
        </FormSection>

        {/* SECTION: Rooms */}
        <FormSection title="Rooms">
          <Controller
            name="rooms"
            control={control}
            render={({ field }) => (
              <RoomSelector
                rooms={rooms}
                selectedPackage={selectedPackage}
                packageType={packageType}
                value={field.value as RoomSelection[]}
                onChange={(r) => field.onChange(r)}
                bookedRoomNumbers={bookedRoomNumbers}
                noonRoomNumbers={noonRoomNumbers}
                eveningOnlyRoomNumbers={eveningOnlyRoomNumbers}
                untilEveningRoomNumbers={untilEveningRoomNumbers}
                blockedReasons={blockedReasons}
                handoverLabel={handoverLabel}
              />
            )}
          />
          {currentRooms.length === 0 && packageType === 'night' && selectedPackage && visitDate && (
            <p className="mt-2 text-xs font-medium text-amber-600">
              ⚠ Please select at least one room for a night stay.
            </p>
          )}
          {errors.rooms && (
            <p className="mt-1 text-xs text-red-600">
              {Array.isArray(errors.rooms) ? 'Room error' : (errors.rooms as { message?: string }).message}
            </p>
          )}
        </FormSection>

        {/* SECTION: Complimentary Rooms (daylong only) */}
        {packageType === 'daylong' && selectedPackage && (() => {
          // Build set of locally-taken room numbers: paid rooms + other comp rows
          const locallyTakenByPaid: Set<string> = new Set()
          for (const pr of currentRooms) {
            for (const n of pr.room_numbers ?? []) locallyTakenByPaid.add(n)
          }
          const totalCompQty = Object.values(compRoomData)
            .reduce((sum, r) => sum + (r?.qty ?? 0), 0)
          // Auto-open if any comp rooms are already selected (e.g. when editing)
          return (
            <CollapsibleSection
              title="Complimentary Rooms"
              defaultOpen={totalCompQty > 0}
              summary={
                totalCompQty > 0 ? (
                  <span className="rounded-full bg-emerald-100 text-emerald-700 border border-emerald-200 px-2 py-0.5 text-[10px] font-semibold">
                    {totalCompQty} room{totalCompQty === 1 ? '' : 's'}
                  </span>
                ) : (
                  <span className="text-[10px] text-gray-400 italic">none</span>
                )
              }
            >
              <p className="text-xs text-gray-500 -mt-2">
                Rooms provided at no extra charge. Won&apos;t affect the total cost. Daylong packages only.
              </p>
              <div className="space-y-2">
                {rooms
                  .filter((inv) => {
                    if (isComposite(inv.room_type)) return false   // the villa is sold, not gifted by the room
                    const price = selectedPackage.room_prices.find((p) => p.room_type === inv.room_type)?.price
                    return price !== undefined
                  })
                  .map((inv) => {
                    const row = compRoomData[inv.room_type] ?? { qty: 0, room_numbers: [] }
                    const qty = row.qty
                    const fixedNums = ROOM_NUMBERS[inv.room_type as RoomType] ?? []
                    const selectedNums = row.room_numbers

                    // Taken for this comp row: other bookings + own paid rooms + other comp rows (not this row's own)
                    const otherCompTaken = new Set<string>()
                    for (const [rt, r] of Object.entries(compRoomData)) {
                      if (rt !== inv.room_type) {
                        for (const n of r.room_numbers) otherCompTaken.add(n)
                      }
                    }

                    return (
                      <div
                        key={inv.room_type}
                        className={`rounded-lg border px-4 py-3 transition-colors ${
                          qty > 0 ? 'border-emerald-300 bg-emerald-50' : 'border-gray-200 bg-white'
                        }`}
                      >
                        <div className="flex items-center justify-between">
                          <div>
                            <p className="text-sm font-medium text-gray-900">{inv.display_name}</p>
                            <p className="text-xs text-emerald-600 font-medium">Complimentary · Free</p>
                          </div>
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              disabled={qty <= 0}
                              onClick={() => setCompRoomData((prev) => {
                                const next = { ...prev }
                                const cur = prev[inv.room_type] ?? { qty: 0, room_numbers: [] }
                                const newQty = Math.max(0, cur.qty - 1)
                                if (newQty === 0) delete next[inv.room_type]
                                else next[inv.room_type] = { qty: newQty, room_numbers: cur.room_numbers.slice(0, newQty) }
                                return next
                              })}
                              className={`h-7 w-7 rounded border flex items-center justify-center text-sm font-medium transition-colors ${
                                qty > 0
                                  ? 'border-emerald-400 bg-emerald-100 text-emerald-700 hover:bg-emerald-200'
                                  : 'border-gray-200 bg-gray-50 text-gray-300 cursor-not-allowed'
                              }`}
                            >
                              −
                            </button>
                            <span className={`w-8 text-center text-sm font-semibold tabular-nums ${qty > 0 ? 'text-emerald-700' : 'text-gray-600'}`}>
                              {qty}
                            </span>
                            <button
                              type="button"
                              onClick={() => setCompRoomData((prev) => {
                                const cur = prev[inv.room_type] ?? { qty: 0, room_numbers: [] }
                                return { ...prev, [inv.room_type]: { qty: cur.qty + 1, room_numbers: cur.room_numbers } }
                              })}
                              className="h-7 w-7 rounded border border-emerald-400 bg-emerald-100 text-emerald-700 hover:bg-emerald-200 flex items-center justify-center text-sm font-medium transition-colors"
                            >
                              +
                            </button>
                          </div>
                        </div>

                        {/* Room number picker — for types with fixed numbers */}
                        {qty > 0 && fixedNums.length > 0 && (
                          <div className="mt-3 pt-2 border-t border-emerald-200">
                            <p className="text-[10px] font-semibold uppercase tracking-wider text-gray-500 mb-2">
                              Room Numbers — select {qty}
                            </p>
                            <div className="flex flex-wrap gap-1.5">
                              {fixedNums.map((num) => {
                                const isPickedHere = selectedNums.includes(num)
                                const isTakenByBooked = bookedRoomNumbers.includes(num) && !isPickedHere
                                const isTakenByLocalPaid = locallyTakenByPaid.has(num) && !isPickedHere
                                const isTakenByOtherComp = otherCompTaken.has(num) && !isPickedHere
                                const isTaken = isTakenByBooked || isTakenByLocalPaid || isTakenByOtherComp
                                const isNoon = !isTaken && noonRoomNumbers.includes(num) && !isPickedHere
                                return (
                                  <button
                                    key={num}
                                    type="button"
                                    onClick={() => !isTaken && setCompRoomData((prev) => {
                                      const cur = prev[inv.room_type] ?? { qty: 0, room_numbers: [] }
                                      let newNums: string[]
                                      if (cur.room_numbers.includes(num)) {
                                        newNums = cur.room_numbers.filter((n) => n !== num)
                                      } else {
                                        if (cur.room_numbers.length >= cur.qty) return prev
                                        newNums = [...cur.room_numbers, num]
                                      }
                                      return { ...prev, [inv.room_type]: { ...cur, room_numbers: newNums } }
                                    })}
                                    disabled={isTaken}
                                    title={isTakenByBooked ? `Room ${num} is taken by another booking` : isTakenByLocalPaid ? `Room ${num} is assigned to a paid row in this booking` : isTakenByOtherComp ? `Room ${num} is assigned to another comp row` : isNoon ? `Room ${num} is available after 12:00 PM (previous guest checking out)` : undefined}
                                    className={[
                                      'rounded-md border px-2.5 py-1 text-xs font-mono font-semibold transition-colors',
                                      isPickedHere
                                        ? 'border-emerald-500 bg-emerald-600 text-white'
                                        : isTaken
                                        ? 'border-gray-200 bg-gray-100 text-gray-300 cursor-not-allowed'
                                        : isNoon
                                        ? 'border-amber-300 bg-amber-50 text-amber-700 hover:border-amber-400 hover:bg-amber-100'
                                        : 'border-gray-300 bg-white text-gray-700 hover:border-emerald-400 hover:bg-emerald-50',
                                    ].join(' ')}
                                  >
                                    {num}
                                  </button>
                                )
                              })}
                            </div>
                            {selectedNums.length < qty && (
                              <p className="mt-1.5 text-[10px] text-amber-600">
                                Select {qty - selectedNums.length} more room{qty - selectedNums.length !== 1 ? 's' : ''}
                              </p>
                            )}
                          </div>
                        )}
                      </div>
                    )
                  })}
              </div>
            </CollapsibleSection>
          )
        })()}

        {/* SECTION: Guests */}
        <FormSection title="Guests">
          <Controller
            name="adults"
            control={control}
            render={() => (
              <GuestInputs
                packageType={packageType}
                value={{
                  adults:        watchedValues.adults,
                  children_paid: watchedValues.children_paid,
                  children_free: watchedValues.children_free,
                  drivers:       watchedValues.drivers,
                  extra_beds:    watchedValues.extra_beds,
                }}
                onChange={(v: GuestValues) => {
                  setValue('adults', v.adults)
                  setValue('children_paid', v.children_paid)
                  setValue('children_free', v.children_free)
                  setValue('drivers', v.drivers)
                  setValue('extra_beds', v.extra_beds)
                }}
              />
            )}
          />
          {errors.adults && (
            <p className="mt-1 text-xs text-red-600">{errors.adults.message}</p>
          )}
        </FormSection>
        </>)}

        {/* SECTION: Pricing Adjustments */}
        <FormSection title="Pricing Adjustments">
          <div className="grid grid-cols-2 gap-4">
            <Controller
              name="discount"
              control={control}
              render={({ field }) => (
                <NumberInput
                  label="Flat Discount"
                  prefix="৳"
                  value={field.value}
                  onChange={(v) => field.onChange(v)}
                  error={errors.discount?.message}
                />
              )}
            />
            <Controller
              name="discount_pct"
              control={control}
              render={({ field }) => (
                <NumberInput
                  label="Discount %"
                  suffix="%"
                  value={field.value}
                  onChange={(v) => field.onChange(v)}
                  error={(errors as any).discount_pct?.message}
                />
              )}
            />
            <Controller
              name="service_charge_pct"
              control={control}
              render={({ field }) => (
                <NumberInput
                  label="Service Charge"
                  suffix="%"
                  value={field.value}
                  onChange={(v) => field.onChange(v)}
                  error={errors.service_charge_pct?.message}
                />
              )}
            />
            <Controller
              name="vat_pct"
              control={control}
              render={({ field }) => (
                <PercentInput
                  label="VAT"
                  value={field.value ?? 0}
                  onChange={(v) => field.onChange(v)}
                  error={errors.vat_pct?.message}
                  hint="Added to the bill only when above 0%"
                />
              )}
            />
          </div>
          <Textarea
            label="Internal Notes"
            placeholder="Any special notes for this quote..."
            rows={2}
            {...register('customer_notes')}
          />
        </FormSection>

        {/* SECTION: Extra Items */}
        <FormSection title="Extra Items">
          <div className="space-y-2">
            {extraItems.length === 0 && (
              <p className="text-xs text-gray-400 italic">No extra items added yet.</p>
            )}
            {extraItems.map((item, index) => (
              <div key={index} className="flex items-end gap-2">
                <div className="flex-1 min-w-0">
                  <label className="block text-xs font-medium text-gray-600 mb-1">Item Name</label>
                  <input
                    type="text"
                    placeholder="e.g. Extra towels, Bonfire, Transport..."
                    value={item.label}
                    onChange={(e) => updateExtraItem(index, 'label', e.target.value)}
                    className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-forest-500"
                  />
                </div>
                <div className="w-20 flex-shrink-0">
                  <label className="block text-xs font-medium text-gray-600 mb-1">Qty</label>
                  <input
                    type="number"
                    min={1}
                    value={item.qty}
                    onChange={(e) => updateExtraItem(index, 'qty', Math.max(1, parseInt(e.target.value) || 1))}
                    className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-forest-500 tabular-nums"
                  />
                </div>
                <div className="w-32 flex-shrink-0">
                  <label className="block text-xs font-medium text-gray-600 mb-1">Unit Price (৳)</label>
                  <input
                    type="number"
                    min={0}
                    value={item.unit_price}
                    onChange={(e) => updateExtraItem(index, 'unit_price', Math.max(0, parseInt(e.target.value) || 0))}
                    className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-forest-500 tabular-nums"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => removeExtraItem(index)}
                  className="mb-0.5 flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-lg border border-red-200 bg-red-50 text-red-500 hover:bg-red-100 transition-colors"
                  title="Remove item"
                >
                  <Trash2 size={14} />
                </button>
              </div>
            ))}
            <button
              type="button"
              onClick={addExtraItem}
              className="mt-1 flex items-center gap-1.5 rounded-lg border border-dashed border-forest-400 bg-forest-50 px-3 py-2 text-xs font-medium text-forest-700 hover:bg-forest-100 transition-colors"
            >
              <Plus size={13} />
              Add Extra Item
            </button>
          </div>
        </FormSection>

        {/* SECTION: Advance Payment */}
        <FormSection title="Advance Payment">
          <div className="grid grid-cols-2 gap-4">
            <Controller
              name="advance_required"
              control={control}
              render={({ field }) => (
                <div>
                  <NumberInput
                    label="Advance Required"
                    prefix="৳"
                    value={field.value}
                    onChange={(v) => field.onChange(v)}
                    error={errors.advance_required?.message}
                  />
                  {/* The number moves on its own when the total changes, so
                      say why — otherwise it reads as a glitch. */}
                  {(calcResult?.total ?? 0) > 0 && (() => {
                    const half = Math.round((calcResult?.total ?? 0) * 0.5)
                    const overridden = field.value !== half
                    return overridden ? (
                      <button
                        type="button"
                        onClick={() => field.onChange(half)}
                        className="mt-1 text-[11px] font-medium text-amber-700 hover:underline"
                      >
                        Manually set — reset to 50% ({formatBDT(half)})
                      </button>
                    ) : (
                      <p className="mt-1 text-[11px] text-gray-500">
                        50% of total — updates automatically
                      </p>
                    )
                  })()}
                </div>
              )}
            />
            <Controller
              name="advance_paid"
              control={control}
              render={({ field }) => (
                <NumberInput
                  label="Advance Paid"
                  prefix="৳"
                  value={field.value}
                  onChange={(v) => field.onChange(v)}
                  error={errors.advance_paid?.message}
                />
              )}
            />
            <Controller
              name="advance_method"
              control={control}
              render={({ field }) => (
                <div>
                  <label className="field-label">Advance received via</label>
                  {/* Feeds the money-received-by-method reconciliation — the
                      advance must land in the right statement bucket. */}
                  <select
                    value={field.value ?? 'bkash'}
                    onChange={(e) => field.onChange(e.target.value)}
                    className="min-h-[44px] w-full rounded-lg border border-gray-300 bg-white px-3 text-sm focus:border-forest-600 focus:outline-none"
                  >
                    <option value="bkash">bKash</option>
                    <option value="bank_transfer">Bank transfer</option>
                    <option value="cash">Cash</option>
                  </select>
                </div>
              )}
            />
          </div>
          <CashReceiverField control={control} setValue={setValue} receivers={cashReceivers}
            error={(errors as { advance_received_by_employee_id?: { message?: string } }).advance_received_by_employee_id?.message} />
        </FormSection>

        {/* Error message */}
        {errorMsg && (
          <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
            {errorMsg}
          </div>
        )}

        {/* Submit / Cancel */}
        <div className={isEditMode ? 'flex gap-3' : ''}>
          {isEditMode && (
            <Button
              type="button"
              variant="outline"
              size="lg"
              onClick={() => router.push(`/quotes/${quoteId}`)}
              className="flex-1 text-base"
              disabled={submitting}
            >
              Cancel
            </Button>
          )}
          <Button
            type="submit"
            variant="primary"
            size="lg"
            loading={submitting}
            disabled={submitting || (packageType === 'night' && currentRooms.length === 0) || (isGroup && days.length === 0)}
            className={isEditMode ? 'flex-1 text-base' : 'w-full text-base'}
          >
            {isEditMode ? 'Save Changes' : 'Generate Quote'}
          </Button>
        </div>
      </div>

      {/* ── RIGHT: Sticky Preview ────────────────────────────────────────────────── */}
      <div className="w-full lg:w-[380px] flex-shrink-0">
        <div className="sticky top-6 space-y-4">
          <div>
            <h3 className="mb-2 text-sm font-semibold text-gray-700">Live Pricing Preview</h3>
            <PricingBreakdown result={calcResult} />
          </div>

          {/* Package info card */}
          {previewPackage && (previewPackage.meals || previewPackage.activities || previewPackage.experience) && (
            <div className="rounded-lg border border-amber-200 bg-amber-50 p-4 space-y-2">
              <p className="text-xs font-semibold text-amber-800 uppercase tracking-wide">
                Package Inclusions
              </p>
              {previewPackage.meals && (
                <div>
                  <p className="text-xs font-medium text-amber-700">Meals</p>
                  <p className="text-xs text-amber-900 whitespace-pre-wrap">{previewPackage.meals}</p>
                </div>
              )}
              {previewPackage.activities && (
                <div>
                  <p className="text-xs font-medium text-amber-700">Activities</p>
                  <p className="text-xs text-amber-900 whitespace-pre-wrap">{previewPackage.activities}</p>
                </div>
              )}
              {previewPackage.experience && (
                <div>
                  <p className="text-xs font-medium text-amber-700">Experience</p>
                  <p className="text-xs text-amber-900 whitespace-pre-wrap">{previewPackage.experience}</p>
                </div>
              )}
            </div>
          )}

          {/* WhatsApp output preview */}
          {calcResult && previewPackage && (
            <CustomerPreview
              control={control}
              packageName={isGroup && nightPackage && dayPackage ? `${nightPackage.name} + ${dayPackage.name}` : previewPackage.name}
              packageType={packageType}
              visitDate={visitDate}
              checkOutDate={checkOutDate ?? null}
              checkIn={previewPackage.check_in}
              checkOut={previewPackage.check_out}
              rooms={allRoomsWithComp}
              itinerary={isGroup ? itineraryLinesFor(days, guestHandoverText) : undefined}
              handoverLabel={guestHandoverText}
              calcResult={calcResult}
              discountPct={watchedValues.discount_pct ?? 0}
              mealsText={previewPackage.meals}
              notesText={previewPackage.notes}
              settings={settings}
              roomAvailableAfterNoon={roomAvailableAfterNoon}
            />
          )}
        </div>
      </div>
    </form>
    </>
  )
}

const WATCHED_FIELDS = [
  'package_id', 'package_type', 'visit_date', 'check_out_date', 'days', 'day_package_id', 'rooms',
  'adults', 'children_paid', 'children_free', 'drivers', 'extra_beds',
  'discount', 'discount_pct', 'service_charge_pct', 'vat_pct', 'advance_required', 'advance_paid',
  'is_corporate', 'company_name', 'corporate_account_id',
] as const satisfies ReadonlyArray<keyof CreateQuoteInput>
type WatchedField = typeof WATCHED_FIELDS[number]

/** WhatsApp link + returning-guest badge under the phone field. */
function PhoneExtras({ control }: { control: Control<CreateQuoteInput> }) {
  const phone = useWatch({ control, name: 'customer_phone' })
  return (
    <>
      {phone && (
        <div className="mt-1.5">
          <WhatsAppLink phone={phone} />
        </div>
      )}
      <ReturningGuestBadge phone={phone} />
    </>
  )
}

/** The WhatsApp preview, reading the guest's name and phone itself. */
function CustomerPreview({ control, ...props }: { control: Control<CreateQuoteInput> } & Omit<Parameters<typeof WhatsAppPreview>[0], 'customerName' | 'customerPhone'>) {
  const [name, phone] = useWatch({ control, name: ['customer_name', 'customer_phone'] })
  return <WhatsAppPreview {...props} customerName={name || '—'} customerPhone={phone || '—'} />
}

/** react-hook-form nests itinerary errors under days[i].rooms[j]…; surface the first one. */
function firstErrorMessage(err: unknown): string | null {
  if (!err || typeof err !== 'object') return null
  const e = err as { message?: unknown } & Record<string, unknown>
  if (typeof e.message === 'string') return e.message
  for (const v of Object.values(e)) {
    const m = firstErrorMessage(v)
    if (m) return m
  }
  return null
}

function FormSection({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="rounded-xl border border-gray-200 bg-white p-5 shadow-sm space-y-4">
      <h3 className="text-xs font-semibold uppercase tracking-widest text-gray-500">{title}</h3>
      {children}
    </div>
  )
}

/**
 * Collapsible variant of FormSection. `defaultOpen` controls initial state.
 * Used for low-frequency sections like Complimentary Rooms so they don't
 * eat vertical space when the operator isn't using them.
 */
function CollapsibleSection({
  title, defaultOpen = false, summary, children,
}: { title: string; defaultOpen?: boolean; summary?: React.ReactNode; children: React.ReactNode }) {
  return (
    <details
      className="rounded-xl border border-gray-200 bg-white p-5 shadow-sm group"
      {...(defaultOpen ? { open: true } : {})}
    >
      <summary className="flex items-center justify-between cursor-pointer select-none list-none">
        <h3 className="text-xs font-semibold uppercase tracking-widest text-gray-500">{title}</h3>
        <div className="flex items-center gap-2">
          {summary}
          <span className="text-gray-400 text-xs transition-transform group-open:rotate-90">▶</span>
        </div>
      </summary>
      <div className="mt-4 space-y-4">{children}</div>
    </details>
  )
}

// ── WhatsApp preview (inline, no DB call) ────────────────────────────────────

import { formatBDT } from '@/lib/formatters/currency'
import { formatDate, formatDateRange } from '@/lib/formatters/dates'
import type { RoomSelection as RS } from '@/lib/engine/calculator'

interface WhatsAppPreviewProps {
  packageName: string
  customerName: string
  customerPhone: string
  packageType: 'daylong' | 'night' | 'group'
  visitDate: string
  checkOutDate: string | null
  checkIn: string
  checkOut: string
  rooms: RS[]
  /** Group quotes: replaces the rooms block with a day-by-day one. */
  itinerary?: ItineraryLine[]
  /** "6:00 PM" — the evening handover time. */
  handoverLabel?: string
  calcResult: CalculationResult
  /** Percentage behind the discount, shown next to it in the message. */
  discountPct?: number
  mealsText: string | null | undefined
  notesText: string | null | undefined
  settings: SettingsMap
  roomAvailableAfterNoon?: boolean
}

function WhatsAppPreview({
  packageName,
  customerName,
  customerPhone,
  packageType,
  visitDate,
  checkOutDate,
  checkIn,
  checkOut,
  rooms,
  itinerary,
  handoverLabel = '6:00 PM',
  calcResult,
  discountPct,
  mealsText,
  notesText,
  settings,
  roomAvailableAfterNoon,
}: WhatsAppPreviewProps) {
  const [copied, setCopied] = useState(false)

  if (!visitDate) return null

  const SEP = '━━━━━━━━━━━━━━━━━━'
  const dateLine =
    (packageType === 'night' || packageType === 'group') && checkOutDate
      ? formatDateRange(visitDate, checkOutDate)
      : formatDate(visitDate)

  // Split paid vs complimentary rooms for preview
  const paidRoomsPreview = rooms.filter((r) => r.qty > 0 && r.unit_price > 0)
  const compRoomsPreview = rooms.filter((r) => r.qty > 0 && r.unit_price === 0)

  const roomLines = paidRoomsPreview
    .map((r) => {
      if (isWholeDay(r.room_type)) return `${r.display_name} × ${r.qty}: ${formatBDT(r.qty * r.unit_price)} (per day)`
      const n = calcResult.nights
      return n
        ? `${r.display_name} × ${r.qty}: ${formatBDT(r.unit_price)}/rm × ${n}N = ${formatBDT(r.qty * r.unit_price * n)}`
        : `${r.display_name} × ${r.qty}: ${formatBDT(r.unit_price)}/rm = ${formatBDT(r.qty * r.unit_price)}`
    })
    .join('\n')

  const compRoomLines = compRoomsPreview
    .map((r) => `${r.display_name} × ${r.qty}: Complimentary`)
    .join('\n')

  // Which rooms the guests get on arrival and which at the evening handover —
  // the same block the final message carries, so the preview is not a lie.
  const eveningNums = rooms.flatMap((r) => (r.evening_rooms ?? []).filter((n) => (r.room_numbers ?? []).includes(n)))
  const arrivalNums = rooms.flatMap((r) => (r.room_numbers ?? []).filter((n) => !(r.evening_rooms ?? []).includes(n)))
  const handoverLines = eveningNums.length > 0
    ? [
        '',
        '🔑 *ROOM HANDOVER*',
        ...(arrivalNums.length ? [`  On arrival: ${arrivalNums.join(', ')}`] : []),
        `  From ${handoverLabel}: ${eveningNums.join(', ')} (after the day's guests leave)`,
      ]
    : []

  // Show qty × unit_price = subtotal so the recipient can audit the math.
  // Single-unit lines (qty=1, no nights) collapse to just the label + total.
  const pricingLines = calcResult.line_items
    .map((item) => {
      const nightSuffix = item.nights ? ` × ${item.nights}N` : ''
      const showBreakdown = item.qty > 1 || item.nights
      const right = formatBDT(item.subtotal)
      if (!showBreakdown) return `  ${item.label}: ${right}`
      const factors = `${item.qty} × ${formatBDT(item.unit_price)}${nightSuffix}`
      return `  ${item.label}: ${factors} = ${right}`
    })
    .join('\n')

  const lines = [
    SEP,
    '🌿 *GARDEN CENTRE RESORT*',
    '✨ *QUOTATION* (Draft Preview)',
    SEP,
    `📌 *Package:* ${packageName}`,
    `👤 *Name:* ${customerName}`,
    `📞 *Contact:* ${customerPhone}`,
    `📅 *Date:* ${dateLine}`,
    `🕐 *Check-in:* ${to12Hour(checkIn)}  |  *Check-out:* ${to12Hour(checkOut)}`,
    SEP,
    ...(itinerary && itinerary.length > 0
      ? ['🗓️ *ITINERARY*', ...itineraryLines(itinerary)]
      : [
          '🏨 *ROOMS*',
          roomLines || (compRoomsPreview.length > 0 ? '  (no paid rooms)' : '  (no rooms selected)'),
          ...(compRoomsPreview.length > 0 ? [``, `🎁 *COMPLIMENTARY ROOMS*`, compRoomLines] : []),
          ...handoverLines,
          ...(roomAvailableAfterNoon ? ['⚠️ *Note:* Room will be available after 12:00 PM (previous guest checking out)'] : []),
        ]),
    SEP,
    '💰 *PRICING BREAKDOWN*',
    pricingLines,
    '─────────────────────',
    `  Subtotal:          ${formatBDT(calcResult.subtotal)}`,
  ]

  if (calcResult.discount > 0) {
    // Match the final quote message: show the percentage when one was used.
    const pct = Number(discountPct ?? 0)
    const pctLabel = pct > 0 ? ` (${Number.isInteger(pct) ? pct : Math.round(pct * 10) / 10}%)` : ''
    lines.push(`  Discount${pctLabel}:         -${formatBDT(calcResult.discount)}`)
  }

  lines.push(
    `  *Total:*           ${formatBDT(calcResult.total)}`,
    `  Advance Required: ${formatBDT(calcResult.advance_required)}`,
    `  Advance Paid:     ${formatBDT(calcResult.advance_paid)}`,
    `  *Remaining:*       ${formatBDT(calcResult.remaining)}`,
  )

  if (mealsText) lines.push(SEP, '🍽️ *MEALS*', mealsText)
  if (notesText) lines.push(SEP, '📝 *NOTES*', notesText)

  if (settings['payment_instructions']) {
    lines.push(SEP, '💳 *PAYMENT*', settings['payment_instructions'])
  }
  if (settings['contact_numbers']) {
    lines.push(SEP, `📞 ${settings['contact_numbers']}`)
  }
  if (settings['footer_text']) {
    lines.push(settings['footer_text'])
  }
  lines.push(SEP)

  const text = lines.join('\n')

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(text)
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    } catch {
      // fallback — create textarea
      const el = document.createElement('textarea')
      el.value = text
      document.body.appendChild(el)
      el.select()
      document.execCommand('copy')
      document.body.removeChild(el)
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    }
  }

  return (
    <div className="rounded-lg border border-gray-200 bg-white overflow-hidden">
      <div className="flex items-center justify-between border-b border-gray-100 bg-gray-50 px-3 py-2">
        <span className="text-xs font-semibold text-gray-600 uppercase tracking-wide">
          WhatsApp Preview
        </span>
        <button
          type="button"
          onClick={handleCopy}
          className="text-xs font-medium text-forest-700 hover:text-forest-900 transition-colors px-2 py-1 rounded hover:bg-forest-50"
        >
          {copied ? '✓ Copied!' : 'Copy'}
        </button>
      </div>
      <pre className="whitespace-pre-wrap break-words px-3 py-3 text-xs text-gray-700 font-mono leading-relaxed max-h-80 overflow-y-auto">
        {text}
      </pre>
    </div>
  )
}
