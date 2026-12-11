-- ===========================================================================
--  Product video (YouTube)
-- ===========================================================================
--  Run after supabase/schema.sql (safe to re-run).
--
--  One optional YouTube URL per listing. Accepts normal watch links, Shorts
--  links and embed links; the app normalises it before storing.
-- ===========================================================================

begin;

alter table public.products
  add column if not exists video_url text;

do $$
begin
  alter table public.products
    add constraint products_video_url_length
    check (video_url is null or char_length(video_url) <= 300);
exception when duplicate_object then null;
end $$;

-- The video is shown to everyone, so the anon role must be able to read it.
grant select (video_url) on public.products to anon;

commit;
