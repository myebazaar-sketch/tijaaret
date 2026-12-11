-- ===========================================================================
--  Product SEO fields
-- ===========================================================================
--  Run after supabase/schema.sql (safe to re-run).
--
--  Adds seller-controlled keyword targeting to product listings:
--    focus_keyword   one main search phrase
--    seo_title       Google title (max 60 chars)
--    seo_description Google snippet (max 160 chars)
--    tags            related search phrases (max 5)
--
--  `slug` already exists and is already updatable by the owning seller, so
--  editing the product URL needs no schema change.
-- ===========================================================================

begin;

alter table public.products
  add column if not exists focus_keyword   text,
  add column if not exists seo_title       text,
  add column if not exists seo_description text,
  add column if not exists tags            text[];

-- Length / count guards. Added separately because ADD CONSTRAINT IF NOT EXISTS
-- does not exist in Postgres.
do $$
begin
  alter table public.products
    add constraint products_seo_title_length
    check (seo_title is null or char_length(seo_title) <= 60);
exception when duplicate_object then null;
end $$;

do $$
begin
  alter table public.products
    add constraint products_seo_description_length
    check (seo_description is null or char_length(seo_description) <= 160);
exception when duplicate_object then null;
end $$;

do $$
begin
  alter table public.products
    add constraint products_tags_count
    check (tags is null or array_length(tags, 1) is null or array_length(tags, 1) <= 5);
exception when duplicate_object then null;
end $$;

-- Fast "products carrying this tag" lookups.
create index if not exists products_tags_idx on public.products using gin (tags);

-- Anonymous visitors must be able to read the new SEO columns. schema.sql
-- grants products column-by-column to anon (to keep local_address private), so
-- new public columns have to be appended explicitly.
grant select (focus_keyword, seo_title, seo_description, tags)
  on public.products to anon;

commit;
