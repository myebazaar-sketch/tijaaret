import type { Metadata } from 'next';
import Image from 'next/image';
import Link from 'next/link';
import { requireSeller } from '@/lib/auth/session';
import { createSupabaseServerClient } from '@/lib/supabaseServer';
import { listSellerOrders } from '@/lib/queries/seller-dashboard';
import { formatPrice, primaryImage } from '@/lib/utils';
import { noIndexMetadata } from '@/lib/seo';
import { EmptyState } from '@/components/ui/EmptyState';
import { OrderFulfilmentActions } from '@/components/seller/OrderFulfilmentActions';
import {
  isUpiPaymentPending,
  OPEN_ORDER_STATUSES,
  paymentStatusLabel,
  statusLabelFor,
} from '@/lib/order-flow';
import type { DeliveryMethod, OrderStatus } from '@/lib/types';

export const metadata: Metadata = noIndexMetadata(
  'Orders',
  'Pack, ship and complete the orders placed with your store.',
  '/seller/dashboard/orders',
);

export const dynamic = 'force-dynamic';

const STATUS_STYLES: Record<string, string> = {
  pending: 'bg-gold-50 text-gold-800',
  confirmed: 'bg-brand-50 text-brand-800',
  packed: 'bg-brand-50 text-brand-800',
  shipped: 'bg-brand-50 text-brand-800',
  delivered: 'bg-brand-100 text-brand-900',
  cancelled: 'bg-stone-100 text-stone-600',
  refunded: 'bg-red-50 text-red-700',
};

const DELIVERY_LABELS: Record<string, string> = {
  pickup: 'PICKUP',
  local_delivery: 'LOCAL DELIVERY',
  standard: 'STANDARD',
};

const DELIVERY_STYLES: Record<string, string> = {
  pickup: 'bg-gold-100 text-gold-800',
  local_delivery: 'bg-brand-50 text-brand-800',
  standard: 'bg-stone-100 text-stone-600',
};

const TABS = [
  { key: 'open', label: 'Needs action' },
  { key: 'all', label: 'All orders' },
  { key: 'delivered', label: 'Delivered' },
  { key: 'cancelled', label: 'Cancelled' },
] as const;

type TabKey = (typeof TABS)[number]['key'];

interface PageProps {
  searchParams: Promise<{ tab?: string }>;
}

