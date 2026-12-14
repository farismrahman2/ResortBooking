-- Landscaping · 007 — "Furniture" work category (applied 2026-12-14).
-- Sits after "Fencing & nets" (90) and before "Tools & equipment" (100).
-- More categories can now be added from any work-category dropdown
-- ("+ Add a new category…") or in Landscaping → Team & lists.
insert into ls_work_categories (name, sort_order, is_active)
select 'Furniture', 95, true
where not exists (select 1 from ls_work_categories where lower(name) = 'furniture');
