import Link from 'next/link';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { requireUser } from '@/lib/auth/session';
import { createSupabaseServerClient } from '@/lib/supabaseServer';
import { getBuyerOrder, getReviewedProductIds } from '@/lib/queries/orders';
import { formatPrice, primaryImage } from '@/lib/utils';
import { noIndexMetadata } from '@/lib/seo';
import { statusLabelFor } from '@/lib/order-flow';
import { ReviewToggle } from '@/components/reviews/ReviewToggle';
import { DeliveryNotice } from '@/components/checkout/DeliveryNotice';
import { UpiPaymentBox } from '@/components/checkout/UpiPaymentBox';
import { WhatsAppButton } from '@/components/share/WhatsAppButton';
import { orderReference } from '@/lib/whatsapp';

export const metadata: Metadata = noIndexMetadata(
  'Order details',
  'Order status and item details.',
  '/orders',
);

export const dynamic = 'force-dynamic';

interface PageProps {
  params: Promise<{ id: string }>;
}

export default async function BuyerOrderDetailPage({ params }: PageProps) {
  const { id } = await params;
  const user = await requireUser(`/orders/${id}`);

  const db = await createSupabaseServerClient();
  // RLS limits this to the buyer's own orders.
  const order = await getBuyerOrder(db, id);
  if (!order) notFound();

  const reviewed = await getReviewedProductIds(db, user.id);
  const delivered = order.status === 'delivered';
  const sellerWhatsappMessage = [
    `Hello ${order.seller?.store_name ?? 'there'},`,
    `I have a question about my order ${orderReference(order.id)} on Tijaaret.`,
    '',
    ...order.items.map((item) => `${item.qty} × ${item.product?.name ?? 'Item'}`),
    '',
    `Total: ${formatPrice(order.total)}`,
    `Payment: ${order.payment_method === 'upi' ? 'UPI' : 'Cash on Delivery'}`,
  ].join('\n');

  return (
    <div className="max-w-3xl">
      <nav aria-label="Breadcrumb" className="text-xs text-ink-mute">
        <ol className="flex items-center gap-2">
          <li>
            <Link href="/orders" className="hover:text-brand-700">
              Your orders
            </Link>
          </li>
          <li aria-hidden>/</li>
          <li className="font-mono">#{order.id.slice(0, 8)}</li>
        </ol>
      </nav>

      <div className="mt-3 flex flex-wrap items-center gap-3">
        <h1 className="text-2xl font-bold tracking-tight text-ink">
          Order #{order.id.slice(0, 8)}
        </h1>
        <span className="badge capitalize bg-brand-50 text-brand-800">
          {statusLabelFor(order.status, order.delivery_method)}
        </span>
      </div>
      <p className="mt-1 text-sm text-ink-mute">
        {order.seller?.store_name ?? 'Store'} ·{' '}
        {new Date(order.created_at).toLocaleDateString('en-IN', {
          day: '2-digit',
          month: 'long',
          year: 'numeric',
        })}{' '}
        · {order.payment_method.toUpperCase()}
      </p>

      <section className="mt-6 card divide-y divide-stone-100">
        {order.items.map((item) => {
          const image = item.product ? primaryImage(item.product.images) : null;
          const productId = item.product?.id;

          return (
            <div key={item.id} className="p-4">
              <div className="flex items-center gap-3">
                <span className="relative grid h-14 w-14 shrink-0 place-items-center overflow-hidden rounded-lg border border-stone-200 bg-stone-50">
                  {image ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={image} alt="" className="h-full w-full object-contain p-1" />
                  ) : (
                    <span className="text-xs text-ink-mute">—</span>
                  )}
                </span>
                <div className="min-w-0 flex-1">
                  {item.product ? (
                    <Link
                      href={`/product/${item.product.slug}`}
                      className="block truncate text-sm font-medium text-ink hover:text-brand-700"
                    >
                      {item.product.name}
                    </Link>
                  ) : (
                    <span className="text-sm text-ink-soft">Product unavailable</span>
                  )}
                  <p className="text-xs text-ink-mute">
                    Qty {item.qty} · {formatPrice(item.price)} each
                  </p>
                </div>
                <span className="text-sm font-semibold text-ink">
                  {formatPrice(Number(item.price) * item.qty)}
                </span>
              </div>

              {delivered && productId && (
                <div className="mt-3 rounded-lg border border-stone-200 bg-stone-50 p-3">
                  {reviewed.has(productId) ? (
                    <p className="text-xs text-ink-mute">
                      You have already reviewed this product. Thank you.
                    </p>
                  ) : (
                    <>
                      <p className="mb-2 text-xs font-semibold text-ink">Your purchase is delivered</p>
                      <ReviewToggle
                        productId={productId}
                        productName={item.product?.name ?? ''}
                      />
                    </>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </section>

      <div className="mt-6 space-y-2 rounded-lg border border-stone-200 px-4 py-3 text-sm">
        <div className="flex justify-between">
          <span className="text-ink-mute">Items</span>
          <span className="text-ink">
            {formatPrice(Number(order.total) - (Number(order.delivery_charge) || 0))}
          </span>
        </div>
        <div className="flex justify-between">
          <span className="text-ink-mute">Delivery</span>
          <span className="text-ink">
            {Number(order.delivery_charge) > 0 ? (
              formatPrice(order.delivery_charge)
            ) : (
              <span className="font-medium text-brand-700">FREE</span>
            )}
          </span>
        </div>
        <div className="flex justify-between border-t border-stone-200 pt-2">
          <span className="font-semibold text-ink">Order total</span>
          <span className="text-lg font-bold text-ink">{formatPrice(order.total)}</span>
        </div>
      </div>

      {order.seller?.whatsapp_number && (
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-stone-200 bg-white px-4 py-3">
          <div>
            <p className="text-sm font-semibold text-ink">Questions about this order?</p>
            <p className="text-xs text-ink-mute">
              Message {order.seller.store_name} on WhatsApp — order details are pre-filled.
            </p>
          </div>
          <WhatsAppButton
            phone={order.seller.whatsapp_number}
            message={sellerWhatsappMessage}
            label="Message seller on WhatsApp"
            className="w-full sm:w-auto"
          />
        </div>
      )}

      {order.payment_method === 'upi' && (
        <div className="mt-6">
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
      )}

      <DeliveryNotice
        className="mt-6"
        method={order.delivery_method}
        orderId={order.id}
        city={order.address?.city ?? null}
        pickupAddress={order.pickup_address}
        pickupPhone={order.pickup_phone}
        buyerPhone={order.address?.phone ?? null}
        deliveryCharge={order.delivery_charge}
      />

      {order.tracking_number && (
        <section className="mt-4 card p-4">
          <h2 className="text-sm font-semibold text-ink">Courier tracking</h2>
          <dl className="mt-2 space-y-1 text-sm">
            {order.tracking_courier && (
              <div className="flex justify-between gap-3">
                <dt className="text-ink-mute">Courier</dt>
                <dd className="text-ink">{order.tracking_courier}</dd>
              </div>
            )}
            <div className="flex justify-between gap-3">
              <dt className="text-ink-mute">Tracking no.</dt>
              <dd className="font-mono text-ink">{order.tracking_number}</dd>
            </div>
          </dl>
          {order.tracking_url && (
            <a
              href={order.tracking_url}
              target="_blank"
              rel="noopener noreferrer"
              className="mt-2 inline-block text-sm font-semibold text-brand-700 hover:underline"
            >
              Track this parcel →
            </a>
          )}
        </section>
      )}

      {order.address && (
        <section className="mt-6 card p-4">
          <h2 className="text-sm font-semibold text-ink">Delivery address</h2>
          <address className="mt-2 text-sm not-italic leading-relaxed text-ink-soft">
            {[order.address.full_name, order.address.line1, order.address.line2, order.address.city, order.address.state, order.address.pincode]
              .filter(Boolean)
              .join(', ')}
          </address>
        </section>
      )}

      {!delivered && (
        <p className="mt-6 rounded-lg bg-stone-50 px-4 py-3 text-xs leading-relaxed text-ink-mute">
          The review form appears here once this order is marked delivered.
        </p>
      )}
    </div>
  );
}
