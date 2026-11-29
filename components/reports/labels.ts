import type { LucideIcon } from 'lucide-react'
import {
  AlertTriangle, Banknote, BarChart3, Briefcase, Building2, Calendar, Coins, Hammer,
  Hotel, ListChecks, PieChart, Receipt, ScrollText, TrendingUp, Users, Wallet,
} from 'lucide-react'

export type ReportSection =
  | 'corporate'
  | 'income'
  | 'expenses'
  | 'profitability'
  | 'operations'
  | 'hr'
  | 'checkout'
  | 'coffee_shop'
  | 'weekly'

export interface ReportMeta {
  id:          string
  title:       string
  description: string
  href:        string
  section:     ReportSection
  icon:        LucideIcon
  /** When set, the tile is greyed out unless this module is at least 'read'. */
  module?:     'hr' | 'checkout' | 'expenses' | 'reports'
  /** Phase the report ships in — used to hide/grey unimplemented tiles. */
  phase:       1 | 2 | 3 | 4
}

export const REPORTS: ReportMeta[] = [
  // Corporate
  { id: 'corporate',              title: 'Corporate summary',   description: 'Daily corporate bookings, dues, CRM activity — one place, archived per day', href: '/reports/corporate', section: 'corporate', icon: Building2, phase: 1 },

  // Income
  { id: 'income',                 title: 'Income overview',     description: 'Revenue trends across rooms + extras',           href: '/reports/income',                  section: 'income',        icon: TrendingUp, phase: 1 },
  { id: 'income-by-package',      title: 'Revenue by package',  description: 'Room type / package performance',                href: '/reports/income/by-package',       section: 'income',        icon: Hotel,      phase: 1 },
  { id: 'income-by-day-of-week',  title: 'Day-of-week pattern', description: 'Weekday vs weekend revenue + occupancy',         href: '/reports/income/by-day-of-week',   section: 'income',        icon: Calendar,   phase: 1 },
  { id: 'income-by-payment-method', title: 'Income by payment method', description: 'Daily breakdown by cash / bKash / Nagad / Rocket / card / bank transfer', href: '/reports/income/by-payment-method', section: 'income', icon: Wallet, phase: 1 },
  { id: 'received-by-method',       title: 'Money received by method', description: 'Advances + checkout + coffee shop over any range — match against statements, PDF export', href: '/reports/income/received-by-method', section: 'income', icon: Banknote, phase: 1 },
  { id: 'payment-transactions',     title: 'Payment transactions',     description: 'Every payment line by line — guest, document, method, destination account, slip reference', href: '/reports/income/transactions', section: 'income', icon: ListChecks, phase: 1 },
  { id: 'cash-checkout',            title: 'Cash checkout',            description: 'Cash taken at checkout for the month — booking number and amount only, nothing else', href: '/reports/income/cash-checkout', section: 'income', icon: Banknote, phase: 1 },
  { id: 'advance-payments',         title: 'Advance payments',         description: 'Advances received day by day with the method split — reconcile against the bKash and bank statements', href: '/reports/income/advance-payments', section: 'income', icon: Coins, phase: 1 },
  { id: 'cash-advances',            title: 'Cash advances',            description: 'Who received each cash advance, cash still with staff, and confirming the handover to the office', href: '/reports/cash-advances', section: 'income', icon: Coins, phase: 1 },
  { id: 'dues',                     title: 'Outstanding dues',         description: 'Who still owes after checkout, aged in buckets — chase anything over 5 days', href: '/reports/dues', section: 'income', icon: AlertTriangle, phase: 1 },

  // Expenses & P&L
  { id: 'expenses',               title: 'Expense overview',    description: 'Spend trends + category split',                  href: '/reports/expenses',                section: 'expenses',      icon: Receipt,    module: 'expenses', phase: 1 },
  { id: 'budget-vs-actual',       title: 'Budget vs actual',    description: 'Variance per category',                          href: '/reports/expenses/budget-vs-actual', section: 'expenses',    icon: BarChart3,  module: 'expenses', phase: 1 },
  { id: 'profitability',          title: 'Profitability',       description: 'Top-line P&L, monthly breakdown',                href: '/reports/profitability',           section: 'profitability', icon: Coins,      phase: 1 },
  { id: 'cash-position',          title: 'Cash position',       description: 'Running balance over time',                      href: '/reports/profitability/cash-position', section: 'profitability', icon: Banknote, phase: 1 },

  // Operations
  { id: 'operations',             title: 'Operations',          description: 'Occupancy heatmap + pickup pace',                href: '/reports/operations',              section: 'operations',    icon: PieChart,   phase: 1 },
  { id: 'guests',                 title: 'Guest numbers',       description: 'Guests served over any period — adults, children, drivers, day-by-day', href: '/reports/guests', section: 'operations', icon: Users, phase: 1 },

  // HR
  { id: 'hr-salary-vs-revenue',   title: 'Salary % of revenue', description: 'Payroll cost relative to income',                href: '/reports/hr/salary-vs-revenue',    section: 'hr',            icon: Briefcase, module: 'hr', phase: 1 },
  { id: 'hr-attendance',          title: 'Attendance trends',   description: 'Department breakdown + top absentees',           href: '/reports/hr/attendance',           section: 'hr',            icon: Users,     module: 'hr', phase: 1 },
  { id: 'hr-loan-exposure',       title: 'Loan exposure',       description: 'Outstanding loans + aging buckets',              href: '/reports/hr/loan-exposure',        section: 'hr',            icon: ScrollText, module: 'hr', phase: 1 },

  // Checkout
  { id: 'checkout-extras',        title: 'Extras revenue',      description: 'F&B + ancillary spend per guest',                href: '/reports/checkout/extras-revenue', section: 'checkout',      icon: ListChecks, module: 'checkout', phase: 1 },
  { id: 'checkout-top-items',     title: 'Top-selling items',   description: 'Most-popular charge items by revenue',           href: '/reports/checkout/top-items',      section: 'checkout',      icon: Hammer,     module: 'checkout', phase: 1 },
  { id: 'checkout-by-room-type',  title: 'Extras by room type', description: 'Which room types upsell more',                   href: '/reports/checkout/by-room-type',   section: 'checkout',      icon: Hotel,      module: 'checkout', phase: 1 },

  // Coffee shop
  { id: 'coffee-shop',            title: 'Coffee Shop',         description: 'Standalone walk-in sales — separate from room extras', href: '/reports/coffee-shop',         section: 'coffee_shop',   icon: ListChecks, module: 'reports', phase: 1 },
  { id: 'coffee-shop-cash',       title: 'Cash drawer',         description: 'End-of-day cash reconciliation',                 href: '/reports/coffee-shop/cash',        section: 'coffee_shop',   icon: ListChecks, module: 'reports', phase: 1 },

  // Weekly
  { id: 'weekly',                 title: 'Weekly summary',      description: 'Last week at a glance + anomaly callouts',       href: '/reports/weekly',                  section: 'weekly',        icon: BarChart3,  phase: 1 },
]

export const SECTION_LABELS: Record<ReportSection, string> = {
  corporate:     'Corporate',
  income:        'Income',
  expenses:      'Expenses & P&L',
  profitability: 'Profitability',
  operations:    'Operations',
  hr:            'HR & Payroll',
  checkout:      'Checkout & Extras',
  coffee_shop:   'Coffee Shop',
  weekly:        'Weekly summary',
}

export const SECTION_ORDER: ReportSection[] = [
  'corporate', 'income', 'expenses', 'profitability', 'operations', 'hr', 'checkout', 'coffee_shop', 'weekly',
]
