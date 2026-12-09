'use client'

import { useEffect, useState } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import { Search, X } from 'lucide-react'
import { cn } from '@/lib/utils'

const FILTERS = [
  { value: 'today',     label: 'Today' },
  { value: 'past_due',  label: 'Past due' },
  { value: 'drafts',    label: 'Drafts' },
  { value: 'finalized', label: 'Checked out' },
  { value: 'all',       label: 'All' },
] as const

export function CheckoutFilterBar({ active, pastDueCount = 0, q = '' }: {
  active: string
  /** Shown on the Past due tab so nobody has to open it to know it's empty. */
  pastDueCount?: number
  /** The current search (guest name, phone or booking number). */
  q?: string
}) {
  const router       = useRouter()
  const searchParams = useSearchParams()
  const [text, setText] = useState(q)
  useEffect(() => setText(q), [q])

  function go(next: { filter?: string; q?: string }) {
    const params = new URLSearchParams(searchParams.toString())
    if (next.filter !== undefined) params.set('filter', next.filter)
    if (next.q !== undefined) {
      if (next.q.trim()) params.set('q', next.q.trim()); else params.delete('q')
      // A search looks through every stay (or only checked-out ones on that
      // tab) — not just today's list, where an old guest would never be.
      if (next.q.trim() && params.get('filter') !== 'finalized') params.set('filter', 'all')
    }
    router.replace(`/checkout?${params.toString()}`)
  }

  return (
    <div className="space-y-2">
      <form
        role="search"
        onSubmit={(e) => { e.preventDefault(); go({ q: text }) }}
        className="flex gap-2"
      >
        <div className="relative min-w-0 flex-1">
          <Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
          <input
            type="search"
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder="Find a checkout — guest or payer name, phone, booking no."
            aria-label="Search checkouts"
            className="min-h-[44px] w-full rounded-xl border border-gray-200 bg-white pl-9 pr-9 text-sm focus:border-violet-400 focus:outline-none focus:ring-2 focus:ring-violet-100"
          />
          {text && (
            <button type="button" aria-label="Clear search" onClick={() => { setText(''); go({ q: '' }) }}
              className="absolute right-2 top-1/2 -translate-y-1/2 rounded-md p-1.5 text-gray-400 hover:bg-gray-100 hover:text-gray-600">
              <X size={14} />
            </button>
          )}
        </div>
        <button type="submit" className="min-h-[44px] flex-shrink-0 rounded-xl bg-violet-700 px-4 text-sm font-medium text-white hover:bg-violet-800">
          Search
        </button>
      </form>

      <div className="flex flex-wrap gap-1 rounded-xl border border-gray-200 bg-white p-1.5">
        {FILTERS.map((f) => (
          <button
            key={f.value}
            type="button"
            onClick={() => go({ filter: f.value })}
            className={cn(
              'inline-flex min-h-[36px] items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-medium transition-colors',
              active === f.value
                ? 'bg-violet-100 text-violet-800'
                : 'text-gray-600 hover:bg-gray-50',
            )}
          >
            {f.label}
            {f.value === 'past_due' && pastDueCount > 0 && (
              <span className="rounded-full bg-red-100 px-1.5 py-0.5 text-[10px] font-bold text-red-700">
                {pastDueCount}
              </span>
            )}
          </button>
        ))}
      </div>
    </div>
  )
}
