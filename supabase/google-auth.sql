-- ===========================================================================
--  Google sign-in support
-- ===========================================================================
--  Run after supabase/schema.sql (safe to re-run).
--
--  Google returns the user's email, full name and avatar in the OAuth metadata.
--  profiles already stores name/avatar; this migration adds the email column
--  and teaches the signup trigger about Google's metadata keys
--  (full_name / avatar_url / picture).
-- ===========================================================================

begin;

alter table public.profiles
  add column if not exists email text;

-- Backfill existing profiles from auth.users.
update public.profiles p
   set email = u.email
  from auth.users u
 where p.id = u.id
   and p.email is null
   and u.email is not null;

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

commit;
