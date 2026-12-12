// ─── Enums ────────────────────────────────────────────────────────────────────

/** 'group' = a multi-day itinerary under one booking and one bill — its
 *  rooms and guests live in booking_days / booking_day_rooms, not in the
 *  single date range + room set the other two types use. */
export type PackageType = 'daylong' | 'night' | 'group'
/** One segment of a group itinerary: rooms slept in that night, or day-use guests. */
export type StayKind = 'night' | 'daylong'
export type BookingStatus = 'draft' | 'sent' | 'confirmed' | 'cancelled' | 'checked_out' | 'no_show'
export type HistoryEvent = 'created' | 'edited' | 'status_changed' | 'converted_to_booking'
export type RoomType =
  | 'cottage'
  | 'eco_deluxe'
  | 'deluxe'
  | 'superior_deluxe'
  | 'premium_deluxe'
  | 'premium'
  | 'super_premium'
  | 'tree_house'
  /** Composite: Deluxe 301 + 302 sold as one unit. See lib/config/rooms.ts. */
  | 'villa_2br'
  | 'pool_villa'
  | 'super_premium_canopy'
  | 'premium_deluxe_canopy'
  | 'deluxe_canopy'
  | 'conference_room'

// ─── Tables ───────────────────────────────────────────────────────────────────

export interface RoomInventoryRow {
  room_type: RoomType
  display_name: string
  total_units: number
  daylong_only: boolean
  display_order: number
}

export interface PackageRow {
  id: string
  name: string
  type: PackageType
  is_active: boolean
  display_order: number
  // Validity
  all_year: boolean
  valid_from: string | null   // ISO date string
  valid_to: string | null
  specific_dates: string[]
  is_override: boolean
  // Pricing
  weekday_adult: number
  friday_adult: number
  holiday_adult: number
  child_meal: number
  driver_price: number
  extra_person: number
  extra_bed: number
  // Timing
  check_in: string   // HH:MM
  check_out: string
  // Meal inclusions (used for daily report meal counts)
  includes_breakfast: boolean
  includes_lunch:     boolean
  includes_dinner:    boolean
  includes_snacks:    boolean
  // Text blocks
  title: string | null
  intro: string | null
  meals: string | null
  activities: string | null
  experience: string | null
  why_choose_us: string | null
  cta: string | null
  notes: string | null
  // Timestamps
  created_at: string
  updated_at: string
}

export interface PackageRoomPriceRow {
  id: string
  package_id: string
  room_type: RoomType
  price: number
}

export interface SettingRow {
  key: string
  value: string
  updated_at: string
}

export interface HolidayDateRow {
  id: string
  date: string     // ISO date string
  label: string
  /** general | executive (executive-order holiday) | other */
  kind?: string
  /** Charge packages' holiday adult rate on this date. Off = marked for
   *  reporting and commission only; prices stay as on a normal day. */
  holiday_rate?: boolean
  note?: string | null
  created_at: string
}

export interface QuoteRow {
  id: string
  quote_number: string
  customer_name: string
  customer_phone: string
  customer_notes: string | null
  package_type: PackageType
  visit_date: string
  check_out_date: string | null
  nights: number | null           // generated column
  adults: number
  children_paid: number
  children_free: number
  drivers: number
  extra_beds: number
  subtotal:            number
  discount:            number      // effective total discount (flat + pct_amount)
  discount_pct:        number      // percentage component (stored separately for re-editing)
  service_charge_pct:  number     // percentage (default 0)
  vat_pct:             number     // VAT percentage (default 0)
  total:               number     // generated
  advance_required:    number
  advance_paid:        number
  /** How the advance was received — bKash unless recorded otherwise. */
  advance_method?: 'bkash' | 'bank_transfer' | 'cash' | null
  due_advance:         number     // generated
  remaining:           number     // generated
  status: BookingStatus
  converted_to_booking_id: string | null
  /** Sales rep who referred this customer (FK → employees.id), nullable. */
  sales_employee_id: string | null
  /** Corporate-booking flag. When true, company_name must be non-empty. */
  is_corporate: boolean
  company_name: string | null
  /** Optional FK to crm_accounts when the company already exists in CRM. */
  corporate_account_id: string | null
  package_snapshot: PackageSnapshot
  /** Group quotes price day segments from a second package; night segments
   *  use package_snapshot. Null for ordinary quotes. */
  day_package_snapshot?: PackageSnapshot | null
  line_items: LineItem[]
  extra_items: ExtraItem[]
  created_at: string
  updated_at: string
}

