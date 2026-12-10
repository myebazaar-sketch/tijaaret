-- ===========================================================================
--  Tijaaret — Local Delivery Logic (cart + checkout)
-- ===========================================================================
--  HOW TO RUN
--    Supabase Dashboard -> SQL Editor -> New query -> paste -> Run.
--    Safe to re-run (IF NOT EXISTS / DROP … IF EXISTS guards).
--
--  WHAT IT DOES
--    1. Lets the seller price their own local delivery
--         local_delivery_charge = 0  -> FREE for the buyer
--         local_delivery_charge = 30 -> buyer pays ₹30 for seller delivery
--    2. Records how each order will actually reach the buyer:
--         delivery_method  -> pickup | local_delivery | standard
--         delivery_charge  -> what the buyer paid for delivery
--         pickup_address   -> a copy of the listing's pickup point (pickup only)
--         pickup_phone     -> a copy of the seller's coordination number
--       Both pickup_* values are SNAPSHOTS: editing the listing later must not
--       rewrite an order the buyer already placed.
--    3. Keeps the privacy model intact — `local_delivery_charge` is public, the
--       pickup address and phone still are not.
-- ===========================================================================

begin;

-- ---------------------------------------------------------------------------
-- 1. Products: the seller's local delivery charge
-- ---------------------------------------------------------------------------
alter table public.products
  add column if not exists local_delivery_charge numeric(10,2) not null default 0;

do $$
begin
  alter table public.products
    add constraint products_local_delivery_charge_check
    check (local_delivery_charge >= 0);
exception when duplicate_object then null;
end $$;

-- The charge is buyer-facing (cart + checkout), so the anon role may read it.
-- local_address / local_phone stay out of the anon grant (see local-selling.sql).
grant select (local_delivery_charge) on table public.products to anon;

-- ---------------------------------------------------------------------------
-- 2. Orders: how was this parcel delivered?
-- ---------------------------------------------------------------------------
alter table public.orders
  add column if not exists delivery_method text,
  add column if not exists delivery_charge numeric(10,2) not null default 0,
  add column if not exists pickup_address   text,
  add column if not exists pickup_phone     text;

do $$
begin
  alter table public.orders
    add constraint orders_delivery_method_check
    check (delivery_method is null
           or delivery_method in ('pickup', 'local_delivery', 'standard'));
exception when duplicate_object then null;
end $$;

do $$
begin
  alter table public.orders
    add constraint orders_delivery_charge_check
    check (delivery_charge >= 0);
exception when duplicate_object then null;
end $$;

-- Orders placed before this migration were courier shipments.
update public.orders set delivery_method = 'standard' where delivery_method is null;

commit;

-- ---------------------------------------------------------------------------
-- 3. Verify (optional, run after the commit)
-- ---------------------------------------------------------------------------
-- select delivery_method, count(*)
--   from public.orders
--  group by delivery_method;
--
-- select has_column_privilege('anon', 'public.products', 'local_delivery_charge', 'select');
--   -> should be true
-- select has_column_privilege('anon', 'public.products', 'local_address', 'select');
--   -> should still be false
