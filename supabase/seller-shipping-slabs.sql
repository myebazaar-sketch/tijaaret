-- ===========================================================================
--  Tijaaret — Seller cart-value shipping slabs
-- ===========================================================================
--  HOW TO RUN
--    Supabase Dashboard -> SQL Editor -> New query -> paste -> Run.
--    Safe to re-run (IF NOT EXISTS / DROP … IF EXISTS guards).
--
--  WHAT IT DOES
--    Standard (courier) shipping is now set by each SELLER from their store
--    settings, based on the goods value of that seller's items in the buyer's
--    cart — not per product. Four slabs:
--
--      shipping_rate_under_100  -> cart goods value < ₹100
--      shipping_rate_100_499    -> ₹100 – ₹499
--      shipping_rate_500_999    -> ₹500 – ₹999
--      shipping_rate_1000_plus  -> ₹1,000 and above
--
--    Set any slab to 0 for free shipping. Local delivery / pickup continue to
--    use products.delivery_charge (local charge) as before.
--
--  PRIVACY
--    Shipping rates are buyer-facing prices, so the anon role gets a column
--    grant for these four columns (in addition to the existing sellers grant).
-- ===========================================================================

begin;

alter table public.sellers
  add column if not exists shipping_rate_under_100 numeric(10,2) not null default 0,
  add column if not exists shipping_rate_100_499   numeric(10,2) not null default 0,
  add column if not exists shipping_rate_500_999   numeric(10,2) not null default 0,
  add column if not exists shipping_rate_1000_plus numeric(10,2) not null default 0;

do $$
begin
  alter table public.sellers
    add constraint sellers_shipping_rate_under_100_check check (shipping_rate_under_100 >= 0);
exception when duplicate_object then null;
end $$;

do $$
begin
  alter table public.sellers
    add constraint sellers_shipping_rate_100_499_check check (shipping_rate_100_499 >= 0);
exception when duplicate_object then null;
end $$;

do $$
begin
  alter table public.sellers
    add constraint sellers_shipping_rate_500_999_check check (shipping_rate_500_999 >= 0);
exception when duplicate_object then null;
end $$;

do $$
begin
  alter table public.sellers
    add constraint sellers_shipping_rate_1000_plus_check check (shipping_rate_1000_plus >= 0);
exception when duplicate_object then null;
end $$;

grant select (
  shipping_rate_under_100,
  shipping_rate_100_499,
  shipping_rate_500_999,
  shipping_rate_1000_plus
) on table public.sellers to anon;

commit;

-- Ask PostgREST to pick up the new columns immediately.
notify pgrst, 'reload schema';

-- ---------------------------------------------------------------------------
-- Verify (optional, run after the commit)
-- ---------------------------------------------------------------------------
-- select store_name,
--        shipping_rate_under_100, shipping_rate_100_499,
--        shipping_rate_500_999, shipping_rate_1000_plus
--   from public.sellers
--  limit 10;
