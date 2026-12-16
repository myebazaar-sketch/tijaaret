import type { Metadata } from 'next';
import Image from 'next/image';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { requireSeller } from '@/lib/auth/session';
import { createSupabaseServerClient } from '@/lib/supabaseServer';
import { getSellerOrder } from '@/lib/queries/seller-dashboard';
import { formatPrice, primaryImage } from '@/lib/utils';
import { noIndexMetadata } from '@/lib/seo';
import { OrderFulfilmentActions } from '@/components/seller/OrderFulfilmentActions';
import { OrderProgress } from '@/components/seller/OrderProgress';
import { OrderTrackingForm } from '@/components/seller/OrderTrackingForm';
import { PaymentVerificationBox } from '@/components/seller/PaymentVerificationBox';
import { WhatsAppButton } from '@/components/share/WhatsAppButton';
import { isUpiPaymentPending, statusLabelFor } from '@/lib/order-flow';
import { orderReference } from '@/lib/whatsapp';
import type { DeliveryMethod, OrderStatus } from '@/lib/types';

export const metadata: Metadata = noIndexMetadata(
  'Order details',
  'Pack and complete this order.',
  '/seller/dashboard/orders',
);

export const dynamic = 'force-dynamic';

interface PageProps {
  params: Promise<{ id: string }>;
}

const METHOD_LABEL: Record<DeliveryMethod, string> = {
  pickup: 'Pickup from shop',
  local_delivery: 'Seller delivery in city',
  standard: 'Standard shipping',
};

