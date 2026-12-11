-- ===========================================================================
--  Buyer address book
-- ===========================================================================
--  Run after supabase/schema.sql (safe to re-run).
--
--  One row per delivery address. A buyer can keep several addresses (Home,
--  Work, ...) and exactly one of them is the default. Orders keep their own
--  JSON snapshot, so editing an address never rewrites past orders.
-- ===========================================================================

begin;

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

-- Lookups are always "my addresses, newest first".
create index if not exists addresses_user_id_idx on public.addresses (user_id);

-- At most ONE default address per buyer.
create unique index if not exists addresses_one_default_per_user
  on public.addresses (user_id)
  where is_default;

-- Keep updated_at accurate (set_updated_at is created by schema.sql).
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

-- ---------------------------------------------------------------------------
--  Row Level Security
-- ---------------------------------------------------------------------------
alter table public.addresses enable row level security;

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

-- ---------------------------------------------------------------------------
--  Privileges (RLS still applies on top)
-- ---------------------------------------------------------------------------
grant select, insert, update, delete on public.addresses to authenticated;
grant all privileges on public.addresses to service_role;

commit;
