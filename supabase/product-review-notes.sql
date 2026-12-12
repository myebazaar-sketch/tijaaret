-- ===========================================================================
--  Tijaaret — Admin review notes + re-review after a seller edit
-- ===========================================================================
--  HOW TO RUN
--    Supabase Dashboard -> SQL Editor -> New query -> paste -> Run.
--    Safe to re-run (IF NOT EXISTS / CREATE OR REPLACE guards).
--
--  WHAT IT DOES
--    1. products.admin_note
--       A private note an admin leaves while inspecting a listing — "please
--       re-shoot the main image", "add net weight", … The seller sees it on the
--       listing and in their product editor. It is NOT behind approval: it can
--       be written for a pending, approved or rejected listing, and it is never
--       granted to the anon role (buyers never see it).
--
--    2. Re-review after a seller edit
--       Editing an approved (or rejected) listing now sends it back to
--       'pending', so it leaves the storefront and re-enters the admin queue.
--       Activating / deactivating a listing and no-op saves do NOT trigger a
--       review; everything else (title, price, images, description, stock,
--       delivery, SEO, …) does.
--
--  NOTE
--    Admins and the service role are privileged and keep full control: the
--    owner account (which is admin + seller) never re-reviews its own edits.
-- ===========================================================================

begin;

-- ---------------------------------------------------------------------------
-- 1. Reviewer's note
-- ---------------------------------------------------------------------------
alter table public.products
  add column if not exists admin_note text;

comment on column public.products.admin_note is
  'Private note from an admin reviewer to the seller. Never exposed to anon.';

-- ---------------------------------------------------------------------------
-- 2. Sellers keep moderation fields out of reach, and edits go back to review
-- ---------------------------------------------------------------------------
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
      -- The previous rejection reason is answered by the edit; the reviewer's
      -- note stays so the seller can still read the guidance.
      new.rejection_note := null;
    else
      new.approval_status := old.approval_status;
      new.is_approved := old.is_approved;
    end if;
  end if;

  return new;
end;
$$;

commit;

-- ---------------------------------------------------------------------------
-- Verify (optional, run after the commit)
-- ---------------------------------------------------------------------------
-- select has_column_privilege('anon', 'public.products', 'admin_note', 'select');
--   -> should be false (buyers must never see reviewer notes)
-- select name, approval_status, admin_note
--   from public.products order by updated_at desc limit 10;