export interface QuoteRoomRow {
  id: string
  quote_id: string
  room_type: RoomType
  qty: number
  unit_price: number
  room_numbers: string[]
  /** Subset of room_numbers handed over at the evening handover time on the
   *  check-in day — the day on those rooms is still sellable. */
  evening_rooms?: string[]
}

export interface BookingRow {
  id: string
  booking_number: string
  quote_id: string | null
  customer_name: string
  customer_phone: string
  customer_notes: string | null
  package_type: PackageType
  visit_date: string
  check_out_date: string | null
  nights: number | null
  adults: number
  children_paid: number
  children_free: number
  drivers: number
  extra_beds: number
  subtotal:           number
  discount:           number      // effective total discount (flat + pct_amount)
  discount_pct:       number      // percentage component
  service_charge_pct: number   // percentage (default 0)
  vat_pct:            number   // VAT percentage (default 0)
  total:              number
  advance_required:   number
  advance_paid:       number
  /** How the advance was received — bKash unless recorded otherwise. */
  advance_method?: 'bkash' | 'bank_transfer' | 'cash' | null
  due_advance:        number
  remaining:          number
  status: BookingStatus
  /** Sales rep who referred this customer (FK → employees.id), nullable. */
  sales_employee_id: string | null
  /** Corporate-booking flag. When true, company_name must be non-empty. */
  is_corporate: boolean
  company_name: string | null
  /** Optional FK to crm_accounts when the company already exists in CRM. */
  corporate_account_id: string | null
  package_snapshot: PackageSnapshot
  /** See QuoteRow.day_package_snapshot. */
  day_package_snapshot?: PackageSnapshot | null
  line_items: LineItem[]
  extra_items: ExtraItem[]
  source_module?: 'manual' | 'crm_handoff' | 'ota' | 'walk_in' | 'phone' | 'other'
  source_id?: string | null
  created_at: string
  updated_at: string
}

export interface BookingRoomRow {
  id: string
  booking_id: string
  room_type: RoomType
  qty: number
  unit_price: number
  room_numbers: string[]   // specific room numbers assigned (e.g. ['103', '104'])
  /** Subset of room_numbers handed over at the evening handover time on the
   *  check-in day — the day on those rooms is still sellable. */
  evening_rooms?: string[]
}

/** A room line inside one itinerary segment. unit_price 0 = complimentary. */
export interface GroupDayRoomRow {
  id: string
  room_type: RoomType
  qty: number
  unit_price: number
  room_numbers: string[]
  /** Subset of room_numbers handed over at the evening handover time on the
   *  check-in day — the day on those rooms is still sellable. */
  evening_rooms?: string[]
}

/** One (date, kind) segment of a group itinerary — see lib/bookings/group-itinerary.ts. */
export interface GroupDayRow {
  id: string
  day_date: string
  stay_kind: StayKind
  adults: number
  /** Present but not charged per head. */
  adults_comp: number
  children_paid: number
  children_free: number
  drivers: number
  extra_beds: number
  notes: string | null
  sort_order: number
}

export interface GroupDayWithRooms extends GroupDayRow {
  rooms: GroupDayRoomRow[]
}

export interface HistoryLogRow {
  id: string
  entity_type:
    | 'quote' | 'booking' | 'expense'
    | 'employee' | 'payroll_run' | 'loan'
    | 'user' | 'role' | 'checkout' | 'charge_item'
  entity_id: string
  event: HistoryEvent
  actor: string
  payload: Record<string, unknown> | null
  created_at: string
}

// ─── Expense module ───────────────────────────────────────────────────────────

export type ExpenseCategoryGroup =
  | 'bazar' | 'beverages' | 'utilities' | 'maintenance'
  | 'salary' | 'services'  | 'materials' | 'miscellaneous'

export type PayeeType =
  | 'supplier' | 'contractor' | 'staff' | 'utility' | 'other'

export type PaymentMethod =
  | 'cash' | 'bkash'
  | 'bank_transfer' | 'cheque' | 'other'

export type BudgetPeriodType = 'monthly' | 'yearly'

export interface ExpenseCategoryRow {
  id: string
  name: string
  slug: string
  category_group: ExpenseCategoryGroup
  requires_description: boolean
  requires_payee: boolean
  is_active: boolean
  display_order: number
  created_at: string
}

export interface ExpensePayeeRow {
  id: string
  name: string
  payee_type: PayeeType
  phone: string | null
  notes: string | null
  is_active: boolean
  display_order: number
  created_at: string
}

