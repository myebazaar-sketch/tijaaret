-- ===========================================================================
--  Blog
-- ===========================================================================
--  Run after supabase/schema.sql (safe to re-run).
--
--  Every signed-in user (buyer or seller) can submit a blog post. Posts are
--  private until an admin approves them. Authors may set a display name; when
--  they own an approved store, the public author box links to that store.
-- ===========================================================================

begin;

create table if not exists public.blog_posts (
  id             uuid primary key default gen_random_uuid(),
  author_id      uuid not null references public.profiles (id) on delete cascade,
  author_name    text not null,
  title          text not null,
  slug           text not null unique,
  excerpt        text,
  content        text not null,
  cover_image    text,
  video_url      text,
  focus_keyword  text,
  seo_title      text,
  seo_description text,
  tags           text[],
  status         text not null default 'pending'
                 constraint blog_posts_status_check
                 check (status in ('pending', 'approved', 'rejected')),
  rejection_note text,
  published_at   timestamptz,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  constraint blog_posts_slug_format
    check (slug ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$'),
  constraint blog_posts_seo_title_length
    check (seo_title is null or char_length(seo_title) <= 60),
  constraint blog_posts_seo_description_length
    check (seo_description is null or char_length(seo_description) <= 160),
  constraint blog_posts_tags_count
    check (tags is null or array_length(tags, 1) is null or array_length(tags, 1) <= 5)
);

create index if not exists blog_posts_status_published_idx
  on public.blog_posts (status, published_at desc);
create index if not exists blog_posts_author_idx
  on public.blog_posts (author_id, created_at desc);
create index if not exists blog_posts_tags_idx
  on public.blog_posts using gin (tags);

drop trigger if exists blog_posts_set_updated_at on public.blog_posts;
create trigger blog_posts_set_updated_at before update on public.blog_posts
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
--  Trust / workflow rules
-- ---------------------------------------------------------------------------
create or replace function public.prepare_blog_post()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  profile_name text;
begin
  -- A friendly author name is mandatory: use the supplied one, then the
  -- profile name, then a neutral fallback.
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

  -- Ordinary authors always publish through moderation. Editing an approved
  -- post sends it back for review.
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
--  Row Level Security
-- ---------------------------------------------------------------------------
alter table public.blog_posts enable row level security;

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
--  Privileges
-- ---------------------------------------------------------------------------
grant select on public.blog_posts to anon;
grant select, insert, update, delete on public.blog_posts to authenticated;
grant all privileges on public.blog_posts to service_role;

-- ---------------------------------------------------------------------------
--  Storage: blog cover images
-- ---------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values
  ('blog-images', 'blog-images', true, 5242880,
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

commit;
