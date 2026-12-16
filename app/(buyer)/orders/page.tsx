import Link from 'next/link';
import type { Metadata } from 'next';
import { requireUser } from '@/lib/auth/session';
import { createSupabaseServerClient } from '@/lib/supabaseServer';
import { listBuyerOrders } from '@/lib/queries/orders';
import { formatPrice } from '@/lib/utils';
import { noIndexMetadata } from '@/lib/seo';
import { OPEN_ORDER_STATUSES, paymentStatusLabel } from '@/lib/order-flow';
import { EmptyState } from '@/components/ui/EmptyState';
import { OrderStatusBadge } from '@/components/account/OrderStatusBadge';

export const metadata: Metadata = noIndexMetadata(
  'Your orders',
  'Track your orders and review delivered items.',
  '/orders',
);

export const dynamic = 'force-dynamic';

const FILTERS = ['all', 'active', 'delivered', 'cancelled'] as const;
type Filter = (typeof FILTERS)[number];

const FILTER_LABELS: Record<Filter, string> = {
  all: 'All orders',
  active: 'In progress',
  delivered: 'Delivered',
  cancelled: 'Cancelled',
};

interface PageProps {
  searchParams: Promise<{ status?: string }>;
}

export default async function BuyerOrdersPage({ searchParams }: PageProps) {
  const user = await requireUser('/orders');
  const params = await searchParams;

  const filter: Filter = FILTERS.includes(params.status as Filter)
    ? (params.status as Filter)
    : 'all';

  const db = await createSupabaseServerClient();
  const orders = await listBuyerOrders(db, user.id);

  const counts: Record<Filter, number> = {
    all: orders.length,
    active: orders.filter((order) => OPEN_ORDER_STATUSES.includes(order.status)).length,
    delivered: orders.filter((order) => order.status === 'delivered').length,
    cancelled: orders.filter(
      (order) => order.status === 'cancelled' || order.status === 'refunded',
    ).length,
  };

  const visible = orders.filter((order) => {
    if (filter === 'active') return OPEN_ORDER_STATUSES.includes(order.status);
    if (filter === 'delivered') return order.status === 'delivered';
    if (filter === 'cancelled') return order.status === 'cancelled' || order.status === 'refunded';
    return true;
  });

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-ink">Your orders</h1>
        <p className="mt-1 text-sm text-ink-mute">
          Track delivery and review items once an order is delivered.
        </p>
      </div>

      <nav aria-label="Order filters" className="flex flex-wrap gap-2">
        {FILTERS.map((key) => {
          const active = filter === key;
          return (
            <Link
              key={key}
              href={key === 'all' ? '/orders' : `/orders?status=${key}`}
              aria-current={active ? 'page' : undefined}
              className={`inline-flex items-center gap-2 rounded-full px-3 py-1.5 text-xs font-semibold transition-colors ${
                active
                  ? 'bg-brand-600 text-white'
                  : 'border border-stone-300 bg-white text-ink-soft hover:bg-stone-50'
              }`}
            >
              {FILTER_LABELS[key]}
              <span
                className={`rounded-full px-1.5 text-[10px] ${
                  active ? 'bg-white/20' : 'bg-stone-100 text-ink-mute'
                }`}
              >
                {counts[key]}
              </span>
            </Link>
          );
        })}
      </nav>

      {orders.length === 0 ? (
        <EmptyState
          title="No orders yet"
          description="When you place an order it will appear here with its delivery status."
          action={{ href: '/search', label: 'Start shopping' }}
        />
      ) : visible.length === 0 ? (
        <EmptyState
          title={`No ${FILTER_LABELS[filter].toLowerCase()}`}
          description="Try another filter to see your other orders."
          action={{ href: '/orders', label: 'Show all orders' }}
        />
      ) : (
        <ul className="space-y-3">
          {visible.map((order) => (
            <li key={order.id} className="card p-4">
              <Link href={`/orders/${order.id}`} className="flex flex-wrap items-center gap-3">
                <span className="font-mono text-xs text-ink-mute">#{order.id.slice(0, 8)}</span>
                <span className="text-sm font-medium text-ink">
                  {order.seller?.store_name ?? 'Store'}
                </span>
                <OrderStatusBadge status={order.status} method={order.delivery_method} />
                {order.payment_method === 'upi' && order.payment_status !== 'paid' && (
                  <span
                    className={`badge ${
                      order.payment_status === 'submitted'
                        ? 'bg-gold-100 text-gold-900'
                        : order.payment_status === 'rejected'
                          ? 'bg-red-50 text-red-700'
                          : 'bg-gold-50 text-gold-800'
                    }`}
                  >
                    {paymentStatusLabel(order.payment_status)}
                  </span>
                )}
                <span className="ml-auto text-sm font-semibold text-ink">
                  {formatPrice(order.total)}
                </span>
              </Link>
              <p className="mt-1 text-xs text-ink-mute">
                {new Date(order.created_at).toLocaleDateString('en-IN', {
                  day: '2-digit',
                  month: 'short',
                  year: 'numeric',
                })}
                {' · '}
                {order.order_items?.[0]?.count ?? 0} item
                {(order.order_items?.[0]?.count ?? 0) === 1 ? '' : 's'}
              </p>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