export interface ExpenseRow {
  id: string
  expense_date: string                // YYYY-MM-DD
  category_id: string
  payee_id: string | null
  description: string | null
  amount: number
  payment_method: PaymentMethod
  reference_number: string | null
  notes: string | null
  is_draft: boolean
  recurring_template_id: string | null
  // Source tracking — 'inventory' rows are auto-created by inventory receipts
  // and are read-only in the expenses UI (managed from the inventory side).
  source_module: 'manual' | 'payroll' | 'checkout_refund' | 'inventory'
  source_id: string | null
  created_by: string | null
  created_at: string
  updated_at: string
}

export interface ExpenseAttachmentRow {
  id: string
  expense_id: string
  storage_path: string
  file_name: string
  mime_type: 'image/jpeg' | 'image/png' | 'image/webp' | 'application/pdf'
  size_bytes: number
  uploaded_by: string | null
  uploaded_at: string
}

export interface ExpenseBudgetRow {
  id: string
  category_id: string | null          // NULL = "overall" budget
  period_type: BudgetPeriodType
  period_start: string                // YYYY-MM-DD (always day 1 of period)
  amount: number
  notes: string | null
  created_at: string
  updated_at: string
}

export interface RecurringExpenseTemplateRow {
  id: string
  name: string
  category_id: string
  default_payee_id: string | null
  default_amount: number | null
  default_description: string | null
  default_payment_method: PaymentMethod
  day_of_month: number                // 1..28
  is_active: boolean
  last_generated_for: string | null
  notes: string | null
  created_at: string
  updated_at: string
}

/** Joined shape returned by getExpenses / getExpenseById */
export interface ExpenseRowWithRefs extends ExpenseRow {
  category: Pick<ExpenseCategoryRow, 'id' | 'name' | 'slug' | 'category_group'>
  payee:    Pick<ExpensePayeeRow, 'id' | 'name' | 'payee_type'> | null
  attachments: ExpenseAttachmentRow[]
}

// ─── HR module ───────────────────────────────────────────────────────────────

export type Department =
  | 'management' | 'frontdesk' | 'housekeeping' | 'kitchen' | 'f_and_b'
  | 'security'   | 'maintenance' | 'gardener'   | 'accounts' | 'other'

export type Gender = 'male' | 'female' | 'other'

export type EmploymentStatus = 'active' | 'on_leave' | 'terminated' | 'resigned'

export type AttendanceStatus =
  | 'present' | 'absent' | 'paid_leave' | 'unpaid_leave'
  | 'weekly_off' | 'holiday' | 'half_day'

export type SalaryAdjustmentType =
  | 'fine' | 'bonus' | 'eid_bonus' | 'advance'
  | 'loan_repayment' | 'other_addition' | 'other_deduction'

export type LoanStatus = 'active' | 'closed' | 'written_off'

export type PayrollRunStatus = 'draft' | 'finalized'

export interface EmployeeRow {
  id: string
  employee_code: string
  full_name: string
  photo_url: string | null
  designation: string
  department: Department
  nid_number: string | null
  date_of_birth: string | null
  gender: Gender | null
  blood_group: string | null
  phone: string
  email: string | null
  present_address: string | null
  permanent_address: string | null
  emergency_contact_name: string | null
  emergency_contact_phone: string | null
  emergency_contact_relation: string | null
  joining_date: string
  employment_status: EmploymentStatus
  termination_date: string | null
  termination_reason: string | null
  is_live_in: boolean
  meal_allowance_in_kind: boolean
  expense_payee_id: string | null
  /** Sales attribution: when true, this employee can be picked as the rep on a booking. */
  is_sales: boolean
  /** Free-form team grouping label, used by /hr/sales reports. */
  sales_team: string | null
  notes: string | null
  created_at: string
  updated_at: string
}

export interface SalaryStructureRow {
  id: string
  employee_id: string
  effective_from: string
  effective_to: string | null
  basic: number
  house_rent: number
  medical: number
  transport: number
  mobile: number
  other_allowance: number
  gross: number
  notes: string | null
  created_at: string
}

export interface LeaveTypeRow {
  id: string
  name: string
  slug: string
  default_annual_balance: number
  is_paid: boolean
  display_order: number
  is_active: boolean
  created_at: string
}

export interface LeaveBalanceRow {
  id: string
  employee_id: string
  leave_type_id: string
  year: number
  opening_balance: number
  accrued: number
  used: number
  available: number
}

export interface AttendanceRow {
  id: string
  employee_id: string
  date: string
  status: AttendanceStatus
  leave_type_id: string | null
  notes: string | null
  marked_by: string | null
  marked_at: string
}

export interface SalaryAdjustmentRow {
  id: string
  employee_id: string
  applies_to_month: string          // YYYY-MM-01
  type: SalaryAdjustmentType
  amount: number
  description: string | null
  loan_id: string | null
  created_by: string | null
  created_at: string
  payroll_run_line_id: string | null
}

