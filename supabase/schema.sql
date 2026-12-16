-- ===========================================================================
--  Tijaaret — Multi-seller marketplace database schema (Supabase / Postgres)
-- ===========================================================================
--  HOW TO RUN
--    Supabase Dashboard -> SQL Editor -> New query -> paste this whole file -> Run.
--    The script is safe to re-run (idempotent guards via IF NOT EXISTS / DROP POLICY).
--
--  ROLES
--    admin   -> full access (approves sellers + products, sees everything)
--    seller  -> owns one store; can CRUD only its own products; sees its own orders
--    buyer   -> sees approved products; sees only its own orders/reviews
--    anon    -> sees approved sellers, categories, approved+active products
--               (but never a product's local_address / local_phone)
--
--  LOCAL SELLING
--    products.selling_type: all_india | local_only
--    sellers.default_selling_type pre-fills the seller's new listings.
-- ===========================================================================

begin;

-- Needed for gen_random_uuid()
create extension if not exists pgcrypto;
-- Trigram index gives us fast ILIKE '%term%' product search.
create extension if not exists pg_trgm;

-- ---------------------------------------------------------------------------
-- 0. Shared helpers
-- ---------------------------------------------------------------------------

-- Keeps updated_at columns accurate.
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

-- True when the request carries the service_role key, or when running from
-- the SQL editor / migrations. Used to let trusted server code bypass guards.
create or replace function public.is_service_request()
returns boolean
language sql
stable
as $$
  select coalesce(auth.role(), '') = 'service_role'
      or session_user in ('postgres', 'supabase_admin', 'supabase_read_only_user');
$$;

-- ---------------------------------------------------------------------------
-- 1. Tables
-- ---------------------------------------------------------------------------

-- One row per auth user. Created automatically by trigger on auth.users.
create table if not exists public.profiles (
  id          uuid primary key references auth.users (id) on delete cascade,
  role        text not null default 'buyer'
              constraint profiles_role_check check (role in ('admin', 'seller', 'buyer')),
  email       text,
  name        text,
  phone       text,
  avatar      text,                 -- public URL in the `avatars` storage bucket
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

-- A store. A user becomes a seller by creating this row; an admin approves it.
create table if not exists public.sellers (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null unique references public.profiles (id) on delete cascade,
  store_name  text not null,
  store_slug  text not null unique,
  owner_name  text,
  description text,
  logo        text,                 -- public URL in `seller-logos`
  banner      text,                 -- public URL in `seller-banners`
  city        text,
  state       text,
  gst         text,                 -- optional business identifier
  fssai       text,                 -- optional, food sellers only
  commission_rate numeric(5,2) not null default 8
              constraint sellers_commission_rate_check
              check (commission_rate >= 0 and commission_rate <= 100),
  rejection_note text,              -- set when an admin rejects the store
  is_approved boolean not null default false,
  rating      numeric(2,1) not null default 0
              constraint sellers_rating_check check (rating >= 0 and rating <= 5),
  -- Default "where do I sell?" applied to every new listing.
  default_selling_type  text not null default 'all_india'
              constraint sellers_default_selling_type_check
              check (default_selling_type in ('all_india', 'local_only')),
  default_city          text,
  default_local_address text,
  -- Direct UPI collection (supabase/seller-payments.sql). Never granted to anon.
  upi_id                text,
  accept_upi            boolean not null default false,
  -- Seller-level cart-value shipping slabs (supabase/seller-shipping-slabs.sql).
  shipping_rate_under_100 numeric(10,2) not null default 0
              constraint sellers_shipping_rate_under_100_check check (shipping_rate_under_100 >= 0),
  shipping_rate_100_499   numeric(10,2) not null default 0
              constraint sellers_shipping_rate_100_499_check check (shipping_rate_100_499 >= 0),
  shipping_rate_500_999   numeric(10,2) not null default 0
              constraint sellers_shipping_rate_500_999_check check (shipping_rate_500_999 >= 0),
  shipping_rate_1000_plus numeric(10,2) not null default 0
              constraint sellers_shipping_rate_1000_plus_check check (shipping_rate_1000_plus >= 0),
  -- Seller WhatsApp number for free click-to-chat order messages (private to anon).
  whatsapp_number text,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  constraint sellers_slug_format check (store_slug ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$'),
  -- These segments are used by the seller dashboard routes (/seller/dashboard,
  -- /seller/products, /seller/register, ...) so a store must never claim them.
  constraint sellers_slug_not_reserved check (
    store_slug not in ('dashboard', 'products', 'orders', 'settings', 'new',
                       'store', 'payouts', 'register')
  )
);

-- Flat category list (spices, dry fruits, pickles, teas, ...).
create table if not exists public.categories (
  id          uuid primary key default gen_random_uuid(),
  name        text not null,
  slug        text not null unique,
  description text,
  image       text,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  constraint categories_slug_format check (slug ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$')
);

-- Listings. Visible publicly only when approval_status = 'approved' AND is_active.
-- `is_approved` is derived from `approval_status` by a trigger so RLS stays simple.
create table if not exists public.products (
  id                  uuid primary key default gen_random_uuid(),
  seller_id           uuid not null references public.sellers (id) on delete cascade,
  category_id         uuid references public.categories (id) on delete set null,
  name                text not null,
  slug                text not null unique,
  short_description   text,
  description         text,
  price               numeric(10,2) not null
                      constraint products_price_check check (price >= 0),
  mrp                 numeric(10,2)
                      constraint products_mrp_check check (mrp is null or mrp >= 0),
  stock               integer not null default 0
                      constraint products_stock_check check (stock >= 0),
  images              text[] not null default '{}'::text[],
  -- Category-specific specs, e.g. {"net_weight": "500 g", "colour": "Ivory"}
  attributes          jsonb not null default '{}'::jsonb,
  -- Seller-declared trust markers. The platform never infers these.
  is_halal            boolean not null default false,
  is_veg              text not null default 'na'
                      constraint products_is_veg_check check (is_veg in ('veg', 'non_veg', 'na')),
  is_alcohol_free     boolean not null default false,
  certification_note  text,
  -- Seller-controlled keyword targeting (see supabase/product-seo.sql).
  focus_keyword       text,
  seo_title           text,
  seo_description     text,
  tags                text[],
  -- Optional YouTube video shown in the product gallery.
  video_url           text,
  -- Local selling control. local_address / local_phone are never granted to
  -- the anon role (see "Column-level privileges" at the end of this file).
  selling_type          text not null default 'all_india'
                        constraint products_selling_type_check
                        check (selling_type in ('all_india', 'local_only')),
  local_city            text,
  local_address         text,
  local_phone           text,
  local_delivery_type   text
                        constraint products_local_delivery_type_check
                        check (local_delivery_type is null
                               or local_delivery_type in ('pickup_only', 'seller_delivery', 'both')),
  local_radius          text
                        constraint products_local_radius_check
                        check (local_radius is null
                               or local_radius in ('5km', '10km', '25km', 'city_only')),
  -- The ONE delivery price for this listing. 0 = free.
  --   Global listing -> shipping charge (once per product in a store's cart)
  --   Local listing  -> seller delivery charge (pickup from the shop is ₹0)
  delivery_charge     numeric(10,2) not null default 0
                      constraint products_delivery_charge_check
                      check (delivery_charge >= 0),
  -- Optional dispatch time: days from the paid order to courier handover.
  --   null = seller did not declare one, 0 = same-day dispatch.
  --   Shown next to the price; never used in pricing.
  preparation_days    integer
                      constraint products_preparation_days_check
                      check (preparation_days is null
                             or (preparation_days >= 0 and preparation_days <= 60)),
  -- Second-hand marketplace (supabase/used-items.sql).
  --   'new'  = a regular product (default)
  --   'used' = a pre-owned item: local pickup only, comments instead of cart
  item_condition      text not null default 'new'
                      constraint products_item_condition_check
                      check (item_condition in ('new', 'used')),
  condition_note      text,
  show_address_publicly boolean not null default false,
  approval_status     text not null default 'pending'
                      constraint products_approval_status_check
                      check (approval_status in ('pending', 'approved', 'rejected')),
  rejection_note      text,
  -- Private note from an admin reviewer to the seller (never granted to anon).
  admin_note          text,
  is_approved         boolean not null default false,
  is_active           boolean not null default true,
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now(),
  constraint products_slug_format check (slug ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$'),
  constraint products_seo_title_length
    check (seo_title is null or char_length(seo_title) <= 60),
  constraint products_seo_description_length
    check (seo_description is null or char_length(seo_description) <= 160),
  constraint products_tags_count
    check (tags is null or array_length(tags, 1) is null or array_length(tags, 1) <= 5),
  constraint products_video_url_length
    check (video_url is null or char_length(video_url) <= 300),
  constraint products_condition_note_length
    check (condition_note is null or char_length(condition_note) <= 500)
);

-- Buyer questions on a used listing (the "comment section" on /product/[slug]).
create table if not exists public.product_comments (
  id          uuid primary key default gen_random_uuid(),
  product_id  uuid not null references public.products (id) on delete cascade,
  user_id     uuid not null references public.profiles (id) on delete cascade,
  -- Snapshot of the author's display name so the thread stays readable.
  author_name text not null,
  body        text not null,
  created_at  timestamptz not null default now(),
  constraint product_comments_body_length
    check (char_length(btrim(body)) between 1 and 1000)
);

-- Orders are per-seller (a multi-seller cart becomes several order rows).
create table if not exists public.orders (
  id             uuid primary key default gen_random_uuid(),
  buyer_id       uuid not null references public.profiles (id) on delete restrict,
  seller_id      uuid not null references public.sellers (id) on delete restrict,
  total          numeric(10,2) not null default 0
                 constraint orders_total_check check (total >= 0),
  status         text not null default 'pending'
                 constraint orders_status_check check (
                   status in ('pending', 'confirmed', 'packed', 'shipped',
                              'delivered', 'cancelled', 'refunded')
                 ),
  payment_method text not null default 'cod'
                 constraint orders_payment_method_check check (
                   payment_method in ('cod', 'upi', 'card', 'netbanking')
                 ),
  -- Direct UPI to the seller (one payment per seller order).
  payment_status       text not null default 'unpaid'
                       constraint orders_payment_status_check
                       check (payment_status in ('unpaid', 'submitted', 'paid', 'rejected')),
  seller_upi_id        text,
  seller_upi_name      text,
  payment_utr          text,
  payment_submitted_at timestamptz,
  payment_verified_at  timestamptz,
  payment_note         text,
  -- How this store's parcel reaches the buyer. Snapshotted at checkout.
  delivery_method text
                 constraint orders_delivery_method_check check (
                   delivery_method is null
                   or delivery_method in ('pickup', 'local_delivery', 'standard')
                 ),
  delivery_charge numeric(10,2) not null default 0
                 constraint orders_delivery_charge_check check (delivery_charge >= 0),
  pickup_address text,
  pickup_phone   text,
  address        jsonb not null default '{}'::jsonb,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);

create table if not exists public.order_items (
  id         uuid primary key default gen_random_uuid(),
  order_id   uuid not null references public.orders (id) on delete cascade,
  product_id uuid not null references public.products (id) on delete restrict,
  qty        integer not null
             constraint order_items_qty_check check (qty > 0),
  price      numeric(10,2) not null          -- price captured at purchase time
             constraint order_items_price_check check (price >= 0),
  constraint order_items_unique_product_per_order unique (order_id, product_id)
);

-- UPI checkouts waiting for payment. The real orders row is created only after
-- the buyer submits the payment reference (see supabase/seller-payments.sql).
create table if not exists public.payment_drafts (
  id                   uuid primary key default gen_random_uuid(),
  buyer_id             uuid not null references public.profiles (id) on delete cascade,
  seller_id            uuid not null references public.sellers (id) on delete restrict,
  store_name           text not null,
  upi_id               text not null,
  upi_name             text not null,
  amount               numeric(10,2) not null
                       constraint payment_drafts_amount_check check (amount >= 0),
  payload              jsonb not null default '{}'::jsonb,
  status               text not null default 'pending'
                       constraint payment_drafts_status_check
                       check (status in ('pending', 'submitted')),
  payment_utr          text,
  payment_submitted_at timestamptz,
  order_id             uuid references public.orders (id) on delete set null,
  created_at           timestamptz not null default now(),
  updated_at           timestamptz not null default now(),
  constraint payment_drafts_utr_length
    check (payment_utr is null or char_length(payment_utr) between 6 and 64)
);

create index if not exists payment_drafts_buyer_idx
  on public.payment_drafts (buyer_id, created_at desc);

drop trigger if exists payment_drafts_set_updated_at on public.payment_drafts;
create trigger payment_drafts_set_updated_at before update on public.payment_drafts
  for each row execute function public.set_updated_at();

-- Buyer address book. Orders keep their own JSON snapshot, so editing an
-- address never rewrites an order that has already been placed.
create table if not exists public.addresses (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references public.profiles (id) on delete cascade,
  label      text,                 -- e.g. Home / Work / Other
  full_name  text not null,
  phone      text not null,
  line1      text not null,
  line2      text,
  city       text not null,
  state      text not null,
  pincode    text not null,
  country    text not null default 'India',
  is_default boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- At most ONE default address per buyer.
create unique index if not exists addresses_one_default_per_user
  on public.addresses (user_id)
  where is_default;

drop trigger if exists addresses_set_updated_at on public.addresses;
create trigger addresses_set_updated_at before update on public.addresses
  for each row execute function public.set_updated_at();

-- Choosing a new default clears the previous one in the same statement.
create or replace function public.addresses_enforce_single_default()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if new.is_default then
    update public.addresses
       set is_default = false
     where user_id = new.user_id
       and id <> new.id
       and is_default = true;
  end if;
  return new;
end;
$$;

drop trigger if exists addresses_single_default on public.addresses;
create trigger addresses_single_default
  before insert or update of is_default on public.addresses
  for each row when (new.is_default)
  execute function public.addresses_enforce_single_default();

create table if not exists public.reviews (
  id         uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products (id) on delete cascade,
  buyer_id   uuid not null references public.profiles (id) on delete cascade,
  -- First name of the reviewer, copied from the profile by trigger so product
  -- pages can show it without exposing the (private) profiles table.
  buyer_name text,
  rating     smallint not null
             constraint reviews_rating_check check (rating between 1 and 5),
  comment    text,
  -- Verified only when a Delivered order exists for this product.
  is_verified boolean not null default false,
  -- New buyer reviews wait for admin approval before showing publicly.
  is_approved boolean not null default false,
  -- 'tijaaret' = buyer review; 'imported' = seller's other store.
  source     text not null default 'tijaaret'
             constraint reviews_source_check check (source in ('tijaaret', 'imported')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint reviews_one_per_buyer_per_product unique (product_id, buyer_id)
);

-- Money owed to a seller and its settlement state.
create table if not exists public.payouts (
  id         uuid primary key default gen_random_uuid(),
  seller_id  uuid not null references public.sellers (id) on delete cascade,
  amount     numeric(10,2) not null
             constraint payouts_amount_check check (amount >= 0),
  status     text not null default 'pending'
             constraint payouts_status_check check (status in ('pending', 'paid')),
  note       text,
  created_at timestamptz not null default now(),
  paid_at    timestamptz
);

-- Homepage hero banners, managed from /admin/banners.
create table if not exists public.banners (
  id          uuid primary key default gen_random_uuid(),
  title       text not null,
  subtitle    text,
  button_text text,
  link        text,
  image       text,                 -- public URL in the `banners` bucket
  sort_order  integer not null default 0,
  is_active   boolean not null default true,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

-- Community blog. Every signed-in user may submit; admins approve.
create table if not exists public.blog_posts (
  id              uuid primary key default gen_random_uuid(),
  author_id       uuid not null references public.profiles (id) on delete cascade,
  author_name     text not null,
  title           text not null,
  slug            text not null unique,
  excerpt         text,
  content         text not null,
  cover_image     text,
  video_url       text,
  focus_keyword   text,
  seo_title       text,
  seo_description text,
  tags            text[],
  status          text not null default 'pending'
                  constraint blog_posts_status_check
                  check (status in ('pending', 'approved', 'rejected')),
  rejection_note  text,
  published_at    timestamptz,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  constraint blog_posts_slug_format
    check (slug ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$'),
  constraint blog_posts_seo_title_length
    check (seo_title is null or char_length(seo_title) <= 60),
  constraint blog_posts_seo_description_length
    check (seo_description is null or char_length(seo_description) <= 160),
  constraint blog_posts_tags_count
    check (tags is null or array_length(tags, 1) is null or array_length(tags, 1) <= 5)
);

-- ---------------------------------------------------------------------------
-- 1b. Upgrade path (safe to run on a database created by an earlier version)
-- ---------------------------------------------------------------------------
-- `create table if not exists` above will not touch an existing table, so the
-- columns added in later releases are applied here explicitly.

alter table public.sellers
  add column if not exists owner_name text,
  add column if not exists gst        text,
  add column if not exists fssai      text,
  add column if not exists commission_rate numeric(5,2) not null default 8,
  add column if not exists rejection_note text;

alter table public.profiles
  add column if not exists email text;

-- Direct seller UPI payments (supabase/seller-payments.sql).
alter table public.sellers
  add column if not exists upi_id     text,
  add column if not exists accept_upi boolean not null default false;

alter table public.sellers
  add column if not exists shipping_rate_under_100 numeric(10,2) not null default 0,
  add column if not exists shipping_rate_100_499   numeric(10,2) not null default 0,
  add column if not exists shipping_rate_500_999   numeric(10,2) not null default 0,
  add column if not exists shipping_rate_1000_plus numeric(10,2) not null default 0,
  add column if not exists whatsapp_number          text;

do $$
begin
  alter table public.sellers
    add constraint sellers_whatsapp_number_length
    check (whatsapp_number is null or char_length(whatsapp_number) between 10 and 20);
exception when duplicate_object then null;
end $$;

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

alter table public.orders
  add column if not exists payment_status       text not null default 'unpaid',
  add column if not exists seller_upi_id        text,
  add column if not exists seller_upi_name      text,
  add column if not exists payment_utr          text,
  add column if not exists payment_submitted_at timestamptz,
  add column if not exists payment_verified_at  timestamptz,
  add column if not exists payment_note         text;

do $$
begin
  alter table public.orders
    add constraint orders_payment_status_check
    check (payment_status in ('unpaid', 'submitted', 'paid', 'rejected'));
exception when duplicate_object then null;
end $$;

do $$
begin
  alter table public.sellers
    add constraint sellers_upi_id_length
    check (upi_id is null or char_length(upi_id) between 3 and 100);
exception when duplicate_object then null;
end $$;

do $$
begin
  alter table public.orders
    add constraint orders_payment_utr_length
    check (payment_utr is null or char_length(payment_utr) between 6 and 64);
exception when duplicate_object then null;
end $$;

alter table public.products
  add column if not exists short_description  text,  add column if not exists attributes         jsonb not null default '{}'::jsonb,
  add column if not exists is_halal           boolean not null default false,
  add column if not exists is_veg             text not null default 'na',
  add column if not exists is_alcohol_free    boolean not null default false,
  add column if not exists certification_note text,
  add column if not exists approval_status    text not null default 'pending',
  add column if not exists rejection_note     text,
  add column if not exists focus_keyword      text,
  add column if not exists seo_title          text,
  add column if not exists seo_description    text,
  add column if not exists tags               text[],
  add column if not exists video_url          text,
  add column if not exists item_condition     text not null default 'new',
  add column if not exists condition_note     text;

do $$
begin
  alter table public.products
    add constraint products_item_condition_check
    check (item_condition in ('new', 'used'));
exception when duplicate_object then null;
end $$;

do $$
begin
  alter table public.products
    add constraint products_condition_note_length
    check (condition_note is null or char_length(condition_note) <= 500);
exception when duplicate_object then null;
end $$;

do $$
begin
  alter table public.products
    add constraint products_video_url_length
    check (video_url is null or char_length(video_url) <= 300);
exception when duplicate_object then null;
end $$;

-- Local selling control (see supabase/local-selling.sql for the full migration).
alter table public.products
  add column if not exists selling_type          text not null default 'all_india',
  add column if not exists local_city            text,
  add column if not exists local_address         text,
  add column if not exists local_phone           text,
  add column if not exists local_delivery_type   text,
  add column if not exists local_radius          text,
  add column if not exists show_address_publicly boolean not null default false;

alter table public.sellers
  add column if not exists default_selling_type  text not null default 'all_india',
  add column if not exists default_city          text,
  add column if not exists default_local_address text;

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

do $$
begin
  alter table public.sellers
    add constraint sellers_default_selling_type_check
    check (default_selling_type in ('all_india', 'local_only', 'both'));
exception when duplicate_object then null;
end $$;

update public.sellers
   set default_city = city
 where default_city is null
   and city is not null;

-- Constraints are added separately because `ADD CONSTRAINT IF NOT EXISTS`
-- does not exist in Postgres.
do $$
begin
  alter table public.products
    add constraint products_is_veg_check check (is_veg in ('veg', 'non_veg', 'na'));
exception when duplicate_object then null;
end $$;

do $$
begin
  alter table public.products
    add constraint products_approval_status_check
    check (approval_status in ('pending', 'approved', 'rejected'));
exception when duplicate_object then null;
end $$;

-- Keep the two approval columns in sync for rows created before approval_status
-- existed.
update public.products
   set approval_status = 'approved'
 where is_approved
   and approval_status = 'pending';

-- Reviewer display name (added later than the reviews table itself).
alter table public.reviews
  add column if not exists buyer_name text,
  add column if not exists is_verified boolean not null default false,
  add column if not exists is_approved boolean not null default false,
  add column if not exists source text not null default 'tijaaret';

do $$
begin
  alter table public.reviews
    add constraint reviews_source_check
    check (source in ('tijaaret', 'imported'));
exception when duplicate_object then null;
end $$;

create or replace function public.set_review_buyer_name()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  new.buyer_name := coalesce(
    (select split_part(p.name, ' ', 1)
       from public.profiles p
      where p.id = new.buyer_id),      'Verified buyer');
  return new;
end;
$$;

drop trigger if exists reviews_set_buyer_name on public.reviews;
create trigger reviews_set_buyer_name before insert or update on public.reviews
  for each row execute function public.set_review_buyer_name();

-- Verified-purchase + moderation rules (also in supabase/reviews-verified.sql).
create or replace function public.prepare_review()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if new.source = 'imported' then
    new.is_verified := false;
  else
    new.is_verified := exists (
      select 1
        from public.order_items oi
        join public.orders o on o.id = oi.order_id
       where oi.product_id = new.product_id
         and o.buyer_id = new.buyer_id
         and o.status = 'delivered'
    );
  end if;

  if tg_op = 'INSERT' and not public.is_privileged() then
    new.source := 'tijaaret';
    new.is_approved := false;
  end if;

  return new;
end;
$$;

drop trigger if exists reviews_prepare on public.reviews;
create trigger reviews_prepare
  before insert or update on public.reviews
  for each row execute function public.prepare_review();
-- Refresh the reserved-slug list (new dashboard routes were added).
alter table public.sellers drop constraint if exists sellers_slug_not_reserved;
alter table public.sellers
  add constraint sellers_slug_not_reserved check (
    store_slug not in ('dashboard', 'products', 'orders', 'settings', 'new',
                       'store', 'payouts', 'register')
  );

-- ---------------------------------------------------------------------------
-- 2. Indexes
-- ---------------------------------------------------------------------------
-- UNIQUE constraints already create indexes on: sellers.store_slug,
-- sellers.user_id, categories.slug, products.slug.

create index if not exists products_seller_id_idx   on public.products (seller_id);
create index if not exists products_category_id_idx on public.products (category_id);
create index if not exists products_tags_idx        on public.products using gin (tags);
create index if not exists addresses_user_id_idx    on public.addresses (user_id);
-- Seller dashboard: "my products, grouped by status".
create index if not exists products_seller_status_idx
  on public.products (seller_id, approval_status);
-- Partial index: the exact shape of the public catalogue query.
create index if not exists products_public_listing_idx
  on public.products (created_at desc)
  where is_approved and is_active;
-- Fuzzy search on /search (name + description).
create index if not exists products_name_trgm_idx
  on public.products using gin (name gin_trgm_ops);
create index if not exists products_description_trgm_idx
  on public.products using gin (description gin_trgm_ops);

create index if not exists sellers_approved_idx on public.sellers (is_approved);

-- Local selling: case-insensitive city lookup (ILIKE) + the exact shape of the
-- public "local only" catalogue query used by /city/[city].
create index if not exists products_local_city_trgm_idx
  on public.products using gin (local_city gin_trgm_ops);
create index if not exists products_local_listing_idx
  on public.products (local_city, created_at desc)
  where is_approved and is_active and selling_type in ('local_only', 'both');
create index if not exists sellers_default_city_trgm_idx
  on public.sellers using gin (default_city gin_trgm_ops);

-- Used items: the /used hub (newest first, optional city filter).
create index if not exists products_used_listing_idx
  on public.products (created_at desc)
  where is_approved and is_active and item_condition = 'used';
create index if not exists products_used_city_idx
  on public.products (local_city, created_at desc)
  where is_approved and is_active and item_condition = 'used';
create index if not exists product_comments_product_idx
  on public.product_comments (product_id, created_at);

create index if not exists orders_buyer_id_idx  on public.orders (buyer_id);
create index if not exists orders_seller_id_idx on public.orders (seller_id);
create index if not exists orders_status_idx    on public.orders (status);

create index if not exists order_items_order_id_idx   on public.order_items (order_id);
create index if not exists order_items_product_id_idx on public.order_items (product_id);

create index if not exists reviews_product_id_idx on public.reviews (product_id);
create index if not exists reviews_buyer_id_idx   on public.reviews (buyer_id);
create index if not exists reviews_product_approved_idx
  on public.reviews (product_id, created_at desc)
  where is_approved = true;

create index if not exists payouts_seller_id_idx on public.payouts (seller_id);
create index if not exists payouts_status_idx    on public.payouts (status);

create index if not exists banners_active_idx on public.banners (is_active, sort_order);

create index if not exists blog_posts_status_published_idx
  on public.blog_posts (status, published_at desc);
create index if not exists blog_posts_author_idx
  on public.blog_posts (author_id, created_at desc);
create index if not exists blog_posts_tags_idx
  on public.blog_posts using gin (tags);

-- ---------------------------------------------------------------------------
-- 3. updated_at triggers
-- ---------------------------------------------------------------------------
drop trigger if exists profiles_set_updated_at on public.profiles;
create trigger profiles_set_updated_at before update on public.profiles
  for each row execute function public.set_updated_at();

drop trigger if exists sellers_set_updated_at on public.sellers;
create trigger sellers_set_updated_at before update on public.sellers
  for each row execute function public.set_updated_at();

drop trigger if exists categories_set_updated_at on public.categories;
create trigger categories_set_updated_at before update on public.categories
  for each row execute function public.set_updated_at();

drop trigger if exists products_set_updated_at on public.products;
create trigger products_set_updated_at before update on public.products
  for each row execute function public.set_updated_at();

drop trigger if exists orders_set_updated_at on public.orders;
create trigger orders_set_updated_at before update on public.orders
  for each row execute function public.set_updated_at();

drop trigger if exists reviews_set_updated_at on public.reviews;
create trigger reviews_set_updated_at before update on public.reviews
  for each row execute function public.set_updated_at();

drop trigger if exists banners_set_updated_at on public.banners;
create trigger banners_set_updated_at before update on public.banners
  for each row execute function public.set_updated_at();

drop trigger if exists blog_posts_set_updated_at on public.blog_posts;
create trigger blog_posts_set_updated_at before update on public.blog_posts
  for each row execute function public.set_updated_at();

-- Blog workflow: force moderation for ordinary authors + fill author name.
create or replace function public.prepare_blog_post()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  profile_name text;
begin
  profile_name := (
    select nullif(p.name, '')
      from public.profiles p
     where p.id = new.author_id
  );

  new.author_name := coalesce(
    nullif(btrim(new.author_name), ''),
    profile_name,
    'Tijaaret contributor'
  );

  if not public.is_privileged() then
    new.status := 'pending';
    new.rejection_note := null;
  end if;

  if new.status = 'approved' then
    new.published_at := coalesce(new.published_at, now());
  else
    new.published_at := null;
  end if;

  return new;
end;
$$;

drop trigger if exists blog_posts_prepare on public.blog_posts;
create trigger blog_posts_prepare
  before insert or update on public.blog_posts
  for each row execute function public.prepare_blog_post();

-- ---------------------------------------------------------------------------
-- 4. Create a profile automatically for every new auth user
-- ---------------------------------------------------------------------------
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  insert into public.profiles (id, email, name, phone, avatar, role)
  values (
    new.id,
    new.email,
    nullif(coalesce(
      new.raw_user_meta_data ->> 'name',
      new.raw_user_meta_data ->> 'full_name'
    ), ''),
    nullif(coalesce(new.raw_user_meta_data ->> 'phone', new.phone), ''),
    nullif(coalesce(
      new.raw_user_meta_data ->> 'avatar_url',
      new.raw_user_meta_data ->> 'picture'
    ), ''),
    -- Users may only self-assign 'seller'. 'admin' is granted manually.
    case
      when new.raw_user_meta_data ->> 'role' = 'seller' then 'seller'
      else 'buyer'
    end
  )
  on conflict (id) do update set
    email  = coalesce(public.profiles.email, excluded.email),
    name   = coalesce(public.profiles.name, excluded.name),
    phone  = coalesce(public.profiles.phone, excluded.phone),
    avatar = coalesce(public.profiles.avatar, excluded.avatar);

  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------------------------------------------------------------------------
-- 5. Privilege helpers (SECURITY DEFINER avoids RLS recursion)
-- ---------------------------------------------------------------------------

-- Is the current JWT an admin?
create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select exists (
    select 1
    from public.profiles p
    where p.id = auth.uid()
      and p.role = 'admin'
  );
$$;

-- Admin OR trusted server (service_role key / SQL editor).
create or replace function public.is_privileged()
returns boolean
language sql
stable
as $$
  select public.is_admin() or public.is_service_request();
$$;

-- The seller row owned by the current user (NULL when the user has no store).
create or replace function public.current_seller_id()
returns uuid
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select s.id
  from public.sellers s
  where s.user_id = auth.uid()
  limit 1;
$$;

-- ---------------------------------------------------------------------------
-- 6. Guard triggers (protect fields a normal user must not self-assign)
-- ---------------------------------------------------------------------------

-- A user cannot promote themselves to admin. The one self-service transition
-- allowed is buyer -> seller, which happens when they open a store.
create or replace function public.guard_profile_role()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if new.role is distinct from old.role
     and not public.is_privileged()
     and not (old.role = 'buyer' and new.role = 'seller') then
    raise exception 'Only an admin can change a profile role'
      using errcode = 'insufficient_privilege';
  end if;
  return new;
end;
$$;

drop trigger if exists profiles_guard_role on public.profiles;
create trigger profiles_guard_role before update on public.profiles
  for each row execute function public.guard_profile_role();

-- A seller cannot approve itself and cannot set its own rating.
create or replace function public.guard_seller_approval()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if public.is_privileged() then
    return new;
  end if;

  if tg_op = 'INSERT' then
    new.is_approved := false;
    new.rating := 0;
  else
    new.is_approved := old.is_approved;
    new.rating := old.rating;
    -- user_id is immutable
    new.user_id := old.user_id;
  end if;

  return new;
end;
$$;

drop trigger if exists sellers_guard_approval on public.sellers;
create trigger sellers_guard_approval before insert or update on public.sellers
  for each row execute function public.guard_seller_approval();

-- A seller cannot approve/reject its own product, cannot move it to another
-- store, and cannot write the admin-only notes.
-- `is_approved` is always derived from `approval_status` here.
create or replace function public.guard_product_approval()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  -- Columns a seller may touch without asking for a new review.
  pass_through text[] := array[
    'is_active',        -- pause / resume the listing
    'approval_status',  -- forced below
    'is_approved',      -- derived
    'rejection_note',   -- admin only
    'admin_note',       -- admin only
    'updated_at'
  ];
begin
  if public.is_privileged() then
    -- Admin / service role: they own approval_status; derive the boolean.
    new.is_approved := (new.approval_status = 'approved');
    return new;
  end if;

  if tg_op = 'INSERT' then
    -- New listings always start as pending review.
    new.approval_status := 'pending';
    new.is_approved := false;
    new.rejection_note := null;
    new.admin_note := null;
    new.seller_id := coalesce(public.current_seller_id(), new.seller_id);
  else
    -- Sellers cannot write moderation fields.
    new.rejection_note := old.rejection_note;
    new.admin_note := old.admin_note;
    new.seller_id := old.seller_id;

    -- Anything other than a pause/resume edits the listing itself, so a live
    -- (or rejected) listing goes back to the queue for an admin to look at it.
    if old.approval_status in ('approved', 'rejected')
       and (to_jsonb(new) - pass_through) is distinct from (to_jsonb(old) - pass_through) then
      new.approval_status := 'pending';
      new.is_approved := false;
      new.rejection_note := null;
    else
      new.approval_status := old.approval_status;
      new.is_approved := old.is_approved;
    end if;
  end if;

  return new;
end;
$$;

drop trigger if exists products_guard_approval on public.products;
create trigger products_guard_approval before insert or update on public.products
  for each row execute function public.guard_product_approval();

-- New orders can never arrive pre-marked as paid, even via a direct REST call.
create or replace function public.guard_order_payment_insert()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if public.is_privileged() then
    return new;
  end if;

  new.payment_status       := 'unpaid';
  new.payment_utr          := null;
  new.payment_submitted_at := null;
  new.payment_verified_at  := null;
  new.payment_note         := null;

  return new;
end;
$$;

drop trigger if exists orders_guard_payment_insert on public.orders;
create trigger orders_guard_payment_insert before insert on public.orders
  for each row execute function public.guard_order_payment_insert();

-- Lock down the financial/ownership fields of an order. A buyer may only
-- update the `status` to 'cancelled' (and submit a UPI reference); a seller
-- may only move the status forward and verify a UPI payment. Everything else
-- requires admin/service privileges.
create or replace function public.guard_order_fields()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  is_seller boolean := coalesce(old.seller_id = public.current_seller_id(), false);
  is_buyer  boolean := coalesce(old.buyer_id = auth.uid(), false);
begin
  if public.is_privileged() then
    return new;
  end if;

  -- Ownership, money and the checkout snapshot.
  new.buyer_id  := old.buyer_id;
  new.seller_id := old.seller_id;
  new.total     := old.total;
  new.address   := old.address;

  new.payment_method  := old.payment_method;
  new.delivery_method := old.delivery_method;
  new.delivery_charge := old.delivery_charge;
  new.pickup_address  := old.pickup_address;
  new.pickup_phone    := old.pickup_phone;

  new.seller_upi_id   := old.seller_upi_id;
  new.seller_upi_name := old.seller_upi_name;

  new.created_at := old.created_at;

  if is_seller and not is_buyer then
    -- Seller: may verify a UPI payment, never edit the buyer's UTR.
    new.payment_utr          := old.payment_utr;
    new.payment_submitted_at := old.payment_submitted_at;

    if old.payment_method <> 'upi' then
      new.payment_status      := old.payment_status;
      new.payment_verified_at := old.payment_verified_at;
    elsif new.payment_status is distinct from old.payment_status then
      if (new.payment_status = 'paid'
            and old.payment_status in ('unpaid', 'submitted', 'rejected'))
         or (new.payment_status = 'rejected'
            and old.payment_status in ('submitted', 'paid')) then
        new.payment_verified_at := coalesce(new.payment_verified_at, now());
      else
        new.payment_status      := old.payment_status;
        new.payment_verified_at := old.payment_verified_at;
      end if;
    end if;
  elsif is_buyer and not is_seller then
    -- Buyer: may submit a UTR for an unpaid/rejected UPI order only.
    if old.payment_method = 'upi'
       and old.payment_status in ('unpaid', 'rejected')
       and new.payment_status = 'submitted' then
      new.payment_submitted_at := now();
      new.payment_verified_at  := null;
      new.payment_note         := null;
    else
      new.payment_status       := old.payment_status;
      new.payment_utr          := old.payment_utr;
      new.payment_submitted_at := old.payment_submitted_at;
      new.payment_verified_at  := old.payment_verified_at;
      new.payment_note         := old.payment_note;
    end if;
  else
    -- Any other caller: freeze every payment field.
    new.payment_status       := old.payment_status;
    new.payment_utr          := old.payment_utr;
    new.payment_submitted_at := old.payment_submitted_at;
    new.payment_verified_at  := old.payment_verified_at;
    new.payment_note         := old.payment_note;
  end if;

  return new;
end;
$$;

drop trigger if exists orders_guard_fields on public.orders;
create trigger orders_guard_fields before update on public.orders
  for each row execute function public.guard_order_fields();

-- ---------------------------------------------------------------------------
-- 7. Row Level Security
-- ---------------------------------------------------------------------------
alter table public.profiles    enable row level security;
alter table public.sellers     enable row level security;
alter table public.categories  enable row level security;
alter table public.products    enable row level security;
alter table public.orders      enable row level security;
alter table public.order_items enable row level security;
alter table public.payment_drafts enable row level security;
alter table public.addresses   enable row level security;
alter table public.reviews     enable row level security;
alter table public.payouts     enable row level security;
alter table public.banners     enable row level security;
alter table public.blog_posts  enable row level security;

-- ------------------------------ profiles ----------------------------------
drop policy if exists profiles_select_own_or_admin on public.profiles;
create policy profiles_select_own_or_admin
  on public.profiles for select to authenticated
  using (id = auth.uid() or public.is_admin());

drop policy if exists profiles_insert_self on public.profiles;
create policy profiles_insert_self
  on public.profiles for insert to authenticated
  with check (id = auth.uid());

drop policy if exists profiles_update_own_or_admin on public.profiles;
create policy profiles_update_own_or_admin
  on public.profiles for update to authenticated
  using (id = auth.uid() or public.is_admin())
  with check (id = auth.uid() or public.is_admin());

-- No DELETE policy: account deletion happens through auth.users cascade.

-- ------------------------------ sellers -----------------------------------
-- Anonymous visitors only ever see approved stores.
drop policy if exists sellers_select_approved_public on public.sellers;
create policy sellers_select_approved_public
  on public.sellers for select to anon, authenticated
  using (is_approved = true);

-- The owner always sees its own store (even while pending), admin sees all.
drop policy if exists sellers_select_own_or_admin on public.sellers;
create policy sellers_select_own_or_admin
  on public.sellers for select to authenticated
  using (user_id = auth.uid() or public.is_admin());

drop policy if exists sellers_insert_own on public.sellers;
create policy sellers_insert_own
  on public.sellers for insert to authenticated
  with check (user_id = auth.uid());

drop policy if exists sellers_update_own_or_admin on public.sellers;
create policy sellers_update_own_or_admin
  on public.sellers for update to authenticated
  using (user_id = auth.uid() or public.is_admin())
  with check (user_id = auth.uid() or public.is_admin());

drop policy if exists sellers_delete_admin on public.sellers;
create policy sellers_delete_admin
  on public.sellers for delete to authenticated
  using (public.is_admin());

-- ----------------------------- categories ---------------------------------
drop policy if exists categories_select_public on public.categories;
create policy categories_select_public
  on public.categories for select to anon, authenticated
  using (true);

drop policy if exists categories_write_admin on public.categories;
create policy categories_write_admin
  on public.categories for all to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- ------------------------------ products ----------------------------------
-- PUBLIC READ: approved and active only. This is the core SEO surface.
drop policy if exists products_select_public on public.products;
create policy products_select_public
  on public.products for select to anon, authenticated
  using (is_approved = true and is_active = true);

-- Seller sees its own drafts; admin sees everything.
drop policy if exists products_select_own_or_admin on public.products;
create policy products_select_own_or_admin
  on public.products for select to authenticated
  using (seller_id = public.current_seller_id() or public.is_admin());

drop policy if exists products_insert_own_seller on public.products;
create policy products_insert_own_seller
  on public.products for insert to authenticated
  with check (seller_id = public.current_seller_id());

drop policy if exists products_update_own_or_admin on public.products;
create policy products_update_own_or_admin
  on public.products for update to authenticated
  using (seller_id = public.current_seller_id() or public.is_admin())
  with check (seller_id = public.current_seller_id() or public.is_admin());

drop policy if exists products_delete_own_or_admin on public.products;
create policy products_delete_own_or_admin
  on public.products for delete to authenticated
  using (seller_id = public.current_seller_id() or public.is_admin());

-- ------------------------------- orders -----------------------------------
drop policy if exists orders_select_buyer on public.orders;
create policy orders_select_buyer
  on public.orders for select to authenticated
  using (buyer_id = auth.uid());

drop policy if exists orders_select_seller on public.orders;
create policy orders_select_seller
  on public.orders for select to authenticated
  using (seller_id = public.current_seller_id());

drop policy if exists orders_select_admin on public.orders;
create policy orders_select_admin
  on public.orders for select to authenticated
  using (public.is_admin());

drop policy if exists orders_insert_buyer on public.orders;
create policy orders_insert_buyer
  on public.orders for insert to authenticated
  with check (buyer_id = auth.uid());

drop policy if exists orders_update_participants on public.orders;
create policy orders_update_participants
  on public.orders for update to authenticated
  using (
    buyer_id = auth.uid()
    or seller_id = public.current_seller_id()
    or public.is_admin()
  )
  with check (
    buyer_id = auth.uid()
    or seller_id = public.current_seller_id()
    or public.is_admin()
  );

-- ----------------------------- order_items --------------------------------
-- The EXISTS sub-queries are themselves filtered by the `orders` policies,
-- so a row is visible only when the parent order is visible.
drop policy if exists order_items_select_visible on public.order_items;
create policy order_items_select_visible
  on public.order_items for select to authenticated
  using (exists (select 1 from public.orders o where o.id = order_items.order_id));

drop policy if exists order_items_insert_buyer on public.order_items;
create policy order_items_insert_buyer
  on public.order_items for insert to authenticated
  with check (
    exists (
      select 1 from public.orders o
      where o.id = order_items.order_id
        and o.buyer_id = auth.uid()
    )
  );

drop policy if exists payment_drafts_select_own on public.payment_drafts;
create policy payment_drafts_select_own
  on public.payment_drafts for select to authenticated
  using (buyer_id = auth.uid());

-- Writes to payment_drafts happen only through server actions with service role.

drop policy if exists order_items_delete_buyer on public.order_items;
create policy order_items_delete_buyer
  on public.order_items for delete to authenticated
  using (
    exists (
      select 1 from public.orders o
      where o.id = order_items.order_id
        and o.buyer_id = auth.uid()
        and o.status = 'pending'
    )
  );

-- ------------------------------ addresses ---------------------------------
-- A buyer only ever sees and edits their own address book.
drop policy if exists addresses_select_own on public.addresses;
create policy addresses_select_own
  on public.addresses for select to authenticated
  using (user_id = auth.uid() or public.is_admin());

drop policy if exists addresses_insert_own on public.addresses;
create policy addresses_insert_own
  on public.addresses for insert to authenticated
  with check (user_id = auth.uid());

drop policy if exists addresses_update_own on public.addresses;
create policy addresses_update_own
  on public.addresses for update to authenticated
  using (user_id = auth.uid() or public.is_admin())
  with check (user_id = auth.uid() or public.is_admin());

drop policy if exists addresses_delete_own on public.addresses;
create policy addresses_delete_own
  on public.addresses for delete to authenticated
  using (user_id = auth.uid() or public.is_admin());

-- --------------------------- product comments -----------------------------
-- The comment thread on a used listing. Anyone can read; only signed-in users
-- can post; authors and admins can delete.
drop policy if exists product_comments_select_public on public.product_comments;
create policy product_comments_select_public
  on public.product_comments for select
  using (true);

drop policy if exists product_comments_insert_own on public.product_comments;
create policy product_comments_insert_own
  on public.product_comments for insert to authenticated
  with check (user_id = auth.uid());

drop policy if exists product_comments_delete_own_or_admin on public.product_comments;
create policy product_comments_delete_own_or_admin
  on public.product_comments for delete
  using (user_id = auth.uid() or public.is_admin());

-- ------------------------------- reviews ----------------------------------
-- Publicly readable: APPROVED reviews only. Buyers see their own pending
-- review; admins see everything.
drop policy if exists reviews_select_public on public.reviews;
drop policy if exists reviews_select_approved_public on public.reviews;
create policy reviews_select_approved_public
  on public.reviews for select to anon, authenticated
  using (
    is_approved = true
    and exists (select 1 from public.products p where p.id = reviews.product_id)
  );

drop policy if exists reviews_select_own_or_admin on public.reviews;
create policy reviews_select_own_or_admin
  on public.reviews for select to authenticated
  using (buyer_id = auth.uid() or public.is_admin());

-- Verified-purchase rule: you may only review a product you received, and the
-- review always starts unapproved.
drop policy if exists reviews_insert_verified_buyer on public.reviews;
create policy reviews_insert_verified_buyer
  on public.reviews for insert to authenticated
  with check (
    buyer_id = auth.uid()
    and is_approved = false
    and source = 'tijaaret'
    and exists (
      select 1
      from public.order_items oi
      join public.orders o on o.id = oi.order_id
      where oi.product_id = reviews.product_id
        and o.buyer_id = auth.uid()
        and o.status = 'delivered'
    )
  );

-- Only admins can approve/reject. Buyers cannot rewrite a submitted review.
drop policy if exists reviews_update_own_or_admin on public.reviews;
drop policy if exists reviews_update_admin on public.reviews;
create policy reviews_update_admin
  on public.reviews for update to authenticated
  using (public.is_admin())
  with check (public.is_admin());

drop policy if exists reviews_delete_own_or_admin on public.reviews;
create policy reviews_delete_own_or_admin
  on public.reviews for delete to authenticated
  using (buyer_id = auth.uid() or public.is_admin());

-- ------------------------------- payouts ----------------------------------
drop policy if exists payouts_select_own_or_admin on public.payouts;
create policy payouts_select_own_or_admin
  on public.payouts for select to authenticated
  using (seller_id = public.current_seller_id() or public.is_admin());

-- Only an admin can create or settle a payout.
drop policy if exists payouts_write_admin on public.payouts;
create policy payouts_write_admin
  on public.payouts for all to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- ------------------------------- banners ----------------------------------
-- Visitors only see banners that are switched on.
drop policy if exists banners_select_public on public.banners;
create policy banners_select_public
  on public.banners for select to anon, authenticated
  using (is_active = true);

-- Admins see every banner, including inactive ones, on /admin/banners.
drop policy if exists banners_select_admin on public.banners;
create policy banners_select_admin
  on public.banners for select to authenticated
  using (public.is_admin());

drop policy if exists banners_write_admin on public.banners;
create policy banners_write_admin
  on public.banners for all to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- ------------------------------ blog_posts --------------------------------
drop policy if exists blog_posts_select_public on public.blog_posts;
create policy blog_posts_select_public
  on public.blog_posts for select to anon, authenticated
  using (status = 'approved');

drop policy if exists blog_posts_select_own_or_admin on public.blog_posts;
create policy blog_posts_select_own_or_admin
  on public.blog_posts for select to authenticated
  using (author_id = auth.uid() or public.is_admin());

drop policy if exists blog_posts_insert_own on public.blog_posts;
create policy blog_posts_insert_own
  on public.blog_posts for insert to authenticated
  with check (author_id = auth.uid() and status = 'pending');

drop policy if exists blog_posts_update_own_or_admin on public.blog_posts;
create policy blog_posts_update_own_or_admin
  on public.blog_posts for update to authenticated
  using (author_id = auth.uid() or public.is_admin())
  with check (author_id = auth.uid() or public.is_admin());

drop policy if exists blog_posts_delete_own_or_admin on public.blog_posts;
create policy blog_posts_delete_own_or_admin
  on public.blog_posts for delete to authenticated
  using (
    (author_id = auth.uid() and status in ('pending', 'rejected'))
    or public.is_admin()
  );

-- ---------------------------------------------------------------------------
-- 8. Column-level privileges (privacy)
-- ---------------------------------------------------------------------------
-- The exact pickup point and the seller's phone must never reach a logged-out
-- browser — not in page HTML, not through the REST API. Supabase grants anon a
-- table-wide SELECT, which covers every column and cannot be narrowed, so it is
-- replaced by an explicit column grant that omits local_address / local_phone.
--
-- Signed-in buyers read those two columns through a Server Action.
-- If you add a public column to products, add it to the list below.
revoke select on table public.products from anon;

grant select (
  id, seller_id, category_id, name, slug,
  short_description, description,
  price, mrp, stock, images, attributes,
  is_halal, is_veg, is_alcohol_free, certification_note,
  approval_status, rejection_note, is_approved, is_active,
  created_at, updated_at,
  selling_type, local_city, local_delivery_type, local_radius,
  delivery_charge, show_address_publicly,
  preparation_days,
  item_condition, condition_note,
  focus_keyword, seo_title, seo_description, tags, video_url
) on table public.products to anon;

-- Same treatment for the store's default pickup address.
revoke select on table public.sellers from anon;

grant select (
  id, user_id, store_name, store_slug, owner_name, description,
  logo, banner, city, state, gst, fssai,
  commission_rate, rejection_note, is_approved, rating,
  default_selling_type, default_city,
  shipping_rate_under_100, shipping_rate_100_499,
  shipping_rate_500_999, shipping_rate_1000_plus,
  created_at, updated_at
) on table public.sellers to anon;

-- ---------------------------------------------------------------------------
-- 9. Storage buckets + policies
-- ---------------------------------------------------------------------------
-- Convention: files live at  <bucket>/<auth.uid()>/<filename>
--   seller-logos    -> store logo      (2 MB)
--   seller-banners  -> store banner    (5 MB)
--   product-images  -> product gallery (5 MB, max 5 per product)
--   avatars         -> user avatar     (2 MB)
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values
  ('product-images', 'product-images', true, 5242880,
   array['image/jpeg', 'image/png', 'image/webp', 'image/avif']),
  ('seller-logos',   'seller-logos',   true, 2097152,
   array['image/jpeg', 'image/png', 'image/webp', 'image/avif']),
  ('seller-banners', 'seller-banners', true, 5242880,
   array['image/jpeg', 'image/png', 'image/webp', 'image/avif']),
  ('avatars',        'avatars',        true, 2097152,
   array['image/jpeg', 'image/png', 'image/webp']),
  ('banners',        'banners',        true, 5242880,
   array['image/jpeg', 'image/png', 'image/webp', 'image/avif']),
  ('blog-images',    'blog-images',    true, 5242880,
   array['image/jpeg', 'image/png', 'image/webp', 'image/avif'])
on conflict (id) do nothing;

drop policy if exists marketplace_images_public_read on storage.objects;
create policy marketplace_images_public_read
  on storage.objects for select to anon, authenticated
  using (bucket_id in ('product-images', 'seller-logos', 'seller-banners', 'avatars', 'banners', 'blog-images'));

drop policy if exists marketplace_images_owner_insert on storage.objects;
create policy marketplace_images_owner_insert
  on storage.objects for insert to authenticated
  with check (
    bucket_id in ('product-images', 'seller-logos', 'seller-banners', 'avatars', 'banners', 'blog-images')
    and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists marketplace_images_owner_update on storage.objects;
create policy marketplace_images_owner_update
  on storage.objects for update to authenticated
  using (
    bucket_id in ('product-images', 'seller-logos', 'seller-banners', 'avatars', 'banners', 'blog-images')
    and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists marketplace_images_owner_delete on storage.objects;
create policy marketplace_images_owner_delete
  on storage.objects for delete to authenticated
  using (
    bucket_id in ('product-images', 'seller-logos', 'seller-banners', 'avatars', 'banners', 'blog-images')
    and (storage.foldername(name))[1] = auth.uid()::text
  );

-- ---------------------------------------------------------------------------
-- 10. Privileges (RLS still applies on top of these)
-- ---------------------------------------------------------------------------
grant usage on schema public to anon, authenticated;

-- NOTE: public.products and public.sellers are deliberately absent from this
-- list. Anon gets explicit column-level grants instead (section 8) so
-- local_address, local_phone and default_local_address stay private. A
-- table-wide grant here would override them.
grant select on public.categories, public.reviews, public.banners, public.blog_posts,
  public.product_comments
  to anon;
grant select, insert, update, delete
  on public.profiles, public.sellers, public.categories, public.products,
     public.orders, public.order_items, public.addresses, public.reviews,
     public.payouts, public.banners, public.blog_posts
  to authenticated;
grant select, insert, delete on public.product_comments to authenticated;
grant select on public.payment_drafts to authenticated;

grant execute on function
  public.is_admin(), public.is_privileged(), public.is_service_request(),
  public.current_seller_id()
  to anon, authenticated;

-- The service_role key bypasses RLS, but it is still an ordinary Postgres role
-- and needs table privileges before PostgREST will let the request through.
-- Without these grants every server-side admin/sitemap query fails with
-- "42501: permission denied for table ...".
grant usage on schema public to service_role;
grant all privileges on all tables in schema public to service_role;
grant all privileges on all sequences in schema public to service_role;
grant execute on all functions in schema public to service_role;

-- Future objects should stay reachable for the service role as well.
alter default privileges in schema public grant all on tables to service_role;
alter default privileges in schema public grant all on sequences to service_role;
alter default privileges in schema public grant execute on functions to service_role;

commit;

-- ===========================================================================
--  POST-INSTALL STEPS
-- ===========================================================================

-- ---------------------------------------------------------------------------
-- A. Seed the site categories (general marketplace catalogue).
--    Re-runnable: existing slugs are left untouched.
-- ---------------------------------------------------------------------------
insert into public.categories (name, slug, description) values
  -- Marketplace taxonomy (see supabase/categories-expansion.sql for the
  -- standalone migration on an existing project).
  ('Fashion',                  'fashion',                'Everyday clothing for men, women and kids'),
  ('Electronics',              'electronics',            'Laptops, audio, cameras, wearables and home appliances'),
  ('Mobiles & Accessories',    'mobiles-accessories',    'Covers, chargers, power banks, cables and phone add-ons'),
  ('Home & Kitchen',           'home-kitchen',           'Cookware, storage, bedding, decor and cleaning supplies'),
  ('Beauty & Personal Care',   'beauty-personal-care',   'Skin, hair, makeup and everyday grooming'),
  ('Grocery & Gourmet',        'grocery-staples',        'Pantry staples, spices, oils, snacks and packaged food'),
  ('Health & Wellness',        'health-wellness',        'Supplements, protein, ayurveda and personal care devices'),
  ('Baby & Kids',              'toys-baby',              'Diapers, baby food, feeding, strollers and school bags'),
  ('Toys & Games',             'toys-games',             'Toys, games, puzzles and outdoor play'),
  ('Sports & Fitness',         'sports-fitness',         'Gym, yoga, cricket, football, badminton and cycling'),
  ('Books & Stationery',       'books-stationery',       'Books, notebooks, pens, art and office supplies'),
  ('Footwear',                 'footwear',               'Shoes, sandals, heels, sneakers and slippers'),
  ('Watches & Accessories',    'watches-accessories',    'Watches, sunglasses, belts, wallets, caps and jewellery'),
  ('Bags & Luggage',           'bags-luggage',           'Backpacks, handbags, laptop bags, suitcases and purses'),
  ('Pet Supplies',             'pets-and-accessories',   'Food, toys and care for dogs, cats, fish and birds'),
  ('Automotive',               'automotive',             'Car and bike accessories, helmets, car care and tools'),
  -- Tijaaret shelves that sit outside the general taxonomy.
  ('Modest Wear',              'modest-wear',            'Modest clothing for women, men and kids'),
  ('Halal Foods',              'halal-foods',            'Packed and frozen foods with halal certification'),
  ('Dates & Dry Fruits',       'dates-dry-fruits',       'Dates, almonds, cashews, pistachios and raisins'),
  ('Attars & Fragrance',       'attars-fragrance',       'Attar oils, perfumes and body mists'),
  ('Islamic Books & Learning', 'islamic-books-learning', 'Books, study material and learning resources'),
  ('Prayer Essentials',        'prayer-essentials',      'Prayer mats, caps, beads and related accessories'),
  ('Honey & Wellness',         'honey-wellness',         'Honey, herbal products and wellness supplements')
on conflict (slug) do nothing;

-- ---------------------------------------------------------------------------
-- B. Make yourself admin (replace with your auth user id / email):
-- ---------------------------------------------------------------------------
--   update public.profiles set role = 'admin'
--    where id = (select id from auth.users where email = 'you@example.com');

-- ---------------------------------------------------------------------------
-- C. Approving a store / listing (what the admin screens will call):
-- ---------------------------------------------------------------------------
--   update public.sellers  set is_approved = true  where id = '<seller-id>';
--   update public.products set approval_status = 'approved' where id = '<product-id>';
--   update public.products set approval_status = 'rejected',
--                              rejection_note = 'Photos do not match the product'
--    where id = '<product-id>';
--   -- `is_approved` is derived from `approval_status` by trigger, never set by hand.

-- ---------------------------------------------------------------------------
-- D. Authentication settings
-- ---------------------------------------------------------------------------
--   Authentication -> Providers -> Email: include {{ .Token }} in the Magic Link
--   template if you want the one-time code instead of a click-through link.
--   Authentication -> Providers -> Phone: add an SMS provider (Twilio / MessageBird /
--   Vonage) before phone OTP will send.
-- ===========================================================================
