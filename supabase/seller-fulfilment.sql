-- ===========================================================================
--  Tijaaret — Seller order fulfilment
-- ===========================================================================
--  HOW TO RUN
--    Supabase Dashboard -> SQL Editor -> New query -> paste -> Run.
--    Safe to re-run (IF NOT EXISTS / DROP … IF EXISTS guards).
--
--  WHAT IT DOES
--    1. Sellers can already UPDATE their own orders (policy
--       `orders_update_participants`), which is what lets them move an order
--       from pending -> confirmed -> packed -> shipped -> delivered.
--    2. This migration hardens that power: a seller may change the STATUS, but
--       never the money or the delivery snapshot. `guard_order_fields()` used to
--       lock only buyer_id / seller_id / total / address; it now also freezes
--       payment_method, delivery_method, delivery_charge, pickup_address,
--       pickup_phone and created_at for everyone who is not staff.
--    3. Adds an index for the seller's "orders that still need action" view.
--
--  WHY THE LOCK MATTERS
--    Without it a seller could rewrite delivery_charge on an order after the
--    buyer already paid, while `total` stayed frozen — the two would disagree.
-- ===========================================================================

begin;

create or replace function public.guard_order_fields()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if public.is_privileged() then
    return new;
  end if;

  -- Ownership and money.
  new.buyer_id  := old.buyer_id;
  new.seller_id := old.seller_id;
  new.total     := old.total;
  new.address   := old.address;

  -- The delivery snapshot taken at checkout.
  new.payment_method  := old.payment_method;
  new.delivery_method := old.delivery_method;
  new.delivery_charge := old.delivery_charge;
  new.pickup_address  := old.pickup_address;
  new.pickup_phone    := old.pickup_phone;

  new.created_at := old.created_at;

  -- Only `status` (and `updated_at`, set by its own trigger) may change.
  return new;
end;
$$;

drop trigger if exists orders_guard_fields on public.orders;
create trigger orders_guard_fields before update on public.orders
  for each row execute function public.guard_order_fields();

-- The seller dashboard filters "open" orders first.
create index if not exists orders_seller_status_idx
  on public.orders (seller_id, status, created_at desc);

commit;

-- ---------------------------------------------------------------------------
-- Verify (optional, run after the commit)
-- ---------------------------------------------------------------------------
-- select tgname from pg_trigger where tgrelid = 'public.orders'::regclass;
--   -> orders_guard_fields, orders_set_updated_at
--
-- -- A seller changing the status must succeed; changing the charge must not:
-- update public.orders set status = 'confirmed' where id = '<order-id>';
-- update public.orders set delivery_charge = 0 where id = '<order-id>';  -- ignored