export interface LoanRow {
  id: string
  employee_id: string
  principal: number
  monthly_installment: number
  amount_repaid: number
  outstanding: number
  taken_on: string
  repayment_starts: string
  status: LoanStatus
  notes: string | null
  created_at: string
}

export interface ServiceChargePayoutRow {
  id: string
  employee_id: string
  applies_to_month: string
  amount: number
  notes: string | null
  created_by: string | null
  created_at: string
}

export interface PayrollRunRow {
  id: string
  period: string                    // YYYY-MM-01
  status: PayrollRunStatus
  generated_at: string
  generated_by: string | null
  finalized_at: string | null
  finalized_by: string | null
  total_gross: number
  total_net: number
  notes: string | null
}

export interface PayrollRunLineRow {
  id: string
  payroll_run_id: string
  employee_id: string
  basic: number
  house_rent: number
  medical: number
  transport: number
  mobile: number
  other_allowance: number
  gross: number
  days_in_month: number
  days_present: number
  days_absent: number
  days_paid_leave: number
  days_unpaid_leave: number
  days_weekly_off: number
  days_holiday: number
  unpaid_deduction: number
  bonuses: number
  eid_bonus: number
  other_additions: number
  fines: number
  advance_deduction: number
  loan_deduction: number
  other_deductions: number
  service_charge: number
  net_pay: number
  expense_id: string | null
  payment_method: PaymentMethod | null
  paid_at: string | null
  notes: string | null
}

/** Employee with the currently-effective salary structure attached. */
export interface EmployeeWithCurrentSalary extends EmployeeRow {
  current_salary: SalaryStructureRow | null
}

/** Lightweight projection used by the Sales Rep dropdown + attribution rollups. */
export type SalesEmployee = Pick<EmployeeRow,
  'id' | 'employee_code' | 'full_name' | 'sales_team'>


// ─── Auth & Roles ────────────────────────────────────────────────────────────

export type RoleSlug       = 'admin' | 'manager' | 'front_desk' | 'accountant' | 'reservation' | 'corporate_sales' | 'operations_manager' | 'md' | 'review_collector' | 'inventory' | 'landscaping'
export type ModuleSlug     = 'bookings' | 'checkout' | 'expenses' | 'hr' | 'reports' | 'settings' | 'availability' | 'attendance' | 'coffee_shop' | 'inventory' | 'crm' | 'fixed_assets' | 'qa' | 'menus' | 'enquiries' | 'field_visits' | 'kitchen' | 'landscaping'
export type PermissionLevel = 'none' | 'read' | 'write'

export interface RoleRow {
  id: string
  slug: RoleSlug
  display_name: string
  description: string | null
  is_system: boolean
  display_order: number
  created_at: string
}

export interface ModuleRow {
  id: string
  slug: ModuleSlug
  display_name: string
  description: string | null
  display_order: number
}

export interface RolePermissionRow {
  id: string
  role_id: string
  module_id: string
  level: PermissionLevel
  updated_at: string
  updated_by: string | null
}

export interface UserProfileRow {
  user_id: string
  full_name: string
  email: string
  role_id: string
  is_active: boolean
  phone: string | null
  sales_start_date: string | null   // CRM: rep onboarding "Day 1" for KPI tracking
  created_by: string | null
  created_at: string
  updated_at: string
  last_login_at: string | null
}

export interface UserProfileWithRole extends UserProfileRow {
  role: Pick<RoleRow, 'id' | 'slug' | 'display_name'>
}

export interface RoleWithPermissions extends RoleRow {
  permissions: Array<RolePermissionRow & {
    module: Pick<ModuleRow, 'id' | 'slug' | 'display_name'>
  }>
}

// ─── Checkout module ─────────────────────────────────────────────────────────

export type CheckoutStatus       = 'draft' | 'finalized' | 'voided'
export type CheckoutPaymentMethod = 'cash' | 'bkash' | 'card' | 'bank_transfer' | 'other'

export interface ChargeCategoryRow {
  id: string
  slug: string
  display_name: string
  display_order: number
  is_active: boolean
  created_at: string
}

export interface ChargeItemRow {
  id: string
  category_id: string
  name: string
  default_price: number
  description: string | null
  is_active: boolean
  /** Visible in the Coffee Shop POS picker. Default true. */
  is_available_in_coffee_shop: boolean
  /** Selectable as an extra to add to a guest booking via Add Charge. Default true. */
  is_available_as_room_extra: boolean
  /** Inventory item this menu entry deducts from when sold (coffee shop stock). */
  inv_item_id: string | null
  display_order: number
  created_at: string
  updated_at: string
}

