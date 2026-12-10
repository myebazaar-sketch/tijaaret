-- ===========================================================================
--  SUPERSEDED — do not run this file.
--  Use `supabase/simple-delivery.sql` instead: it adds the single
--  `products.delivery_charge` column that replaced both old charges.
-- ===========================================================================
--
-- ===========================================================================
--  Tijaaret — Per-product shipping charge
-- ===========================================================================
--  HOW TO RUN
--    Supabase Dashboard -> SQL Editor -> New query -> paste -> Run.
--    Safe to re-run (IF NOT EXISTS / DROP … IF EXISTS guards).
--
--  WHAT IT DOES
--    Removes the old platform-wide rule (flat ₹49, free above ₹999) from the
--    pricing code and replaces it with a charge the SELLER sets per listing:
--
--      products.shipping_charge = 0   -> free shipping for that product
--      products.shipping_charge = 60  -> the buyer pays ₹60 to ship it
--
--    A store's standard delivery total is the sum of the shipping charges of
--    the products in that store's part of the cart (charged once per product,
--    not per unit). Local pickup stays ₹0 and seller local delivery keeps using
--    products.local_delivery_charge (see local-delivery.sql).
--
--  PRIVACY: `shipping_charge` is buyer-facing, so the anon role may read it.
--           local_address / local_phone remain out of the anon grant.
-- ===========================================================================

begin;

alter table public.products
  add column if not exists shipping_charge numeric(10,2) not null default 0;

do $$
begin
  alter table public.products
    add constraint products_shipping_charge_check
    check (shipping_charge >= 0);
exception when duplicate_object then null;
end $$;

-- The cart and checkout price standard delivery on the client as well.
grant select (shipping_charge) on table public.products to anon;

-- New listings start with free shipping unless the seller says otherwise.
update public.products set shipping_charge = 0 where shipping_charge is null;

commit;

-- ---------------------------------------------------------------------------
-- Verify (optional, run after the commit)
-- ---------------------------------------------------------------------------
-- select has_column_privilege('anon', 'public.products', 'shipping_charge', 'select');
--   -> should be true
-- select has_column_privilege('anon', 'public.products', 'local_address', 'select');
--   -> should still be false
--
-- select name, shipping_charge, local_delivery_charge
--   from public.products
--  order by updated_at desc
--  limit 10;
