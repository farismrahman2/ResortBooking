'use client'

import { useState, useMemo, useDeferredValue } from 'react'
import { useShownRows, ShowMoreButton } from '@/components/ui/ShowMore'
import { Search, ArrowUpDown, Building2 } from 'lucide-react'
import { Tabs } from '@/components/ui/Tabs'
import { BookingTable } from '@/components/bookings/BookingTable'
import type { BookingWithRooms } from '@/lib/supabase/types'

type TabId   = 'all' | 'confirmed' | 'checked_out' | 'no_show' | 'cancelled'
type SortDir = 'asc' | 'desc'

interface BookingsClientProps {
  bookings: BookingWithRooms[]
}

export function BookingsClient({ bookings }: BookingsClientProps) {
  const [activeTab,      setActiveTab]      = useState<TabId>('all')
  const [search,         setSearch]         = useState('')
  const [packageFilter,  setPackageFilter]  = useState('')
  const [sortDir,        setSortDir]        = useState<SortDir>('asc')
  const [dateFrom,       setDateFrom]       = useState('')
  const [dateTo,         setDateTo]         = useState('')
  const [corporateOnly,  setCorporateOnly]  = useState(false)
  // Filtering 1000 rows per keystroke lagged the input on phones; the list
  // now catches up a beat behind the typing instead.
  const searchTerm = useDeferredValue(search)

  // Derive unique package names from snapshot
  const packageNames = useMemo(() => {
    const names = new Set(bookings.map((b) => b.package_snapshot?.name).filter(Boolean))
    return Array.from(names).sort() as string[]
  }, [bookings])

  const counts = useMemo(() => {
    const by = (s: string) => bookings.filter((b) => b.status === s).length
    return { all: bookings.length, confirmed: by('confirmed'), checked_out: by('checked_out'), no_show: by('no_show'), cancelled: by('cancelled') }
  }, [bookings])

  const tabs = [
    { id: 'all',       label: 'All',       count: counts.all },
    { id: 'confirmed',   label: 'Confirmed',   count: counts.confirmed },
    { id: 'checked_out', label: 'Checked out', count: counts.checked_out },
    { id: 'no_show',     label: 'No-show',     count: counts.no_show },
    { id: 'cancelled',   label: 'Cancelled',   count: counts.cancelled },
  ]

  const filtered = useMemo<BookingWithRooms[]>(() => {
    let list = [...bookings]

    // Tab filter
    if (activeTab !== 'all') list = list.filter((b) => b.status === activeTab)

    // Corporate-only filter
    if (corporateOnly) list = list.filter((b) => (b as any).is_corporate === true)

    // Package filter
    if (packageFilter) list = list.filter((b) => b.package_snapshot?.name === packageFilter)

    // Date range filter
    if (dateFrom) list = list.filter((b) => b.visit_date >= dateFrom)
    if (dateTo)   list = list.filter((b) => b.visit_date <= dateTo)

    // Search
    if (searchTerm.trim()) {
      const term = searchTerm.trim().toLowerCase()
      list = list.filter(
        (b) =>
          b.customer_name.toLowerCase().includes(term) ||
          b.customer_phone.toLowerCase().includes(term) ||
          b.booking_number.toLowerCase().includes(term),
      )
    }

    // Sort by visit_date
    list.sort((a, b) =>
      sortDir === 'asc'
        ? a.visit_date.localeCompare(b.visit_date)
        : b.visit_date.localeCompare(a.visit_date),
    )

    return list
  }, [bookings, activeTab, packageFilter, dateFrom, dateTo, searchTerm, sortDir, corporateOnly])

  const page = useShownRows(filtered.length, [activeTab, packageFilter, dateFrom, dateTo, searchTerm, sortDir, corporateOnly].join('|'))
  const visible = useMemo(() => filtered.slice(0, page.shown), [filtered, page.shown])

  return (
    <div className="flex flex-col gap-4">
      {/* Tab bar */}
      <Tabs items={tabs} active={activeTab} onChange={(id) => {
        setActiveTab(id as TabId)
        // Past stays read newest first; upcoming ones soonest first.
        setSortDir(id === 'checked_out' || id === 'no_show' || id === 'cancelled' ? 'desc' : 'asc')
      }} />

      {/* Filters row */}
      <div className="flex flex-wrap items-center gap-3 px-1">
        {/* Search */}
        <div className="relative flex-1 min-w-[200px] max-w-sm">
          <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
          <input
            type="search"
            placeholder="Search by name, phone or booking #…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full rounded-lg border border-gray-300 bg-white py-2 pl-9 pr-3 text-sm placeholder:text-gray-400 focus:border-forest-600 focus:outline-none focus:ring-2 focus:ring-forest-200"
          />
        </div>

        {/* Package filter */}
        {packageNames.length > 0 && (
          <select
            value={packageFilter}
            onChange={(e) => setPackageFilter(e.target.value)}
            className="rounded-lg border border-gray-300 bg-white py-2 pl-3 pr-8 text-sm text-gray-700 focus:border-forest-600 focus:outline-none focus:ring-2 focus:ring-forest-200"
          >
            <option value="">All Packages</option>
            {packageNames.map((name) => (
              <option key={name} value={name}>{name}</option>
            ))}
          </select>
        )}

        {/* Date range */}
        <div className="flex items-center gap-1.5">
          <input
            type="date"
            value={dateFrom}
            onChange={(e) => setDateFrom(e.target.value)}
            title="Filter from date"
            className="rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm text-gray-700 focus:border-forest-600 focus:outline-none focus:ring-2 focus:ring-forest-200"
          />
          <span className="text-xs text-gray-400">→</span>
          <input
            type="date"
            value={dateTo}
            onChange={(e) => setDateTo(e.target.value)}
            title="Filter to date"
            className="rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm text-gray-700 focus:border-forest-600 focus:outline-none focus:ring-2 focus:ring-forest-200"
          />
          {(dateFrom || dateTo) && (
            <button
              onClick={() => { setDateFrom(''); setDateTo('') }}
              className="text-xs text-gray-400 hover:text-gray-600 px-1"
              title="Clear date filter"
            >✕</button>
          )}
        </div>

        {/* Corporate-only toggle */}
        <button
          onClick={() => setCorporateOnly((v) => !v)}
          className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-sm font-medium transition-colors ${
            corporateOnly
              ? 'border-indigo-500 bg-indigo-50 text-indigo-800'
              : 'border-gray-300 bg-white text-gray-700 hover:bg-gray-50'
          }`}
          title={corporateOnly ? 'Showing corporate bookings only — click to clear' : 'Show corporate bookings only'}
        >
          <Building2 size={13} className={corporateOnly ? 'text-indigo-600' : 'text-gray-500'} />
          Corporate only
        </button>

        {/* Date sort toggle */}
        <button
          onClick={() => setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'))}
          className="inline-flex items-center gap-1.5 rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 transition-colors"
          title={sortDir === 'asc' ? 'Showing earliest first — click for latest first' : 'Showing latest first — click for earliest first'}
        >
          <ArrowUpDown size={13} className="text-gray-500" />
          {sortDir === 'asc' ? 'Earliest first' : 'Latest first'}
        </button>
      </div>

      {/* Table */}
      <BookingTable bookings={visible} />
      <ShowMoreButton shown={page.shown} total={filtered.length} onMore={page.more} onAll={page.all} />
    </div>
  )
}
