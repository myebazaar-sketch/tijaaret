-- ===========================================================================
--  Tijaaret — Simplify delivery: one charge, two selling modes
-- ===========================================================================
--  HOW TO RUN
--    Supabase Dashboard -> SQL Editor -> New query -> paste -> Run.
--    Safe to re-run (IF NOT EXISTS / DROP … IF EXISTS guards).
--
--  WHY
--    Sellers were confused by two prices per listing (a local delivery charge
--    AND a shipping charge) and by three selling modes ("All India", "Local
--    Only", "Both"). This migration collapses both to the simplest version:
--
--      1. ONE charge per product  -> products.delivery_charge
--           Global listing -> what the buyer pays to ship it
--           Local listing  -> what the buyer pays for seller delivery
--                             (pickup from the shop is always ₹0)
--
--      2. TWO selling modes       -> 'all_india' (Global) | 'local_only' (Local)
--           'both' no longer exists; existing "Both" listings become Global so
--           no buyer loses the ability to order them.
--
--  NOTE
--    products.local_delivery_charge and products.shipping_charge are kept but
--    no longer read by the app. Their values are copied into delivery_charge
--    below, so no seller has to re-enter a price.
-- ===========================================================================

begin;

-- ---------------------------------------------------------------------------
-- 1. One delivery charge
-- ---------------------------------------------------------------------------
alter table public.products
  add column if not exists delivery_charge numeric(10,2) not null default 0;

do $$
begin
  alter table public.products
    add constraint products_delivery_charge_check
    check (delivery_charge >= 0);
exception when duplicate_object then null;
end $$;

-- Copy whichever old price the seller had entered (highest wins, so a charge
-- is never silently dropped).
do $$
declare
  has_local boolean;
  has_shipping boolean;
begin
  select exists (
    select 1 from information_schema.columns
     where table_schema = 'public' and table_name = 'products'
       and column_name = 'local_delivery_charge'
  ) into has_local;

  select exists (
    select 1 from information_schema.columns
     where table_schema = 'public' and table_name = 'products'
       and column_name = 'shipping_charge'
  ) into has_shipping;

  if has_local and has_shipping then
    execute 'update public.products
                set delivery_charge = greatest(coalesce(local_delivery_charge, 0),
                                               coalesce(shipping_charge, 0))
              where delivery_charge = 0';
  elsif has_local then
    execute 'update public.products
                set delivery_charge = coalesce(local_delivery_charge, 0)
              where delivery_charge = 0';
  elsif has_shipping then
    execute 'update public.products
                set delivery_charge = coalesce(shipping_charge, 0)
              where delivery_charge = 0';
  end if;
end $$;

-- Buyer-facing: cart and checkout price themselves from this column.
grant select (delivery_charge) on table public.products to anon;

-- ---------------------------------------------------------------------------
-- 2. Two selling modes: Global (all_india) and Local (local_only)
-- ---------------------------------------------------------------------------
update public.products set selling_type = 'all_india' where selling_type = 'both';

alter table public.products drop constraint if exists products_selling_type_check;
alter table public.products
  add constraint products_selling_type_check
  check (selling_type in ('all_india', 'local_only'));

-- Store-level default for new listings.
update public.sellers set default_selling_type = 'all_india' where default_selling_type = 'both';

alter table public.sellers drop constraint if exists sellers_default_selling_type_check;
alter table public.sellers
  add constraint sellers_default_selling_type_check
  check (default_selling_type in ('all_india', 'local_only'));

-- ---------------------------------------------------------------------------
-- 3. Local catalogue index (rebuild: "both" no longer exists)
-- ---------------------------------------------------------------------------
drop index if exists products_local_listing_idx;

create index if not exists products_local_listing_idx
  on public.products (local_city, created_at desc)
  where is_approved and is_active and selling_type = 'local_only';

commit;

-- ---------------------------------------------------------------------------
-- Verify (optional, run after the commit)
-- ---------------------------------------------------------------------------
-- select selling_type, count(*) from public.products group by selling_type;
--   -> only all_india / local_only, never both
--
-- select name, delivery_charge from public.products order by updated_at desc limit 10;
--
-- select has_column_privilege('anon', 'public.products', 'delivery_charge', 'select');
--   -> should be true
-- select has_column_privilege('anon', 'public.products', 'local_address', 'select');
--   -> should still be false
