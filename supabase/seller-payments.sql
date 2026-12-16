-- ===========================================================================
--  Tijaaret — Direct seller UPI payments
-- ===========================================================================
--  HOW TO RUN
--    Supabase Dashboard -> SQL Editor -> New query -> paste -> Run.
--    Safe to re-run (IF NOT EXISTS / DROP … IF EXISTS guards).
--
--  WHAT IT DOES
--    Each approved store can publish its own UPI ID (and switch direct UPI on
--    or off) from /seller/dashboard/settings. Orders already exist per seller,
--    so a multi-seller cart becomes one order per store and the buyer pays each
--    store directly on its own UPI ID / QR. Every order therefore carries its
--    own payment state.
--
--      sellers.upi_id             -> the store's own UPI ID (e.g. name@bank)
--      sellers.accept_upi         -> opt-in flag for direct UPI
--      orders.payment_status      -> unpaid | submitted | paid | rejected
--      orders.seller_upi_id       -> UPI ID snapshotted when the order was placed
--      orders.seller_upi_name     -> payee name snapshot (store name)
--      orders.payment_utr         -> buyer-entered UPI reference / UTR
--      orders.payment_submitted_at
--      orders.payment_verified_at
--      orders.payment_note        -> seller's verification note (e.g. rejection reason)
--
--  PAYMENT-FIRST ORDERING
--    A UPI checkout creates a row in `payment_drafts` (one per store), not an
--    order. The payment page shows the QR for that draft. Only when the buyer
--    submits the UTR does the app create the real `orders` row (id = draft id)
--    and send the "order placed" emails. Drafts are readable by their buyer but
--    can be written only by the server (service role), so buyers cannot forge
--    an amount or payload.
--
--  SECURITY
--    * A buyer may only move an UPI order unpaid/rejected -> submitted and set
--      the UTR. They can never mark their own order paid.
--    * A seller may verify their own order (paid / rejected) only for a UPI
--      order, and cannot rewrite the buyer's UTR or any money/snapshot fields.
--    * New orders are forced to payment_status = 'unpaid' on insert.
--    * Order status is blocked from moving to confirmed/packed/shipped/delivered
--      in the app until payment_status = 'paid' for UPI orders.
--
--  PRIVACY
--    sellers.upi_id / accept_upi are NOT granted to the anon role (see the
--    explicit column grant in schema.sql). Signed-in buyers read them through
--    the server action / order snapshot, never from a public page.
-- ===========================================================================

begin;

alter table public.sellers
  add column if not exists upi_id     text,
  add column if not exists accept_upi boolean not null default false;

alter table public.orders
  add column if not exists payment_status       text not null default 'unpaid',
  add column if not exists seller_upi_id        text,
  add column if not exists seller_upi_name      text,
  add column if not exists payment_utr          text,
  add column if not exists payment_submitted_at timestamptz,
  add column if not exists payment_verified_at  timestamptz,
  add column if not exists payment_note         text;

-- A UPI checkout is held here until the buyer actually pays. The real orders
-- row is created only when the buyer submits the UTR, so no "order placed"
-- email is sent and no seller sees an order before payment.
create table if not exists public.payment_drafts (
  id                   uuid primary key default gen_random_uuid(),
  buyer_id             uuid not null references public.profiles (id) on delete cascade,
  seller_id            uuid not null references public.sellers (id) on delete restrict,
  store_name           text not null,
  upi_id               text not null,
  upi_name             text not null,
  amount               numeric(10,2) not null
                       constraint payment_drafts_amount_check check (amount >= 0),
  payload              jsonb not null default '{}'::jsonb,
  status               text not null default 'pending'
                       constraint payment_drafts_status_check
                       check (status in ('pending', 'submitted')),
  payment_utr          text,
  payment_submitted_at timestamptz,
  order_id             uuid references public.orders (id) on delete set null,
  created_at           timestamptz not null default now(),
  updated_at           timestamptz not null default now(),
  constraint payment_drafts_utr_length
    check (payment_utr is null or char_length(payment_utr) between 6 and 64)
);

create index if not exists payment_drafts_buyer_idx
  on public.payment_drafts (buyer_id, created_at desc);

drop trigger if exists payment_drafts_set_updated_at on public.payment_drafts;
create trigger payment_drafts_set_updated_at before update on public.payment_drafts
  for each row execute function public.set_updated_at();

alter table public.payment_drafts enable row level security;

-- Buyers may read their own drafts (the payment page does). Writes happen only
-- through server actions using the service-role client, so a buyer can never
-- invent a draft with a fake amount or payload.
-- Also: the real order id equals the draft id, which makes payment submission
-- idempotent even if the buyer double-clicks.
drop policy if exists payment_drafts_select_own on public.payment_drafts;
create policy payment_drafts_select_own
  on public.payment_drafts for select to authenticated
  using (buyer_id = auth.uid());

