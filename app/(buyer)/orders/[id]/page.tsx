import Link from 'next/link';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { requireUser } from '@/lib/auth/session';
import { createSupabaseServerClient } from '@/lib/supabaseServer';
import { getBuyerOrder, getReviewedProductIds } from '@/lib/queries/orders';
import { formatPrice, primaryImage } from '@/lib/utils';
import { noIndexMetadata } from '@/lib/seo';
import { ReviewForm } from '@/components/reviews/ReviewForm';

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

  return (
    <div className="container-page max-w-3xl py-12">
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
        <span className="badge capitalize bg-brand-50 text-brand-800">{order.status}</span>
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
                    <img src={image} alt="" className="h-full w-full object-cover" />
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
                      <p className="mb-2 text-xs font-semibold text-ink">Write a review</p>
                      <ReviewForm productId={productId} productName={item.product?.name ?? ''} />
                    </>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </section>

      <div className="mt-6 flex items-center justify-between border-t border-stone-200 pt-4">
        <span className="text-sm text-ink-mute">Order total</span>
        <span className="text-lg font-bold text-ink">{formatPrice(order.total)}</span>
      </div>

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
