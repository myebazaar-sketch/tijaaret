-- ---------------------------------------------------------------------------
-- Used items (second-hand marketplace)
-- ---------------------------------------------------------------------------
-- Adds:
--   1. products.item_condition  ('new' | 'used') + condition_note
--   2. public.product_comments (buyer questions on a used listing)
--
-- Safe to run on a live database: every statement is idempotent.
--
-- Notes
--   - `products` is NOT granted table-wide to anon (that is what keeps
--     local_address / local_phone private), so the new public columns are
--     added with an explicit column grant.
--   - Used listings are local-only: they never enter the shipping catalogue.
-- ---------------------------------------------------------------------------

begin;

-- 1. Condition marker -------------------------------------------------------

alter table public.products
  add column if not exists item_condition text not null default 'new',
  add column if not exists condition_note text;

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

-- Public columns (anon has no table-wide SELECT on products).
grant select (item_condition, condition_note) on table public.products to anon;

-- The /used hub: newest used listings, optionally narrowed by city.
create index if not exists products_used_listing_idx
  on public.products (created_at desc)
  where is_approved and is_active and item_condition = 'used';

create index if not exists products_used_city_idx
  on public.products (local_city, created_at desc)
  where is_approved and is_active and item_condition = 'used';

-- 2. Buyer comments on a used listing ---------------------------------------

create table if not exists public.product_comments (
  id          uuid primary key default gen_random_uuid(),
  product_id  uuid not null references public.products (id) on delete cascade,
  user_id     uuid not null references public.profiles (id) on delete cascade,
  -- Snapshot of the author's display name, so a later rename/delete keeps the thread readable.
  author_name text not null,
  body        text not null,
  created_at  timestamptz not null default now(),
  constraint product_comments_body_length
    check (char_length(btrim(body)) between 1 and 1000)
);

create index if not exists product_comments_product_idx
  on public.product_comments (product_id, created_at);

alter table public.product_comments enable row level security;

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

grant select on public.product_comments to anon;
grant select, insert, delete on public.product_comments to authenticated;
-- service_role bypasses RLS but still needs table privileges for PostgREST.
grant all privileges on public.product_comments to service_role;

commit;

-- ---------------------------------------------------------------------------
-- Verify (optional)
-- ---------------------------------------------------------------------------
-- select item_condition, count(*) from public.products group by 1;
-- select column_name from information_schema.column_privileges
--  where grantee = 'anon' and table_name = 'products' and column_name in ('item_condition', 'condition_note');
