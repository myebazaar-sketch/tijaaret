-- ===========================================================================
--  Tijaaret — Local Selling Control (migration)
-- ===========================================================================
--  HOW TO RUN
--    Supabase Dashboard -> SQL Editor -> New query -> paste -> Run.
--    Safe to re-run (IF NOT EXISTS / DROP … IF EXISTS guards).
--
--  WHAT IT DOES
--    1. Lets a seller decide *where* each product can be bought:
--         all_india  -> ship anywhere in India (default, current behaviour)
--         local_only -> only buyers in the seller's city
--         both       -> All India shipping + local pickup / local delivery
--    2. Stores the pickup point, the contact number and the local rules.
--    3. Adds store-level defaults so a new listing is pre-filled.
--    4. PRIVACY: logged-out visitors lose SELECT on `local_address` and
--       `local_phone` at the *database* level, so the exact pickup point can
--       never leak through the REST API, a page source, or a crawler.
--       Signed-in buyers read it through a Server Action instead.
-- ===========================================================================

begin;

-- ---------------------------------------------------------------------------
-- 1. Products: where can this listing be bought?
-- ---------------------------------------------------------------------------
alter table public.products
  add column if not exists selling_type          text not null default 'all_india',
  add column if not exists local_city            text,
  add column if not exists local_address         text,
  add column if not exists local_phone           text,
  add column if not exists local_delivery_type   text,
  add column if not exists local_radius          text,
  add column if not exists show_address_publicly boolean not null default false;

-- Constraints are added separately because ADD CONSTRAINT IF NOT EXISTS does
-- not exist in Postgres.
do $$
begin
  alter table public.products
    add constraint products_selling_type_check
    check (selling_type in ('all_india', 'local_only', 'both'));
exception when duplicate_object then null;
end $$;

do $$
begin
  alter table public.products
    add constraint products_local_delivery_type_check
    check (local_delivery_type is null
           or local_delivery_type in ('pickup_only', 'seller_delivery', 'both'));
exception when duplicate_object then null;
end $$;

do $$
begin
  alter table public.products
    add constraint products_local_radius_check
    check (local_radius is null
           or local_radius in ('5km', '10km', '25km', 'city_only'));
exception when duplicate_object then null;
end $$;

-- Rows created before this migration keep the shipping-only behaviour.
update public.products set selling_type = 'all_india' where selling_type is null;

-- ---------------------------------------------------------------------------
-- 2. Sellers: defaults applied to every new listing
-- ---------------------------------------------------------------------------
alter table public.sellers
  add column if not exists default_selling_type text not null default 'all_india',
  add column if not exists default_city         text,
  add column if not exists default_local_address text;

do $$
begin
  alter table public.sellers
    add constraint sellers_default_selling_type_check
    check (default_selling_type in ('all_india', 'local_only', 'both'));
exception when duplicate_object then null;
end $$;

-- Stores that already exist sell across India today.
update public.sellers set default_selling_type = 'all_india' where default_selling_type is null;

-- A store's registered city is the natural default for local selling.
update public.sellers
   set default_city = city
 where default_city is null
   and city is not null;

-- ---------------------------------------------------------------------------
-- 3. Indexes for the local catalogue (/city/[city] + category/search filter)
-- ---------------------------------------------------------------------------
-- ILIKE (case-insensitive city match) is index-backed by pg_trgm.
create index if not exists products_local_city_trgm_idx
  on public.products using gin (local_city gin_trgm_ops);

-- Partial index: the exact shape of the public "local only" catalogue query.
create index if not exists products_local_listing_idx
  on public.products (local_city, created_at desc)
  where is_approved and is_active and selling_type in ('local_only', 'both');

create index if not exists sellers_default_city_trgm_idx
  on public.sellers using gin (default_city gin_trgm_ops);

-- ---------------------------------------------------------------------------
-- 4. PRIVACY: column-level privileges on public.products
-- ---------------------------------------------------------------------------
-- Supabase grants table-wide SELECT on public tables to `anon`. A table-wide
-- grant covers every column and cannot be narrowed, so we replace it with an
-- explicit column grant that omits local_address / local_phone.
--
-- Authenticated users keep the table-wide grant (a signed-in buyer may see the
-- pickup point; that is the product promise). The app never selects these two
-- columns into public HTML — they travel through a Server Action only.
--
-- IMPORTANT: if you add a new *public* column to `products`, add it to the
-- grant list below, otherwise anonymous pages will error on that column.

revoke select on table public.products from anon;

grant select (
  id, seller_id, category_id, name, slug,
  short_description, description,
  price, mrp, stock, images, attributes,
  is_halal, is_veg, is_alcohol_free, certification_note,
  approval_status, rejection_note, is_approved, is_active,
  created_at, updated_at,
  selling_type, local_city, local_delivery_type, local_radius, show_address_publicly,
  delivery_charge,
  focus_keyword, seo_title, seo_description, tags, video_url
) on table public.products to anon;

-- Same treatment for the store's default pickup address.
revoke select on table public.sellers from anon;

grant select (
  id, user_id, store_name, store_slug, owner_name, description,
  logo, banner, city, state, gst, fssai,
  commission_rate, rejection_note, is_approved, rating,
  default_selling_type, default_city,
  created_at, updated_at
) on table public.sellers to anon;

commit;

-- ---------------------------------------------------------------------------
-- 5. Verify (optional, run after the commit)
-- ---------------------------------------------------------------------------
-- select selling_type, count(*)
--   from public.products
--  group by selling_type;
--
-- select has_column_privilege('anon', 'public.products', 'local_address', 'select');
--   -> should be false
-- select has_column_privilege('anon', 'public.products', 'local_city', 'select');
--   -> should be true
