import type { Metadata } from 'next';
import { requireAdmin } from '@/lib/auth/session';
import { createSupabaseServerClient } from '@/lib/supabaseServer';
import { listAllOrders } from '@/lib/queries/admin';
import { formatPrice } from '@/lib/utils';
import { noIndexMetadata } from '@/lib/seo';
import { OrderStatusControl } from '@/components/admin/OrderStatusControl';

export const metadata: Metadata = noIndexMetadata(
  'Orders',
  'All marketplace orders.',
  '/admin/orders',
);

export const dynamic = 'force-dynamic';

export default async function AdminOrdersPage() {
  await requireAdmin();

  const db = await createSupabaseServerClient();
  const orders = await listAllOrders(db);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-ink">Orders</h1>
        <p className="mt-1 text-sm text-ink-mute">
          {orders.length} {orders.length === 1 ? 'order' : 'orders'} · moving an order to{' '}
          <strong className="text-ink">Delivered</strong> is what credits the seller&apos;s earnings
          and payout balance.
        </p>
      </div>

      {orders.length === 0 ? (
        <p className="card px-4 py-10 text-center text-sm text-ink-mute">
          No orders yet.
        </p>
      ) : (
        <div className="card overflow-x-auto">
          <table className="w-full min-w-[880px] text-left text-sm">
            <thead className="border-b border-stone-200 bg-stone-50 text-xs uppercase tracking-wide text-ink-mute">
              <tr>
                <th scope="col" className="px-4 py-3 font-medium">
                  Order
                </th>
                <th scope="col" className="px-4 py-3 font-medium">
                  Buyer
                </th>
                <th scope="col" className="px-4 py-3 font-medium">
                  Seller
                </th>
                <th scope="col" className="px-4 py-3 font-medium">
                  Total
                </th>
                <th scope="col" className="px-4 py-3 font-medium">
                  Payment
                </th>
                <th scope="col" className="px-4 py-3 font-medium">
                  Status
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-100">
              {orders.map((order) => (
                <tr key={order.id}>
                  <td className="px-4 py-3">
                    <span className="font-mono text-xs text-ink-soft">
                      #{order.id.slice(0, 8)}
                    </span>
                    <span className="block text-xs text-ink-mute">
                      {new Date(order.created_at).toLocaleDateString('en-IN', {
                        day: '2-digit',
                        month: 'short',
                        year: 'numeric',
                      })}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-ink-soft">{order.buyer?.name ?? 'Buyer'}</td>
                  <td className="px-4 py-3 text-ink-soft">{order.seller?.store_name ?? '—'}</td>
                  <td className="px-4 py-3 font-medium text-ink">{formatPrice(order.total)}</td>
                  <td className="px-4 py-3 uppercase text-ink-mute">{order.payment_method}</td>
                  <td className="px-4 py-3">
                    <OrderStatusControl orderId={order.id} status={order.status} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