export interface CheckoutRow {
  id: string
  booking_id: string
  status: CheckoutStatus
  advance_amount: number
  charges_total: number
  payments_total: number
  net_due: number              // generated
  refund_amount: number
  refund_expense_id: string | null
  notes: string | null
  finalized_at: string | null
  finalized_by: string | null
  voided_at: string | null
  voided_by: string | null
  void_reason: string | null
  // Discount (Phase B). Default 0 / null when never applied.
  discount_amount: number
  discount_pct: number
  discount_reason: string | null
  discount_applied_by: string | null
  discount_applied_at: string | null
  // Actual guest count audit (Phase C). NULL = "as booked".
  actual_adults: number | null
  actual_children: number | null
  guest_reduction_reason: string | null
  guest_reduction_recorded_by: string | null
  guest_reduction_recorded_at: string | null
  // Who paid the bill (one payer per checkout). NULL on older checkouts.
  payer_name?: string | null
  payer_phone?: string | null
  payer_is_booker?: boolean
  payer_set_by?: string | null
  payer_set_at?: string | null
  created_at: string
  updated_at: string
}

export type AdminAlertEvent =
  | 'discount_applied' | 'guest_reduced' | 'checkout_voided'
  | 'refund_recorded'  | 'booking_cancelled' | 'booking_no_show' | 'user_deactivated'
  /** A departed guest's balance has gone unpaid past the alert threshold. */
  | 'due_overdue'
  /** A logged advance instalment was changed after the fact — amount, tender, date or account. */
  | 'advance_corrected'
  /** A logged advance instalment was deleted. */
  | 'advance_removed'
  /** A confirmed booking (or confirmed quote) was changed after submission — details,
   *  rooms, dates, advance total, sales rep. */
  | 'booking_edited'
  /** Rooms taken off sale, a block's dates or rooms changed, or a block released. */
  | 'room_block_created' | 'room_block_changed' | 'room_block_released'
  /** Package room prices changed (Room prices grid or the package form). */
  | 'room_prices_changed'
  /** The revenue % staff see for a month was set or changed (admin only). */
  | 'revenue_display_changed'
  /** A user was signed out of one or all devices, or everyone was (emergency). */
  | 'sessions_revoked'
  /** An admin reset a user's password. */
  | 'password_reset'
  /** Corporate Sales asked for a money/cancel change on their booking. */
  | 'change_requested'
  /** The admin approved or rejected such a request. */
  | 'change_request_decided'
  /** Landscaping: bills on a requisition went over its approved amount. */
  | 'landscaping_over_budget'
  /** Landscaping: a recorded payment or expense was removed (admin correction). */
  | 'landscaping_money_changed'
  /** Landscaping: a past paper requisition (with its bills and payments) was entered. */
  | 'landscaping_past_entry'

export interface AdminAlertRow {
  id: string
  event_type: AdminAlertEvent
  entity_type: string
  entity_id: string
  summary: string
  payload: Record<string, unknown> | null
  acknowledged_at: string | null
  acknowledged_by: string | null
  created_by: string | null
  created_at: string
}

export interface CheckoutChargeRow {
  id: string
  checkout_id: string
  category_id: string
  charge_item_id: string | null
  description: string
  quantity: number
  unit_price: number
  amount: number               // generated
  notes: string | null
  added_by: string | null
  added_at: string
}

export interface CheckoutPaymentRow {
  id: string
  checkout_id: string
  amount: number
  method: CheckoutPaymentMethod
  reference: string | null
  paid_at: string
  recorded_by: string | null
  notes: string | null
  /** Which of the resort's accounts/terminals took it. Mandatory for card and
   *  bank transfer — a statement covers one account, never a whole method.
   *  Optional on the type because rows predate migration 004/005. */
  account_id?: string | null
  /** Last four digits of the card, for dispute lookups. */
  card_last4?: string | null
}

export interface ChargeItemWithCategory extends ChargeItemRow {
  category: Pick<ChargeCategoryRow, 'id' | 'slug' | 'display_name'>
}

export interface CheckoutChargeWithRefs extends CheckoutChargeRow {
  category: Pick<ChargeCategoryRow, 'id' | 'slug' | 'display_name'>
  charge_item: Pick<ChargeItemRow, 'id' | 'name'> | null
}

export interface CheckoutWithFull extends CheckoutRow {
  booking: BookingRow
  charges: CheckoutChargeWithRefs[]
  payments: CheckoutPaymentRow[]
}

// ─── Derived / Computed Types ──────────────────────────────────────────────────

