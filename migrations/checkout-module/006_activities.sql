-- ─────────────────────────────────────────────────────────────────────────────
-- Checkout · 006 — Activities as extra charges
--
-- A new "Activities" charge category with Boating, Cycling, Fishing and
-- Archery. Prices start at 0 (the front desk types the price each time) and
-- can be set later in Settings → Charge catalog. Sold at checkout and at the
-- coffee-shop counter. Safe to re-run.
-- ─────────────────────────────────────────────────────────────────────────────
INSERT INTO charge_categories (slug, display_name, display_order, is_active)
VALUES ('activity', 'Activities', 25, true)
ON CONFLICT (slug) DO UPDATE SET is_active = true;

INSERT INTO charge_items (category_id, name, default_price, description, is_active, display_order, is_available_in_coffee_shop, is_available_as_room_extra)
SELECT c.id, v.name, 0, v.descr, true, v.ord, true, true
FROM charge_categories c
CROSS JOIN (VALUES
  ('Boating',  'Boat ride',             10),
  ('Cycling',  'Cycle hire',            20),
  ('Fishing',  'Fishing (rod / ticket)', 30),
  ('Archery',  'Archery',               40)
) AS v(name, descr, ord)
WHERE c.slug = 'activity'
  AND NOT EXISTS (SELECT 1 FROM charge_items i WHERE i.category_id = c.id AND lower(i.name) = lower(v.name));
