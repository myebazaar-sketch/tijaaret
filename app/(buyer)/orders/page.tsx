import Link from 'next/link';
import type { Metadata } from 'next';
import { requireUser } from '@/lib/auth/session';
import { createSupabaseServerClient } from '@/lib/supabaseServer';
import { listBuyerOrders } from '@/lib/queries/orders';
import { formatPrice } from '@/lib/utils';
import { noIndexMetadata } from '@/lib/seo';
import { statusLabelFor } from '@/lib/order-flow';
import { EmptyState } from '@/components/ui/EmptyState';

export const metadata: Metadata = noIndexMetadata(
  'Your orders',
  'Track your orders and review delivered items.',
  '/orders',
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

export default async function BuyerOrdersPage() {
  const user = await requireUser('/orders');
  const db = await createSupabaseServerClient();
  const orders = await listBuyerOrders(db, user.id);

  return (
    <div className="container-page max-w-3xl py-12">
      <h1 className="text-2xl font-bold tracking-tight text-ink">Your orders</h1>
      <p className="mt-1 text-sm text-ink-mute">
        Reviews unlock as soon as an order is delivered.
      </p>

      <div className="mt-6">
        {orders.length === 0 ? (
          <EmptyState
            title="No orders yet"
            description="When you place an order it will appear here with its delivery status."
            action={{ href: '/search', label: 'Start shopping' }}
          />
        ) : (
          <ul className="space-y-3">
            {orders.map((order) => (
              <li key={order.id} className="card p-4">
                <Link href={`/orders/${order.id}`} className="flex flex-wrap items-center gap-3">
                  <span className="font-mono text-xs text-ink-mute">
                    #{order.id.slice(0, 8)}
                  </span>
                  <span className="text-sm font-medium text-ink">
                    {order.seller?.store_name ?? 'Store'}
                  </span>
                  <span
                    className={`badge capitalize ${
                      STATUS_STYLES[order.status] ?? 'bg-stone-100 text-stone-600'
                    }`}
                  >
                    {statusLabelFor(order.status, order.delivery_method)}
                  </span>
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
    </div>
  );
}