/** Complete package state captured at quote/booking creation time */
export interface PackageSnapshot {
  package_id: string
  name: string
  type: PackageType
  weekday_adult: number
  friday_adult: number
  holiday_adult: number
  child_meal: number
  driver_price: number
  extra_person: number
  extra_bed: number
  check_in: string
  check_out: string
  title: string | null
  intro: string | null
  meals: string | null
  activities: string | null
  experience: string | null
  why_choose_us: string | null
  cta: string | null
  notes: string | null
  room_prices: Partial<Record<RoomType, number>>
  // Meal flags (may be absent on old snapshots — default gracefully)
  includes_breakfast?: boolean
  includes_lunch?:     boolean
  includes_dinner?:    boolean
  includes_snacks?:    boolean
  snapshotted_at: string
}

/** Individual line item for pricing breakdown */
export type LineItemKind =
  | 'room'
  | 'adult'
  | 'extra_person'
  | 'child_meal'
  | 'driver'
  | 'extra'
  | 'service_charge'
  | 'vat'

export interface LineItem {
  label: string
  qty: number
  unit_price: number
  nights: number | null
  subtotal: number
  /** Stable identifier for the kind of charge — preferred over label parsing.
   *  Optional for legacy bookings whose snapshots predate this field. */
  kind?: LineItemKind
}

/** Custom extra item added to a quote/booking */
export interface ExtraItem {
  label: string
  qty: number
  unit_price: number
}

/** Result from the availability engine */
export interface AvailabilityResult {
  room_type: RoomType
  display_name: string
  total_units: number
  /** The half the caller asked about (day for daylong, night otherwise). */
  booked: number
  available: number
  /** Both halves — they differ when rooms are handed over in the evening. */
  booked_day?: number
  available_day?: number
  booked_night?: number
  available_night?: number
  /** Free the whole day (the headline), and the extra rooms that free up
   *  only after the evening handover / only until it. */
  available_both?: number
  available_after_evening?: number
  available_until_evening?: number
  /** Units taken off sale by a room block, and why. */
  blocked?:      number
  block_reason?: string | null
  daylong_only: boolean
}

/** Package with its room prices (joined) */
export interface PackageWithPrices extends PackageRow {
  room_prices: PackageRoomPriceRow[]
}

/** Quote with its rooms (joined) */
export interface QuoteWithRooms extends QuoteRow {
  rooms: QuoteRoomRow[]
  /** Populated for package_type 'group'; absent otherwise. */
  days?: GroupDayWithRooms[]
}

/** Booking with its rooms (joined) */
export interface BookingWithRooms extends BookingRow {
  rooms: BookingRoomRow[]
  /** The bill after checkout (list view): extras, checkout discount and payments included. */
  final?: import('@/lib/bookings/final-bill').FinalBill
  /** Populated for package_type 'group'; absent otherwise. */
  days?: GroupDayWithRooms[]
}

/** Settings map for easy access */
export type SettingsMap = Record<string, string>

// ─── Database type (Supabase shape) ────────────────────────────────────────────
// Matches the structure expected by @supabase/supabase-js v2

