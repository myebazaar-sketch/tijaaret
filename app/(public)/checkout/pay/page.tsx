import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { requireUser } from '@/lib/auth/session';
import { createSupabaseServerClient } from '@/lib/supabaseServer';
import { getBuyerOrder, type BuyerOrderDetail } from '@/lib/queries/orders';
import { UpiPaymentBox } from '@/components/checkout/UpiPaymentBox';
import { noIndexMetadata } from '@/lib/seo';
import { formatPrice } from '@/lib/utils';

export const metadata: Metadata = noIndexMetadata(
  'Complete payment',
  'Pay each store directly via UPI to confirm your order.',
  '/checkout/pay',
);

export const dynamic = 'force-dynamic';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

interface PageProps {
  searchParams: Promise<{ drafts?: string; orders?: string }>;
}

interface PaymentDraftRow {
  id: string;
  buyer_id: string;
  seller_id: string;
  store_name: string;
  upi_id: string;
  upi_name: string;
  amount: number | string;
  status: string;
  payment_utr: string | null;
  payment_submitted_at: string | null;
  order_id: string | null;
  created_at: string;
}

function parseIds(value: string | undefined): string[] {
  return [
    ...new Set(
      (value ?? '')
        .split(',')
        .map((part) => part.trim())
        .filter((part) => UUID.test(part)),
    ),
  ].slice(0, 10);
}

export default async function CheckoutPayPage({ searchParams }: PageProps) {
  const { drafts: draftParam, orders: orderParam } = await searchParams;
  const user = await requireUser('/orders');

  const draftIds = parseIds(draftParam);
  const codIds = parseIds(orderParam);
  if (draftIds.length === 0 && codIds.length === 0) redirect('/orders');

  const db = await createSupabaseServerClient();

  // Payment drafts exist ONLY for UPI unplaced checkouts. RLS shows the
  // signed-in buyer their own drafts.
  let drafts: PaymentDraftRow[] = [];
  if (draftIds.length > 0) {
    const { data, error } = await db
      .from('payment_drafts')
      .select(
        'id, buyer_id, seller_id, store_name, upi_id, upi_name, amount, status, payment_utr, payment_submitted_at, order_id, created_at',
      )
      .in('id', draftIds)
      .order('created_at', { ascending: true });

    if (error) {
      if (error.code !== '42P01' && error.code !== '42703') {
        console.error('[checkout.pay] draft lookup failed:', error.message);
      }
    } else {
      drafts = ((data ?? []) as PaymentDraftRow[]).filter((row) => row.buyer_id === user.id);
    }
  }

  // COD orders from the same mixed cart were created at checkout.
  const loadedCod =
    codIds.length > 0 ? await Promise.all(codIds.map((id) => getBuyerOrder(db, id))) : [];
  const codOrders = loadedCod.filter((order): order is BuyerOrderDetail => Boolean(order));

  if (drafts.length === 0 && codOrders.length === 0) redirect('/orders');

  const pendingDrafts = drafts.filter((draft) => !draft.order_id);
  const submittedDrafts = drafts.filter((draft) => Boolean(draft.order_id));

  // Every UPI store has paid/submitted — now go to confirmation with real order ids.
  if (pendingDrafts.length === 0) {
    const allOrderIds = [
      ...codOrders.map((order) => order.id),
      ...submittedDrafts
        .map((draft) => draft.order_id)
        .filter((id): id is string => Boolean(id)),
    ];
    if (allOrderIds.length === 0) redirect('/orders');
    redirect(`/checkout/success?orders=${allOrderIds.join(',')}`);
  }

  const orderedDrafts = [...pendingDrafts, ...submittedDrafts];
  const totalPayable = [...drafts.map((draft) => Number(draft.amount)), ...codOrders.map((order) => Number(order.total))].reduce(
    (sum, amount) => sum + amount,
    0,
  );
  const pendingTotal = pendingDrafts.reduce((sum, draft) => sum + Number(draft.amount), 0);

  const summaryRows = [
    ...drafts.map((draft) => ({
      key: draft.id,
      store: draft.store_name,
      amount: Number(draft.amount),
      ref: (draft.order_id ?? draft.id).slice(0, 8),
      label: draft.order_id ? 'Payment submitted' : 'Payment pending',
    })),
    ...codOrders.map((order) => ({
      key: order.id,
      store: order.seller?.store_name ?? 'Store',
      amount: Number(order.total),
      ref: order.id.slice(0, 8),
      label: 'Cash on Delivery',
    })),
  ];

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

      {drafts.length > 1 && (
        <p className="mt-5 rounded-xl border border-gold-200 bg-gold-50 px-4 py-3 text-xs leading-relaxed text-gold-900">
          Your cart has items from <strong>{drafts.length} stores</strong>. Each store receives
          its own UPI payment — please complete all {drafts.length} payments to confirm the
          whole order.
        </p>
      )}

      <div className="mt-6 grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
        {/* ----------------------- Payment cards ----------------------- */}
        <div className="space-y-4">
          {orderedDrafts.map((draft) => {
            const submitted = Boolean(draft.order_id);
            return (
              <UpiPaymentBox
                key={draft.id}
                kind={submitted ? 'order' : 'draft'}
                orderId={submitted ? (draft.order_id as string) : draft.id}
                amount={draft.amount}
                upiId={draft.upi_id}
                payeeName={draft.upi_name}
                storeName={draft.store_name}
                status={submitted ? 'submitted' : 'unpaid'}
                utr={draft.payment_utr}
                submittedAt={draft.payment_submitted_at}
                verifiedAt={null}
                note={null}
              />
            );
          })}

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
                {summaryRows.length} store order{summaryRows.length === 1 ? '' : 's'}
              </p>
            </header>

            <ul className="divide-y divide-stone-100">
              {summaryRows.map((row) => (
                <li key={row.key} className="px-5 py-3">
                  <div className="flex items-baseline justify-between gap-3">
                    <span className="min-w-0 truncate text-sm font-semibold text-ink">
                      {row.store}
                    </span>
                    <span className="shrink-0 text-sm font-bold text-ink">
                      {formatPrice(row.amount)}
                    </span>
                  </div>
                  <p className="mt-0.5 flex items-center justify-between gap-2 text-[11px] text-ink-mute">
                    <span className="font-mono">#{row.ref}</span>
                    <span>{row.label}</span>
                  </p>
                </li>
              ))}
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
