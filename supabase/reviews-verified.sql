-- ===========================================================================
--  Verified product reviews
-- ===========================================================================
--  Run after supabase/schema.sql (safe to re-run).
--
--  Rules:
--    - is_verified = true ONLY when the buyer has a Delivered order for the
--      reviewed product. Imported reviews are never verified.
--    - New buyer reviews always start unapproved (is_approved = false) and are
--      shown only after an admin approves them.
--    - source is 'tijaaret' for buyer reviews, 'imported' for seller imports.
--
--  Existing reviews predate this feature and all passed the old
--  "delivered purchase" rule, so the column defaults below backfill them as
--  verified + approved exactly once. Re-running the file is safe.
-- ===========================================================================

begin;

alter table public.reviews
  add column if not exists is_verified boolean not null default true,
  add column if not exists is_approved boolean not null default true,
  add column if not exists source      text    not null default 'tijaaret';

-- Future rows must start unapproved and unverified until the trigger/policy
-- proves otherwise.
alter table public.reviews alter column is_verified set default false;
alter table public.reviews alter column is_approved set default false;

do $$
begin
  alter table public.reviews
    add constraint reviews_source_check
    check (source in ('tijaaret', 'imported'));
exception when duplicate_object then null;
end $$;

-- Fast public listing: approved reviews for one product, newest first.
create index if not exists reviews_product_approved_idx
  on public.reviews (product_id, created_at desc)
  where is_approved = true;

-- ---------------------------------------------------------------------------
--  Trust rules (server-side, cannot be forged by the browser)
-- ---------------------------------------------------------------------------
create or replace function public.prepare_review()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  -- Imported reviews are never verified purchases.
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

  -- Buyers cannot self-approve or label their review as imported.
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

-- ---------------------------------------------------------------------------
--  Row Level Security
-- ---------------------------------------------------------------------------
-- Public: approved reviews only. Buyers see their own pending review; admins
-- see everything.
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

-- Insert: own delivered purchase only, always unapproved and from Tijaaret.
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

-- Only admins can approve/reject reviews. Buyers cannot rewrite a submitted
-- review to bypass moderation.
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

commit;
