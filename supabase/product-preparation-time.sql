-- ===========================================================================
--  Tijaaret — Optional preparation / dispatch time per listing
-- ===========================================================================
--  HOW TO RUN
--    Supabase Dashboard -> SQL Editor -> New query -> paste -> Run.
--    Safe to re-run (IF NOT EXISTS / DROP … IF EXISTS guards).
--
--  WHAT IT DOES
--    Adds products.preparation_days: how many days the seller needs to pack the
--    parcel and hand it to the courier, counted from the paid order.
--
--      null -> seller has not declared one (nothing extra is shown)
--      0    -> same-day dispatch
--      3    -> "Ready in 3 days", shown next to the price
--
--    Optional by design: it never blocks publishing a listing and it is not
--    used in any pricing calculation — it only sets the buyer's expectation.
--
--  PRIVACY
--    Buyer-facing, so the anon role may read it (it is part of the explicit
--    column grant in schema.sql). It is safe to expose: it is the same
--    information a seller would otherwise write in the description.
-- ===========================================================================

begin;

alter table public.products
  add column if not exists preparation_days integer;

do $$
begin
  alter table public.products
    add constraint products_preparation_days_check
    check (preparation_days is null
           or (preparation_days >= 0 and preparation_days <= 60));
exception when duplicate_object then null;
end $$;

-- Buyer-facing: rendered next to the price on the product page and the cards.
grant select (preparation_days) on table public.products to anon;

comment on column public.products.preparation_days is
  'Optional seller dispatch time in days (0 = same day). null = not declared.';

commit;

-- ---------------------------------------------------------------------------
-- Verify (optional, run after the commit)
-- ---------------------------------------------------------------------------
-- select has_column_privilege('anon', 'public.products', 'preparation_days', 'select');
--   -> should be true
-- select name, preparation_days from public.products order by updated_at desc limit 10;
