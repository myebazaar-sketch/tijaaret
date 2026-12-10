-- ===========================================================================
--  Tijaaret — Courier tracking on orders
-- ===========================================================================
--  HOW TO RUN
--    Supabase Dashboard -> SQL Editor -> New query -> paste -> Run.
--    Safe to re-run (IF NOT EXISTS / DROP … IF EXISTS guards).
--
--  WHAT IT DOES
--    Lets a seller record how a shipped order travels, so the buyer can follow
--    the parcel instead of guessing:
--
--      tracking_courier -> "Delhivery", "India Post", "Blue Dart" …
--      tracking_number  -> the AWB / consignment number
--      tracking_url     -> optional "Track parcel" link (the courier's page)
--
--    All three are optional: a seller may ship first and add the number later,
--    or never add it (the order still moves through its statuses normally).
--
--  WHO MAY WRITE IT
--    Sellers, through `secure` server actions scoped by seller_id. These columns
--    are NOT in the freeze list of guard_order_fields(), so the seller's own
--    update is allowed while the money and address stay locked.
-- ===========================================================================

begin;

alter table public.orders
  add column if not exists tracking_courier text,
  add column if not exists tracking_number  text,
  add column if not exists tracking_url     text;

commit;

-- ---------------------------------------------------------------------------
-- Verify (optional, run after the commit)
-- ---------------------------------------------------------------------------
-- select id, status, tracking_courier, tracking_number
--   from public.orders
--  order by created_at desc
--  limit 10;
