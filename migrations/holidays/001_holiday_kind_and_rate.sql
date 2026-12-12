-- ─────────────────────────────────────────────────────────────────────────────
-- Holidays · 001 — every day government offices are closed, with its kind
--
-- The calendar now holds all government holidays (general and executive-order),
-- not only the few used for day-visit pricing. Two uses:
--   • Sales commission: a stay on a holiday (or the night before one) counts
--     0.8× like a Friday or Saturday.
--   • Pricing: only dates with holiday_rate = true charge a package's holiday
--     adult rate. New dates start with it off, so marking the calendar never
--     changes a guest's price by itself; turn it on per date in Settings.
-- ─────────────────────────────────────────────────────────────────────────────

ALTER TABLE holiday_dates
  ADD COLUMN IF NOT EXISTS kind TEXT NOT NULL DEFAULT 'general',      -- general | executive | other
  ADD COLUMN IF NOT EXISTS holiday_rate BOOLEAN NOT NULL DEFAULT true, -- charge the holiday adult rate
  ADD COLUMN IF NOT EXISTS note TEXT;                                   -- source / moon-sighting note

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'holiday_dates_kind_check') THEN
    ALTER TABLE holiday_dates ADD CONSTRAINT holiday_dates_kind_check CHECK (kind IN ('general','executive','other'));
  END IF;
END $$;
