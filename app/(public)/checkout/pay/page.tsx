import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { requireUser } from '@/lib/auth/session';
import { createSupabaseServerClient } from '@/lib/supabaseServer';
import { getBuyerOrder, type BuyerOrderDetail } from '@/lib/queries/orders';
import { UpiPaymentBox } from '@/components/checkout/UpiPaymentBox';
import { noIndexMetadata } from '@/lib/seo';
import { formatPrice } from '@/lib/utils';
import { paymentStatusLabel } from '@/lib/order-flow';
import type { PaymentStatus } from '@/lib/types';

export const metadata: Metadata = noIndexMetadata(
  'Complete payment',
  'Pay each store directly via UPI to confirm your order.',
  '/checkout/pay',
);

export const dynamic = 'force-dynamic';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

interface PageProps {
  searchParams: Promise<{ orders?: string }>;
}

/** True while this UPI order still needs the buyer to pay / resubmit a UTR. */
function needsUpiAction(order: BuyerOrderDetail): boolean {
  return (
    order.payment_method === 'upi' &&
    (order.payment_status === 'unpaid' || order.payment_status === 'rejected')
  );
}

export default async function CheckoutPayPage({ searchParams }: PageProps) {
  const { orders } = await searchParams;
  await requireUser('/orders');

  const ids = [
    ...new Set(
      (orders ?? '')
        .split(',')
        .map((value) => value.trim())
        .filter((value) => UUID.test(value)),
    ),
  ].slice(0, 10);

  if (ids.length === 0) redirect('/orders');

  const db = await createSupabaseServerClient();
  // RLS limits every lookup to the signed-in buyer's own orders.
  const loaded = await Promise.all(ids.map((id) => getBuyerOrder(db, id)));
  const placed = loaded.filter((order): order is BuyerOrderDetail => Boolean(order));

  if (placed.length === 0) redirect('/orders');

  const upiOrders = placed
    .filter((order) => order.payment_method === 'upi')
    .sort((a, b) => Number(needsUpiAction(b)) - Number(needsUpiAction(a)));
  const codOrders = placed.filter((order) => order.payment_method !== 'upi');
  const pending = placed.filter(needsUpiAction);

  // Nothing left to pay (e.g. buyer returned after submitting) — confirmation.
  if (pending.length === 0) {
    redirect(`/checkout/success?orders=${placed.map((order) => order.id).join(',')}`);
  }

  const totalPayable = placed.reduce((sum, order) => sum + Number(order.total), 0);
  const pendingTotal = pending.reduce((sum, order) => sum + Number(order.total), 0);

  return (
    <div className="container-page max-w-5xl py-8 sm:py-12">
      {/* --------------------------- Progress steps -------------------------- */}
      <ol className="flex flex-wrap items-center gap-2 text-xs font-semibold">
        <li className="flex items-center gap-1.5 text-brand-700">
          <span className="grid h-5 w-5 place-items-center rounded-full bg-brand-600 text-[10px] text-white">
            ✓
          </span>
          Cart &amp; address
        </li>
        <li aria-hidden className="text-stone-300">
          /
        </li>
        <li className="flex items-center gap-1.5 text-ink">
          <span className="grid h-5 w-5 place-items-center rounded-full bg-ink text-[10px] text-white">
            2
          </span>
          Payment
        </li>
        <li aria-hidden className="text-stone-300">
          /
        </li>
        <li className="flex items-center gap-1.5 text-ink-mute">
          <span className="grid h-5 w-5 place-items-center rounded-full border border-stone-300 text-[10px]">
            3
          </span>
          Confirmation
        </li>
      </ol>

      <div className="mt-4 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-ink sm:text-3xl">
            Complete your payment
          </h1>
          <p className="mt-1 max-w-2xl text-sm leading-relaxed text-ink-mute">
            Pay the store directly by UPI using the QR or UPI ID below, then submit the payment
            reference so the store can verify it and confirm your order.
          </p>
        </div>
        <span className="inline-flex items-center gap-1.5 rounded-full border border-brand-200 bg-brand-50 px-3 py-1 text-[11px] font-semibold text-brand-800">
          🔒 Secure direct payment
        </span>
      </div>

      {upiOrders.length > 1 && (
        <p className="mt-5 rounded-xl border border-gold-200 bg-gold-50 px-4 py-3 text-xs leading-relaxed text-gold-900">
          Your cart has items from <strong>{upiOrders.length} stores</strong>. Each store receives
          its own UPI payment — please complete all {upiOrders.length} payments to confirm the
          whole order.
        </p>
      )}

      <div className="mt-6 grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
        {/* ----------------------- Payment cards ----------------------- */}
        <div className="space-y-4">
          {upiOrders.map((order) => (
            <UpiPaymentBox
              key={order.id}
              orderId={order.id}
              amount={order.total}
              upiId={order.seller_upi_id}
              payeeName={order.seller_upi_name ?? order.seller?.store_name ?? null}
              storeName={order.seller?.store_name ?? null}
              status={order.payment_status ?? 'unpaid'}
              utr={order.payment_utr}
              submittedAt={order.payment_submitted_at}
              verifiedAt={order.payment_verified_at}
              note={order.payment_note}
            />
          ))}

          {codOrders.map((order) => (
            <section
              key={order.id}
              className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-stone-200 bg-white px-5 py-4 shadow-sm"
            >
              <div>
                <p className="text-sm font-bold text-ink">
                  {order.seller?.store_name ?? 'Store'} · Cash on Delivery
                </p>
                <p className="mt-0.5 text-xs text-ink-mute">
                  Pay this amount when your order arrives. No UPI payment is needed.
                </p>
              </div>
              <p className="text-lg font-extrabold text-ink">{formatPrice(order.total)}</p>
            </section>
          ))}

          <p className="rounded-xl bg-stone-50 px-4 py-3 text-[11px] leading-relaxed text-ink-mute">
            Once you submit the UPI reference for every store, your order is confirmed and you
            will see the confirmation page. You can also resume this payment later from{' '}
            <Link href="/orders" className="font-semibold text-brand-700 hover:underline">
              Your orders
            </Link>
            .
          </p>
        </div>

        {/* ------------------------- Order summary ------------------------- */}
        <aside className="lg:sticky lg:top-24">
          <section className="overflow-hidden rounded-2xl border border-stone-200 bg-white shadow-sm">
            <header className="border-b border-stone-200 bg-stone-50 px-5 py-3">
              <h2 className="text-sm font-bold text-ink">Order summary</h2>
              <p className="text-[11px] text-ink-mute">
                {placed.length} store order{placed.length === 1 ? '' : 's'}
              </p>
            </header>

            <ul className="divide-y divide-stone-100">
              {placed.map((order) => {
                const store = order.seller?.store_name ?? 'Store';
                const status = order.payment_status as PaymentStatus | undefined;

                return (
                  <li key={order.id} className="px-5 py-3">
                    <div className="flex items-baseline justify-between gap-3">
                      <span className="min-w-0 truncate text-sm font-semibold text-ink">
                        {store}
                      </span>
                      <span className="shrink-0 text-sm font-bold text-ink">
                        {formatPrice(order.total)}
                      </span>
                    </div>
                    <p className="mt-0.5 flex items-center justify-between gap-2 text-[11px] text-ink-mute">
                      <span className="font-mono">#{order.id.slice(0, 8)}</span>
                      <span>
                        {order.payment_method === 'upi'
                          ? paymentStatusLabel(status)
                          : 'Cash on Delivery'}
                      </span>
                    </p>
                  </li>
                );
              })}
            </ul>

            <div className="border-t border-stone-200 px-5 py-4">
              <div className="flex items-center justify-between gap-3">
                <span className="text-sm font-semibold text-ink">Amount to pay now</span>
                <span className="text-lg font-extrabold text-ink">
                  {formatPrice(pendingTotal)}
                </span>
              </div>
              <p className="mt-1 text-[11px] leading-relaxed text-ink-mute">
                Order total {formatPrice(totalPayable)}
                {codOrders.length > 0 ? ' — COD portion is paid on delivery.' : '.'}
              </p>
            </div>
          </section>

          <p className="mt-3 px-1 text-[11px] leading-relaxed text-ink-mute">
            Payments go directly to each seller&apos;s UPI account. Tijaaret never holds your money
            and cannot see your bank details.
          </p>

          <p className="mt-3 px-1 text-[11px] leading-relaxed text-ink-mute">
            Already paid but left this page? Open{' '}
            <Link href="/orders" className="font-semibold text-brand-700 hover:underline">
              your orders
            </Link>{' '}
            to submit or check the payment reference.
          </p>
        </aside>
      </div>
    </div>
  );
}