export default async function SellerOrdersPage({ searchParams }: PageProps) {
  const { tab: rawTab } = await searchParams;
  const tab: TabKey = TABS.some((entry) => entry.key === rawTab) ? (rawTab as TabKey) : 'open';

  const { seller } = await requireSeller();
  const supabase = await createSupabaseServerClient();
  const orders = await listSellerOrders(supabase, seller.id);

  const counts = {
    open: orders.filter((order) => OPEN_ORDER_STATUSES.includes(order.status as OrderStatus)).length,
    all: orders.length,
    delivered: orders.filter((order) => order.status === 'delivered').length,
    cancelled: orders.filter(
      (order) => order.status === 'cancelled' || order.status === 'refunded',
    ).length,
  };

  const visible = orders.filter((order) => {
    const status = order.status as OrderStatus;
    if (tab === 'open') return OPEN_ORDER_STATUSES.includes(status);
    if (tab === 'delivered') return status === 'delivered';
    if (tab === 'cancelled') return status === 'cancelled' || status === 'refunded';
    return true;
  });

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-ink">Orders</h1>
        <p className="mt-1 text-sm text-ink-mute">
          {counts.open > 0
            ? `${counts.open} order${counts.open === 1 ? '' : 's'} waiting on you at ${seller.store_name}.`
            : `Nothing waiting on you right now at ${seller.store_name}.`}
        </p>
      </div>

      {/* ------------------------------ Tabs ------------------------------ */}
      <nav className="flex flex-wrap gap-2" aria-label="Filter orders">
        {TABS.map((entry) => {
          const active = entry.key === tab;

          return (
            <Link
              key={entry.key}
              href={`/seller/dashboard/orders?tab=${entry.key}`}
              aria-current={active ? 'page' : undefined}
              className={`rounded-lg border px-3 py-1.5 text-xs font-semibold transition ${
                active
                  ? 'border-brand-600 bg-brand-600 text-white'
                  : 'border-stone-300 bg-white text-ink-soft hover:border-brand-300'
              }`}
            >
              {entry.label}
              <span className={`ml-2 ${active ? 'text-white/80' : 'text-ink-mute'}`}>
                {counts[entry.key]}
              </span>
            </Link>
          );
        })}
      </nav>

      {visible.length === 0 ? (
        <EmptyState
          title={tab === 'open' ? 'Nothing to fulfil' : 'No orders here yet'}
          description={
            tab === 'open'
              ? 'New orders land here the moment a buyer checks out from your store.'
              : 'Orders appear here as soon as a buyer checks out from your store.'
          }
        />
      ) : (
        <div className="space-y-3">
          {visible.map((order) => {
            const status = order.status as OrderStatus;
            const method = order.delivery_method as DeliveryMethod | null;
            const thumbs = order.items
              .map((item) => (item.product ? primaryImage(item.product.images) : null))
              .filter((value): value is string => Boolean(value))
              .slice(0, 3);
            const extraPhotos = Math.max(0, order.items.length - thumbs.length);
            const itemNames = order.items
              .map((item) => `${item.qty} × ${item.product?.name ?? 'Removed listing'}`)
              .join(', ');
            const itemCount = order.items.reduce((sum, item) => sum + item.qty, 0);
            const buyerPhone = order.address?.phone ?? order.pickup_phone ?? null;

            return (
              <article key={order.id} className="card p-4 sm:p-5">
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div className="flex min-w-0 flex-1 items-start gap-4">
                    {/* Product photos — what was actually sold */}
                    <div className="hidden shrink-0 items-center sm:flex">
                      {thumbs.length === 0 ? (
                        <span className="grid h-14 w-14 place-items-center rounded-lg bg-stone-100 text-lg text-stone-400">
                          🛍️
                        </span>
                      ) : (
                        <div className="flex -space-x-3">
                          {thumbs.map((src, index) => (
                            <span
                              key={`${order.id}-${index}`}
                              className="relative h-14 w-14 overflow-hidden rounded-lg border-2 border-white bg-stone-100 shadow-sm"
                            >
                              <Image src={src} alt="" fill sizes="56px" className="object-contain p-1" />
                            </span>
                          ))}
                          {extraPhotos > 0 && (
                            <span className="relative grid h-14 w-14 place-items-center rounded-lg border-2 border-white bg-stone-200 text-xs font-bold text-ink-soft shadow-sm">
                              +{extraPhotos}
                            </span>
                          )}
                        </div>
                      )}
                    </div>

                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <Link
                          href={`/seller/dashboard/orders/${order.id}`}
                          className="font-mono text-sm font-semibold text-ink hover:text-brand-700"
                        >
                          #{order.id.slice(0, 8)}
                        </Link>
                        <span
                          className={`badge ${STATUS_STYLES[order.status] ?? 'bg-stone-100 text-stone-600'}`}
                        >
                          {statusLabelFor(status, method)}
                        </span>
                        {method && (
                          <span
                            className={`badge ${DELIVERY_STYLES[method] ?? 'bg-stone-100 text-stone-600'}`}
                          >
                            {DELIVERY_LABELS[method] ?? method}
                          </span>
                        )}
                        {order.payment_method === 'upi' && (
                          <span
                            className={`badge ${
                              order.payment_status === 'paid'
                                ? 'bg-brand-50 text-brand-800'
                                : order.payment_status === 'rejected'
                                  ? 'bg-red-50 text-red-700'
                                  : 'bg-gold-50 text-gold-800'
                            }`}
                          >
                            {paymentStatusLabel(order.payment_status)}
                          </span>
                        )}
                      </div>

                      <p className="mt-1 text-xs text-ink-mute">
                        {new Date(order.created_at).toLocaleDateString('en-IN', {
                          day: '2-digit',
                          month: 'short',
                          year: 'numeric',
                        })}{' '}
                        · {itemCount} item{itemCount === 1 ? '' : 's'} ·{' '}
                        {order.payment_method.toUpperCase()}
                      </p>

                      <p className="mt-1.5 line-clamp-2 text-sm text-ink-soft">{itemNames}</p>

                      <p className="mt-1 text-xs text-ink-mute">
                        {order.address?.full_name ?? 'Buyer'}
                        {order.address?.city ? ` · ${order.address.city}` : ''}
                        {buyerPhone ? ` · ${buyerPhone}` : ''}
                      </p>

                      {order.tracking_number && (
                        <p className="mt-1 text-xs font-medium text-brand-800">
                          {[order.tracking_courier, order.tracking_number]
                            .filter(Boolean)
                            .join(' · ')}
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="flex shrink-0 flex-col items-end gap-2">
                    <p className="text-base font-bold text-ink">{formatPrice(order.total)}</p>

                    <OrderFulfilmentActions
                      orderId={order.id}
                      status={status}
                      deliveryMethod={method}
                      paymentPending={isUpiPaymentPending(
                        order.payment_method,
                        order.payment_status,
                      )}
                    />

                    <Link
                      href={`/seller/dashboard/orders/${order.id}`}
                      className="text-xs font-semibold text-brand-700 hover:underline"
                    >
                      View details →
                    </Link>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      <p className="text-xs text-ink-mute">
        Confirming an order tells the buyer it is accepted. Delivered is the last step — it also
        unlocks the payout for that order.
      </p>
    </div>
  );
}
