import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { requireUser } from '@/lib/auth/session';
import { createSupabaseServerClient } from '@/lib/supabaseServer';
import { getBuyerOrder, type BuyerOrderDetail } from '@/lib/queries/orders';
import { DeliveryNotice } from '@/components/checkout/DeliveryNotice';
import { UpiPaymentBox } from '@/components/checkout/UpiPaymentBox';
import { WhatsAppButton } from '@/components/share/WhatsAppButton';
import { noIndexMetadata } from '@/lib/seo';
import { orderReference } from '@/lib/whatsapp';
import { formatPrice } from '@/lib/utils';

export const metadata: Metadata = noIndexMetadata(
  'Order placed',
  'Your order has been placed.',
  '/checkout/success',
);

export const dynamic = 'force-dynamic';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

interface PageProps {
  searchParams: Promise<{ orders?: string }>;
}

/**
 * URL: /checkout/success?orders=<id>,<id>
 *
 * Only reached after `placeOrder` succeeds; the ids come from its result. Every
 * order is re-read through RLS, so this page can never show someone else's order.
 */
export default async function CheckoutSuccessPage({ searchParams }: PageProps) {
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
  const loaded = await Promise.all(ids.map((id) => getBuyerOrder(db, id)));
  const placed = loaded.filter((order): order is BuyerOrderDetail => Boolean(order));

  if (placed.length === 0) redirect('/orders');

  // Payment-first flow: an unpaid/rejected UPI order must complete payment
  // before it can reach the confirmation page. (New UPI orders are only created
  // after payment, so this only catches orders from the earlier flow.)
  const unpaidUpi = placed.find(
    (order) =>
      order.payment_method === 'upi' &&
      order.payment_status !== 'submitted' &&
      order.payment_status !== 'paid',
  );
  if (unpaidUpi) {
    redirect(`/orders/${unpaidUpi.id}`);
  }

  const grandTotal = placed.reduce((sum, order) => sum + Number(order.total), 0);
  const singleOrder = placed.length === 1 ? placed[0] : null;
  const upiSubmittedTotal = placed
    .filter((order) => order.payment_method === 'upi' && order.payment_status === 'submitted')
    .reduce((sum, order) => sum + Number(order.total), 0);
  const upiPaidTotal = placed
    .filter((order) => order.payment_method === 'upi' && order.payment_status === 'paid')
    .reduce((sum, order) => sum + Number(order.total), 0);
  const codTotal = placed
    .filter((order) => order.payment_method !== 'upi')
    .reduce((sum, order) => sum + Number(order.total), 0);
  const hasUpi = placed.some((order) => order.payment_method === 'upi');

  return (
    <div className="container-page max-w-3xl py-12">
      <div className="text-center">
        <span
          className="mx-auto grid h-14 w-14 place-items-center rounded-full bg-brand-100 text-2xl text-brand-700"
          aria-hidden
        >
          ✓
        </span>
        <h1 className="mt-4 text-2xl font-bold tracking-tight text-ink">Order placed</h1>
        <p className="mt-1 text-sm font-medium text-brand-700">Niyat Saaf, Deal Laajawab</p>
        <p className="mt-2 text-sm text-ink-mute">
          {hasUpi
            ? 'Your UPI payment reference has been submitted. Each store verifies the payment and confirms its order.'
            : `${placed.length === 1 ? 'Your order is' : `Your ${placed.length} store orders are`} with the ${placed.length === 1 ? 'seller' : 'sellers'} now.`}{' '}
          Each store confirms and delivers separately.
        </p>
      </div>

      <div className="mt-8 space-y-4">
        {placed.map((order) => (
          <section key={order.id} className="card overflow-hidden">
            <header className="flex flex-wrap items-center justify-between gap-2 border-b border-stone-200 bg-stone-50 px-4 py-3">
              <div className="min-w-0">
                <p className="text-sm font-semibold text-ink">
                  {order.seller?.store_name ?? 'Store'}
                </p>
                <p className="font-mono text-xs text-ink-mute">Order #{order.id.slice(0, 8)}</p>
              </div>
              <p className="text-sm font-bold text-ink">{formatPrice(order.total)}</p>
            </header>

            <div className="p-4">
              <DeliveryNotice
                method={order.delivery_method}
                orderId={order.id}
                city={order.address?.city ?? null}
                pickupAddress={order.pickup_address}
                pickupPhone={order.pickup_phone}
                buyerPhone={order.address?.phone ?? null}
                deliveryCharge={order.delivery_charge}
              />

              <ul className="mt-3 space-y-1 text-sm text-ink-soft">
                {order.items.map((item) => (
                  <li key={item.id} className="flex items-baseline justify-between gap-3">
                    <span className="min-w-0 truncate">
                      {item.product?.name ?? 'Product'} × {item.qty}
                    </span>
                    <span className="shrink-0 text-ink">
                      {formatPrice(Number(item.price) * item.qty)}
                    </span>
                  </li>
                ))}
              </ul>

              {order.payment_method === 'upi' ? (
                <div className="mt-4">
                  <UpiPaymentBox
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
                </div>
              ) : (
                <p className="mt-3 text-xs text-ink-mute">
                  Payment: {order.payment_method.toUpperCase()} · Pay on delivery
                </p>
              )}

              {order.seller?.whatsapp_number && (
                <div className="mt-4 border-t border-stone-200 pt-3">
                  <WhatsAppButton
                    phone={order.seller.whatsapp_number}
                    message={[
                      `Hello ${order.seller.store_name},`,
                      `I have a question about my order ${orderReference(order.id)} on Tijaaret.`,
                      '',
                      ...order.items.map(
                        (item) => `${item.qty} × ${item.product?.name ?? 'Item'}`,
                      ),
                      '',
                      `Total: ${formatPrice(order.total)}`,
                    ].join('\n')}
                    label="Send order details on WhatsApp"
                    className="w-full sm:w-auto"
                  />
                </div>
              )}
            </div>
          </section>
        ))}
      </div>

      <div className="mt-6 space-y-2 border-t border-stone-200 pt-4">
        {upiSubmittedTotal > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-3">
            <span className="text-sm text-ink-mute">
              Paid via UPI · awaiting store verification
            </span>
            <span className="text-lg font-bold text-ink">{formatPrice(upiSubmittedTotal)}</span>
          </div>
        )}
        {upiPaidTotal > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-3">
            <span className="text-sm text-ink-mute">Paid via UPI</span>
            <span className="text-lg font-bold text-ink">{formatPrice(upiPaidTotal)}</span>
          </div>
        )}
        {codTotal > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-3">
            <span className="text-sm text-ink-mute">Pay on delivery</span>
            <span className="text-lg font-bold text-ink">{formatPrice(codTotal)}</span>
          </div>
        )}
        {upiSubmittedTotal === 0 && upiPaidTotal === 0 && codTotal === 0 && (
          <div className="flex flex-wrap items-center justify-between gap-3">
            <span className="text-sm text-ink-mute">Order total</span>
            <span className="text-lg font-bold text-ink">{formatPrice(grandTotal)}</span>
          </div>
        )}
      </div>

      <div className="mt-6 flex flex-wrap gap-3">
        <Link
          href={singleOrder ? `/orders/${singleOrder.id}` : '/orders'}
          className="btn-primary"
        >
          View order details
        </Link>
        <Link href="/search" className="btn-secondary">
          Continue shopping
        </Link>
      </div>

      <p className="mt-6 rounded-lg bg-stone-50 px-4 py-3 text-xs leading-relaxed text-ink-mute">
        Pickup orders can be collected once the seller marks them ready. Keep your order ID with you
        — the shop will check it before handing over the parcel.
      </p>
    </div>
  );
}
