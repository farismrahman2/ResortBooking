-- ─────────────────────────────────────────────────────────────────────────────
-- Checkout · 007 — who paid the bill (one payer per checkout)
--
-- Before the first payment at checkout, the checkout person names the payer:
-- the booker in one tap, or someone else's name and phone. Stored once on
-- the checkout and printed on the invoice as "Final payment by". Each payment
-- also keeps a copy of the payer it was taken under, so a later change of
-- payer never rewrites what was recorded. Older checkouts stay NULL ("—").
-- ─────────────────────────────────────────────────────────────────────────────

ALTER TABLE checkouts
  ADD COLUMN IF NOT EXISTS payer_name      TEXT,
  ADD COLUMN IF NOT EXISTS payer_phone     TEXT,
  ADD COLUMN IF NOT EXISTS payer_is_booker BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS payer_set_by    UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS payer_set_at    TIMESTAMPTZ;

ALTER TABLE checkout_payments
  ADD COLUMN IF NOT EXISTS payer_name  TEXT,
  ADD COLUMN IF NOT EXISTS payer_phone TEXT;

-- Find a checkout by the payer's phone.
CREATE INDEX IF NOT EXISTS idx_checkouts_payer_phone ON checkouts (payer_phone) WHERE payer_phone IS NOT NULL;