export interface Database {
  public: {
    PostgrestVersion: "12"
    Tables: {
      room_inventory: {
        Row: RoomInventoryRow
        Insert: RoomInventoryRow
        Update: Partial<RoomInventoryRow>
        Relationships: []
      }
      packages: {
        Row: PackageRow
        Insert: Omit<PackageRow, 'id' | 'created_at' | 'updated_at'>
        Update: Partial<Omit<PackageRow, 'id' | 'created_at' | 'updated_at'>>
        Relationships: []
      }
      package_room_prices: {
        Row: PackageRoomPriceRow
        Insert: Omit<PackageRoomPriceRow, 'id'>
        Update: Partial<Omit<PackageRoomPriceRow, 'id'>>
        Relationships: []
      }
      settings: {
        Row: SettingRow
        Insert: Omit<SettingRow, 'updated_at'>
        Update: Partial<Omit<SettingRow, 'updated_at'>>
        Relationships: []
      }
      holiday_dates: {
        Row: HolidayDateRow
        Insert: Omit<HolidayDateRow, 'id' | 'created_at'>
        Update: Partial<Omit<HolidayDateRow, 'id' | 'created_at'>>
        Relationships: []
      }
      quotes: {
        Row: QuoteRow
        Insert: Omit<QuoteRow, 'id' | 'nights' | 'total' | 'due_advance' | 'remaining' | 'created_at' | 'updated_at'>
        Update: Partial<Omit<QuoteRow, 'id' | 'nights' | 'total' | 'due_advance' | 'remaining' | 'created_at' | 'updated_at'>>
        Relationships: []
      }
      quote_rooms: {
        Row: QuoteRoomRow
        Insert: Omit<QuoteRoomRow, 'id'>
        Update: Partial<Omit<QuoteRoomRow, 'id'>>
        Relationships: []
      }
      bookings: {
        Row: BookingRow
        Insert: Omit<BookingRow, 'id' | 'nights' | 'total' | 'due_advance' | 'remaining' | 'created_at' | 'updated_at'>
        Update: Partial<Omit<BookingRow, 'id' | 'nights' | 'total' | 'due_advance' | 'remaining' | 'created_at' | 'updated_at'>>
        Relationships: []
      }
      booking_rooms: {
        Row: BookingRoomRow
        Insert: Omit<BookingRoomRow, 'id'>
        Update: Partial<Omit<BookingRoomRow, 'id'>>
        Relationships: []
      }
      history_log: {
        Row: HistoryLogRow
        Insert: Omit<HistoryLogRow, 'id' | 'created_at'>
        Update: never
        Relationships: []
      }
      expense_categories: {
        Row: ExpenseCategoryRow
        Insert: Omit<ExpenseCategoryRow, 'id' | 'created_at'>
        Update: Partial<Omit<ExpenseCategoryRow, 'id' | 'created_at'>>
        Relationships: []
      }
      expense_payees: {
        Row: ExpensePayeeRow
        Insert: Omit<ExpensePayeeRow, 'id' | 'created_at'>
        Update: Partial<Omit<ExpensePayeeRow, 'id' | 'created_at'>>
        Relationships: []
      }
      expenses: {
        Row: ExpenseRow
        Insert: Omit<ExpenseRow, 'id' | 'created_at' | 'updated_at'>
        Update: Partial<Omit<ExpenseRow, 'id' | 'created_at' | 'updated_at'>>
        Relationships: []
      }
      expense_attachments: {
        Row: ExpenseAttachmentRow
        Insert: Omit<ExpenseAttachmentRow, 'id' | 'uploaded_at'>
        Update: Partial<Omit<ExpenseAttachmentRow, 'id' | 'uploaded_at'>>
        Relationships: []
      }
      expense_budgets: {
        Row: ExpenseBudgetRow
        Insert: Omit<ExpenseBudgetRow, 'id' | 'created_at' | 'updated_at'>
        Update: Partial<Omit<ExpenseBudgetRow, 'id' | 'created_at' | 'updated_at'>>
        Relationships: []
      }
      recurring_expense_templates: {
        Row: RecurringExpenseTemplateRow
        Insert: Omit<RecurringExpenseTemplateRow, 'id' | 'created_at' | 'updated_at'>
        Update: Partial<Omit<RecurringExpenseTemplateRow, 'id' | 'created_at' | 'updated_at'>>
        Relationships: []
      }
      employees: {
        Row: EmployeeRow
        Insert: Omit<EmployeeRow, 'id' | 'created_at' | 'updated_at'>
        Update: Partial<Omit<EmployeeRow, 'id' | 'created_at' | 'updated_at'>>
        Relationships: []
      }
      salary_structures: {
        Row: SalaryStructureRow
        Insert: Omit<SalaryStructureRow, 'id' | 'gross' | 'created_at'>
        Update: Partial<Omit<SalaryStructureRow, 'id' | 'gross' | 'created_at'>>
        Relationships: []
      }
      leave_types: {
        Row: LeaveTypeRow
        Insert: Omit<LeaveTypeRow, 'id' | 'created_at'>
        Update: Partial<Omit<LeaveTypeRow, 'id' | 'created_at'>>
        Relationships: []
      }
      leave_balances: {
        Row: LeaveBalanceRow
        Insert: Omit<LeaveBalanceRow, 'id' | 'available'>
        Update: Partial<Omit<LeaveBalanceRow, 'id' | 'available'>>
        Relationships: []
      }
      attendance: {
        Row: AttendanceRow
        Insert: Omit<AttendanceRow, 'id' | 'marked_at'>
        Update: Partial<Omit<AttendanceRow, 'id' | 'marked_at'>>
        Relationships: []
      }
      salary_adjustments: {
        Row: SalaryAdjustmentRow
        Insert: Omit<SalaryAdjustmentRow, 'id' | 'created_at'>
        Update: Partial<Omit<SalaryAdjustmentRow, 'id' | 'created_at'>>
        Relationships: []
      }
      loans: {
        Row: LoanRow
        Insert: Omit<LoanRow, 'id' | 'outstanding' | 'created_at'>
        Update: Partial<Omit<LoanRow, 'id' | 'outstanding' | 'created_at'>>
        Relationships: []
      }
      service_charge_payouts: {
        Row: ServiceChargePayoutRow
        Insert: Omit<ServiceChargePayoutRow, 'id' | 'created_at'>
        Update: Partial<Omit<ServiceChargePayoutRow, 'id' | 'created_at'>>
        Relationships: []
      }
      payroll_runs: {
        Row: PayrollRunRow
        Insert: Omit<PayrollRunRow, 'id' | 'generated_at'>
        Update: Partial<Omit<PayrollRunRow, 'id' | 'generated_at'>>
        Relationships: []
      }
      payroll_run_lines: {
        Row: PayrollRunLineRow
        Insert: Omit<PayrollRunLineRow, 'id'>
        Update: Partial<Omit<PayrollRunLineRow, 'id'>>
        Relationships: []
      }
      roles: {
        Row: RoleRow
        Insert: Omit<RoleRow, 'id' | 'created_at'>
        Update: Partial<Omit<RoleRow, 'id' | 'created_at'>>
        Relationships: []
      }
      modules: {
        Row: ModuleRow
        Insert: Omit<ModuleRow, 'id'>
        Update: Partial<Omit<ModuleRow, 'id'>>
        Relationships: []
      }
      role_permissions: {
        Row: RolePermissionRow
        Insert: Omit<RolePermissionRow, 'id' | 'updated_at'>
        Update: Partial<Omit<RolePermissionRow, 'id' | 'updated_at'>>
        Relationships: []
      }
      user_profiles: {
        Row: UserProfileRow
        Insert: Omit<UserProfileRow, 'created_at' | 'updated_at'>
        Update: Partial<Omit<UserProfileRow, 'user_id' | 'created_at' | 'updated_at'>>
        Relationships: []
      }
      charge_categories: {
        Row: ChargeCategoryRow
        Insert: Omit<ChargeCategoryRow, 'id' | 'created_at'>
        Update: Partial<Omit<ChargeCategoryRow, 'id' | 'created_at'>>
        Relationships: []
      }
      charge_items: {
        Row: ChargeItemRow
        Insert: Omit<ChargeItemRow, 'id' | 'created_at' | 'updated_at'>
        Update: Partial<Omit<ChargeItemRow, 'id' | 'created_at' | 'updated_at'>>
        Relationships: []
      }
      checkouts: {
        Row: CheckoutRow
        Insert: Omit<CheckoutRow, 'id' | 'net_due' | 'created_at' | 'updated_at'>
        Update: Partial<Omit<CheckoutRow, 'id' | 'net_due' | 'created_at' | 'updated_at'>>
        Relationships: []
      }
      checkout_charges: {
        Row: CheckoutChargeRow
        Insert: Omit<CheckoutChargeRow, 'id' | 'amount' | 'added_at'>
        Update: Partial<Omit<CheckoutChargeRow, 'id' | 'amount' | 'added_at'>>
        Relationships: []
      }
      checkout_payments: {
        Row: CheckoutPaymentRow
        Insert: Omit<CheckoutPaymentRow, 'id' | 'paid_at'>
        Update: Partial<Omit<CheckoutPaymentRow, 'id' | 'paid_at'>>
        Relationships: []
      }
      admin_alerts: {
        Row: AdminAlertRow
        Insert: Omit<AdminAlertRow, 'id' | 'created_at'>
        Update: Partial<Omit<AdminAlertRow, 'id' | 'created_at'>>
        Relationships: []
      }
    }
    Views: Record<string, never>
    Functions: {
      get_availability_range: {
        Args: { p_from: string; p_to: string }
        Returns: { check_date: string; check_room_type: RoomType; qty_booked: number }[]
      }
    }
    Enums: {
      package_type: PackageType
      booking_status: BookingStatus
      history_event: HistoryEvent
      room_type: RoomType
    }
    CompositeTypes: Record<string, never>
  }
}

// ─── Enquiries (leads from the public marketing website) ─────────────────────

export type EnquiryStatus = 'new' | 'contacted' | 'won' | 'lost'

export interface EnquiryRow {
  id:           string
  /** The public site's own enquiry id (cuid). Unique; drives idempotent upsert. */
  source_id:    string | null
  type:         string
  /** Free-text date the visitor typed — not a real calendar date. */
  date_text:    string | null
  pax:          number
  organisation: string | null
  name:         string
  phone:        string
  email:        string | null
  note:         string | null
  /** Page path / referrer / utm captured client-side on the public site. */
  source:       Record<string, unknown> | null
  status:       EnquiryStatus
  staff_notes:  string | null
  /** NULL = not yet opened by staff. Drives the sidebar "new enquiries" badge. */
  seen_at:      string | null
  /** When the lead was submitted on the public site. */
  submitted_at: string | null
  created_at:   string
  updated_at:   string
}
