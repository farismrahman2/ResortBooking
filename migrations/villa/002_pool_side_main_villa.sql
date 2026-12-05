-- ─────────────────────────────────────────────────────────────────────────────
-- Villa · 002 — the Pool-Side Main Villa (nine rooms sold as one unit)
--
-- 101 Super Premium, 102 Premium, 108 Premium Deluxe, 202 + 205 Deluxe,
-- 203 + 206 Superior Deluxe, 204 + 207 Eco Deluxe — 18 guests included.
-- Like the two-bedroom villa it owns no rooms: COMPOSITE_ROOMS in
-- lib/config/rooms.ts lists its rooms, and the engine expands it into each
-- room under that room's own type for every availability check.
--
-- TWO PASSES (applied 2026-12-05). Postgres will not use a new enum value in
-- the transaction that added it, so PASS 1 runs on its own.
-- ─────────────────────────────────────────────────────────────────────────────

-- ── PASS 1 ───────────────────────────────────────────────────────────────────
ALTER TYPE room_type ADD VALUE IF NOT EXISTS 'pool_villa';

-- ── PASS 2 (after PASS 1 has committed) ──────────────────────────────────────
INSERT INTO room_inventory (room_type, display_name, total_units, daylong_only, display_order)
SELECT 'pool_villa', 'Pool-Side Main Villa', 1, false, 9
WHERE NOT EXISTS (SELECT 1 FROM room_inventory WHERE room_type = 'pool_villa');

-- Starting price per package = the nine rooms' current prices added up
-- (Night Stay: ৳136,500). Packages where any of those rooms is priced 0 get
-- no villa price — left blank to set by hand. Editable in Settings → Packages.
WITH parts(room_type, n) AS (VALUES
  ('super_premium', 1), ('premium', 1), ('premium_deluxe', 1),
  ('deluxe', 2), ('superior_deluxe', 2), ('eco_deluxe', 2)
), sums AS (
  SELECT r.package_id, SUM(r.price * parts.n) AS total, COUNT(*) FILTER (WHERE r.price > 0) AS priced
  FROM package_room_prices r JOIN parts ON parts.room_type = r.room_type::text
  GROUP BY r.package_id
)
INSERT INTO package_room_prices (package_id, room_type, price)
SELECT s.package_id, 'pool_villa', s.total
FROM sums s
WHERE s.priced = 6
  AND NOT EXISTS (SELECT 1 FROM package_room_prices v WHERE v.package_id = s.package_id AND v.room_type = 'pool_villa');