grant select on public.payment_drafts to authenticated;
grant select, insert, update, delete on public.payment_drafts to service_role;

do $$
begin
  alter table public.orders
    add constraint orders_payment_status_check
    check (payment_status in ('unpaid', 'submitted', 'paid', 'rejected'));
exception when duplicate_object then null;
end $$;

do $$
begin
  alter table public.sellers
    add constraint sellers_upi_id_length
    check (upi_id is null or char_length(upi_id) between 3 and 100);
exception when duplicate_object then null;
end $$;

do $$
begin
  alter table public.orders
    add constraint orders_payment_utr_length
    check (payment_utr is null or char_length(payment_utr) between 6 and 64);
exception when duplicate_object then null;
end $$;

-- New orders can never arrive pre-marked as paid, even via a direct REST call.
create or replace function public.guard_order_payment_insert()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if public.is_privileged() then
    return new;
  end if;

  new.payment_status       := 'unpaid';
  new.payment_utr          := null;
  new.payment_submitted_at := null;
  new.payment_verified_at  := null;
  new.payment_note         := null;

  return new;
end;
$$;

drop trigger if exists orders_guard_payment_insert on public.orders;
create trigger orders_guard_payment_insert before insert on public.orders
  for each row execute function public.guard_order_payment_insert();

-- Field guard: money/snapshots are immutable; the buyer can submit a UTR and
-- the seller of that order can verify it. Everything else stays frozen.
create or replace function public.guard_order_fields()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  is_seller boolean := coalesce(old.seller_id = public.current_seller_id(), false);
  is_buyer  boolean := coalesce(old.buyer_id = auth.uid(), false);
begin
  if public.is_privileged() then
    return new;
  end if;

  -- Ownership, money and the checkout snapshot.
  new.buyer_id  := old.buyer_id;
  new.seller_id := old.seller_id;
  new.total     := old.total;
  new.address   := old.address;

  new.payment_method  := old.payment_method;
  new.delivery_method := old.delivery_method;
  new.delivery_charge := old.delivery_charge;
  new.pickup_address  := old.pickup_address;
  new.pickup_phone    := old.pickup_phone;

  new.seller_upi_id   := old.seller_upi_id;
  new.seller_upi_name := old.seller_upi_name;

  new.created_at := old.created_at;

  if is_seller and not is_buyer then
    -- Seller: may verify a UPI payment, never edit the buyer's UTR.
    new.payment_utr          := old.payment_utr;
    new.payment_submitted_at := old.payment_submitted_at;

    if old.payment_method <> 'upi' then
      new.payment_status      := old.payment_status;
      new.payment_verified_at := old.payment_verified_at;
    elsif new.payment_status is distinct from old.payment_status then
      if (new.payment_status = 'paid'
            and old.payment_status in ('unpaid', 'submitted', 'rejected'))
         or (new.payment_status = 'rejected'
            and old.payment_status in ('submitted', 'paid')) then
        new.payment_verified_at := coalesce(new.payment_verified_at, now());
      else
        new.payment_status      := old.payment_status;
        new.payment_verified_at := old.payment_verified_at;
      end if;
    end if;
  elsif is_buyer and not is_seller then
    -- Buyer: may submit a UTR for an unpaid/rejected UPI order only.
    if old.payment_method = 'upi'
       and old.payment_status in ('unpaid', 'rejected')
       and new.payment_status = 'submitted' then
      new.payment_submitted_at := now();
      new.payment_verified_at  := null;
      new.payment_note         := null;
    else
      new.payment_status       := old.payment_status;
      new.payment_utr          := old.payment_utr;
      new.payment_submitted_at := old.payment_submitted_at;
      new.payment_verified_at  := old.payment_verified_at;
      new.payment_note         := old.payment_note;
    end if;
  else
    -- Any other caller: freeze every payment field.
    new.payment_status       := old.payment_status;
    new.payment_utr          := old.payment_utr;
    new.payment_submitted_at := old.payment_submitted_at;
    new.payment_verified_at  := old.payment_verified_at;
    new.payment_note         := old.payment_note;
  end if;

  -- Only `status`, the verify fields above and `updated_at` may change.
  return new;
end;
$$;

drop trigger if exists orders_guard_fields on public.orders;
create trigger orders_guard_fields before update on public.orders
  for each row execute function public.guard_order_fields();

commit;

-- Ask PostgREST to pick up the new table/columns immediately.
notify pgrst, 'reload schema';

-- ---------------------------------------------------------------------------
-- Verify (optional, run after the commit)
-- ---------------------------------------------------------------------------
-- select id, payment_method, payment_status, seller_upi_id, payment_utr
--   from public.orders
--  order by created_at desc
--  limit 10;
--
-- select id, store_name, accept_upi, upi_id
--   from public.sellers
--  limit 10;
