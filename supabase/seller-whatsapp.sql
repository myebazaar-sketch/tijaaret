-- ===========================================================================
--  Tijaaret — Seller WhatsApp number (free click-to-chat order messages)
-- ===========================================================================
--  HOW TO RUN
--    Supabase Dashboard -> SQL Editor -> New query -> paste -> Run.
--    Safe to re-run (IF NOT EXISTS / DROP … IF EXISTS guards).
--
--  WHAT IT DOES
--    Sellers can save a WhatsApp number in Store settings. Order pages then
--    show a "Send order on WhatsApp" button (wa.me link with the order details
--    pre-filled) — no paid WhatsApp API required.
--
--  PRIVACY
--    The number is intentionally NOT granted to the anon role. Only signed-in
--    buyers see the seller's number on their own order pages (through RLS).
-- ===========================================================================

begin;

alter table public.sellers
  add column if not exists whatsapp_number text;

do $$
begin
  alter table public.sellers
    add constraint sellers_whatsapp_number_length
    check (whatsapp_number is null or char_length(whatsapp_number) between 10 and 20);
exception when duplicate_object then null;
end $$;

commit;

notify pgrst, 'reload schema';

-- ---------------------------------------------------------------------------
-- Verify (optional, run after the commit)
-- ---------------------------------------------------------------------------
-- select store_name, whatsapp_number from public.sellers limit 10;