export default async function SellerOrderDetailPage({ params }: PageProps) {
  const { id } = await params;
  const { seller } = await requireSeller();

  const supabase = await createSupabaseServerClient();
  // Scoped by seller_id, and RLS enforces the same rule again.
  const order = await getSellerOrder(supabase, seller.id, id);
  if (!order) notFound();

  const status = order.status as OrderStatus;
  const method = order.delivery_method as DeliveryMethod | null;
  const deliveryCharge = Number(order.delivery_charge) || 0;
  const itemsSubtotal = Math.round((Number(order.total) - deliveryCharge) * 100) / 100;
  const itemCount = order.items.reduce((sum, item) => sum + item.qty, 0);

  const address = order.address;
  const buyerPhone = address?.phone ?? order.pickup_phone ?? null;
  const buyerWhatsappMessage = [
    `Hello ${address?.full_name ?? 'there'},`,
    `Update about your order ${orderReference(order.id)} from ${seller.store_name} on Tijaaret.`,
    `Status: ${statusLabelFor(status, method)}`,
    '',
    ...order.items.map((item) => `${item.qty} × ${item.product?.name ?? 'Item'}`),
    '',
    `Total: ${formatPrice(order.total)}`,
  ].join('\n');

  return (
    <div className="space-y-6">
      <nav aria-label="Breadcrumb" className="text-xs text-ink-mute">
        <ol className="flex items-center gap-2">
          <li>
            <Link href="/seller/dashboard/orders" className="hover:text-brand-700">
              Orders
            </Link>
          </li>
          <li aria-hidden>/</li>
          <li className="font-mono">#{order.id.slice(0, 8)}</li>
        </ol>
      </nav>

      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-2xl font-bold tracking-tight text-ink">
              Order #{order.id.slice(0, 8)}
            </h1>
            <span className="badge bg-brand-50 capitalize text-brand-800">
              {statusLabelFor(status, method)}
            </span>
          </div>
          <p className="mt-1 text-sm text-ink-mute">
            {new Date(order.created_at).toLocaleString('en-IN', {
              day: '2-digit',
              month: 'long',
              year: 'numeric',
              hour: '2-digit',
              minute: '2-digit',
            })}{' '}
            · {itemCount} item{itemCount === 1 ? '' : 's'} · {order.payment_method.toUpperCase()}
          </p>
        </div>
      </div>

      <section className="card p-4 sm:p-5">
        <OrderProgress status={status} deliveryMethod={method} />

        <div className="mt-4 border-t border-stone-200 pt-4">
          <OrderFulfilmentActions
            orderId={order.id}
            status={status}
            deliveryMethod={method}
            paymentPending={isUpiPaymentPending(order.payment_method, order.payment_status)}
            variant="panel"
          />
        </div>
      </section>

      <PaymentVerificationBox
        orderId={order.id}
        amount={order.total}
        paymentMethod={order.payment_method}
        paymentStatus={order.payment_status}
        upiId={order.seller_upi_id}
        utr={order.payment_utr}
        submittedAt={order.payment_submitted_at}
        verifiedAt={order.payment_verified_at}
        note={order.payment_note}
      />

      {/* ------------------------------- Items ------------------------------- */}
      <section className="card overflow-hidden">
        <h2 className="border-b border-stone-200 bg-stone-50 px-4 py-3 text-sm font-bold uppercase tracking-wide text-ink-mute">
          What the buyer ordered
        </h2>

        <ul className="divide-y divide-stone-100">
          {order.items.map((item) => {
            const image = item.product ? primaryImage(item.product.images) : null;

            return (
              <li key={item.id} className="flex items-start gap-4 p-4">
                <span className="relative grid h-16 w-16 shrink-0 place-items-center overflow-hidden rounded-lg border border-stone-200 bg-stone-50">
                  {image ? (
                    <Image src={image} alt="" fill sizes="64px" className="object-contain p-1" />
                  ) : (
                    <span className="text-xl text-stone-300" aria-hidden>
                      🛍️
                    </span>
                  )}
                </span>

                <div className="min-w-0 flex-1">
                  {item.product ? (
                    <Link
                      href={`/product/${item.product.slug}`}
                      className="line-clamp-2 text-sm font-semibold text-ink hover:text-brand-700"
                    >
                      {item.product.name}
                    </Link>
                  ) : (
                    <p className="text-sm font-semibold text-ink">Listing no longer available</p>
                  )}

                  <p className="mt-1 text-xs text-ink-mute">
                    Qty {item.qty} × {formatPrice(item.price)}
                  </p>
                </div>

                <p className="shrink-0 text-sm font-bold text-ink">
                  {formatPrice(Number(item.price) * item.qty)}
                </p>
              </li>
            );
          })}
        </ul>

        <dl className="space-y-2 border-t border-stone-200 px-4 py-3 text-sm">
          <div className="flex justify-between">
            <dt className="text-ink-soft">Items</dt>
            <dd className="text-ink">{formatPrice(itemsSubtotal)}</dd>
          </div>
          <div className="flex justify-between">
            <dt className="text-ink-soft">
              Delivery{method ? ` · ${METHOD_LABEL[method]}` : ''}
            </dt>
            <dd className="text-ink">
              {deliveryCharge > 0 ? (
                formatPrice(deliveryCharge)
              ) : (
                <span className="font-medium text-brand-700">FREE</span>
              )}
            </dd>
          </div>
          <div className="flex justify-between border-t border-stone-200 pt-2 text-base">
            <dt className="font-semibold text-ink">Buyer pays</dt>
            <dd className="font-bold text-ink">{formatPrice(order.total)}</dd>
          </div>
        </dl>
      </section>

      {/* --------------------------- Handover info --------------------------- */}
      <div className="grid gap-4 sm:grid-cols-2">
        <section className="card p-4">
          <h2 className="text-sm font-bold text-ink">
            {method === 'pickup'
              ? 'Buyer collects from your shop'
              : method === 'local_delivery'
                ? 'You deliver this order'
                : 'Ship this order'}
          </h2>

          <p className="mt-2 text-sm leading-relaxed text-ink-soft">
            {method === 'pickup' &&
              (order.pickup_address ??
                'Your pickup address was not saved when this order was placed. Contact the buyer to arrange collection.')}
            {method === 'local_delivery' &&
              `Deliver to ${address?.city ?? 'the buyer’s city'} within a day and call the buyer before you set out.`}
            {method === 'standard' &&
              'Hand the parcel to your courier and update the status here so the buyer can follow along.'}
            {!method && 'Delivery method was not recorded for this order.'}
          </p>

          <dl className="mt-3 space-y-1 text-sm">
            <div className="flex justify-between gap-3">
              <dt className="text-ink-mute">Buyer</dt>
              <dd className="min-w-0 truncate text-ink">{address?.full_name ?? '—'}</dd>
            </div>
            <div className="flex justify-between gap-3">
              <dt className="text-ink-mute">Phone</dt>
              <dd className="text-ink">
                {buyerPhone ? (
                  <a href={`tel:${buyerPhone}`} className="font-medium text-brand-700">
                    {buyerPhone}
                  </a>
                ) : (
                  '—'
                )}
              </dd>
            </div>
            {method === 'pickup' && (
              <div className="flex justify-between gap-3">
                <dt className="text-ink-mute">Counter check</dt>
                <dd className="font-mono text-ink">#{order.id.slice(0, 8)}</dd>
              </div>
            )}
            {(order.tracking_number || order.tracking_url) && (
              <div className="flex justify-between gap-3">
                <dt className="text-ink-mute">Tracking</dt>
                <dd className="min-w-0 truncate text-right text-ink">
                  {[order.tracking_courier, order.tracking_number].filter(Boolean).join(' · ') ||
                    'Link saved'}
                  {order.tracking_url && (
                    <>
                      {' · '}
                      <a
                        href={order.tracking_url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="font-medium text-brand-700 hover:underline"
                      >
                        Track ↗
                      </a>
                    </>
                  )}
                </dd>
              </div>
            )}
          </dl>
        </section>

        <section className="card p-4">
          <h2 className="text-sm font-bold text-ink">Buyer’s address</h2>

          {address && (address.line1 || address.city) ? (
            <address className="mt-2 space-y-0.5 text-sm not-italic leading-relaxed text-ink-soft">
              <p className="font-medium text-ink">{address.full_name}</p>
              {address.line1 && <p>{address.line1}</p>}
              {address.line2 && <p>{address.line2}</p>}
              <p>
                {[address.city, address.state, address.pincode].filter(Boolean).join(', ')}
              </p>
              {address.phone && <p className="text-ink-mute">{address.phone}</p>}
            </address>
          ) : (
            <p className="mt-2 text-sm text-ink-mute">No address was recorded.</p>
          )}

          <p className="mt-3 rounded-lg bg-stone-50 px-3 py-2 text-xs text-ink-mute">
            {order.payment_method === 'upi'
              ? 'Payment: UPI — verify the Direct UPI payment card above before confirming this order.'
              : 'Payment: COD — collect the amount on delivery.'}
          </p>

          {buyerPhone && (
            <div className="mt-4 border-t border-stone-200 pt-4">
              <p className="text-xs text-ink-mute">Send the order details to the buyer on WhatsApp:</p>
              <WhatsAppButton
                phone={buyerPhone}
                message={buyerWhatsappMessage}
                label="Message buyer on WhatsApp"
                className="mt-2 w-full sm:w-auto"
              />
            </div>
          )}
        </section>
      </div>

      {/* ------------------------- Courier tracking ------------------------- */}
      {status !== 'cancelled' && status !== 'refunded' && (
        <section className="card p-4">
          <h2 className="text-sm font-bold text-ink">Courier tracking</h2>
          <p className="mt-1 text-xs text-ink-mute">
            {order.tracking_number || order.tracking_url
              ? 'The buyer sees these details on their order page. Edit them any time.'
              : method === 'standard'
                ? 'No tracking number recorded yet. Add it so the buyer can follow the parcel.'
                : 'If you hand this parcel to a courier, record the AWB and link here so the buyer can follow it. Optional for pickup and your own deliveries.'}
          </p>

          <OrderTrackingForm
            orderId={order.id}
            courier={order.tracking_courier}
            number={order.tracking_number}
            url={order.tracking_url}
          />
        </section>
      )}
    </div>
  );
}
