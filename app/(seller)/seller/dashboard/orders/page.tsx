import type { Metadata } from 'next';
import { requireSeller } from '@/lib/auth/session';
import { createSupabaseServerClient } from '@/lib/supabaseServer';
import { listSellerOrders } from '@/lib/queries/seller-dashboard';
import { formatPrice } from '@/lib/utils';
import { noIndexMetadata } from '@/lib/seo';
import { EmptyState } from '@/components/ui/EmptyState';

export const metadata: Metadata = noIndexMetadata(
  'Orders',
  'Orders placed with your store.',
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

export default async function SellerOrdersPage() {
  const { seller } = await requireSeller();
  const supabase = await createSupabaseServerClient();
  const orders = await listSellerOrders(supabase, seller.id);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-ink">Orders</h1>
        <p className="mt-1 text-sm text-ink-mute">
          {orders.length} {orders.length === 1 ? 'order' : 'orders'} for {seller.store_name}
        </p>
      </div>

      {orders.length === 0 ? (
        <EmptyState
          title="No orders yet"
          description="Orders appear here as soon as a buyer checks out from your store."
        />
      ) : (
        <div className="card overflow-x-auto">
          <table className="w-full min-w-[820px] text-left text-sm">
            <thead className="border-b border-stone-200 bg-stone-50 text-xs uppercase tracking-wide text-ink-mute">
              <tr>
                <th scope="col" className="px-4 py-3 font-medium">
                  Order
                </th>
                <th scope="col" className="px-4 py-3 font-medium">
                  Placed
                </th>
                <th scope="col" className="px-4 py-3 font-medium">
                  Items
                </th>
                <th scope="col" className="px-4 py-3 font-medium">
                  Delivery
                </th>
                <th scope="col" className="px-4 py-3 font-medium">
                  Payment
                </th>
                <th scope="col" className="px-4 py-3 font-medium">
                  Total
                </th>
                <th scope="col" className="px-4 py-3 font-medium">
                  Status
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-100">
              {orders.map((order) => {
                const buyerPhone =
                  typeof order.address?.phone === 'string' ? order.address.phone : null;
                const method = order.delivery_method;

                return (
                  <tr key={order.id}>
                    <td className="px-4 py-3 font-mono text-xs text-ink-soft">
                      #{order.id.slice(0, 8)}
                    </td>
                    <td className="px-4 py-3 text-ink-mute">
                      {new Date(order.created_at).toLocaleDateString('en-IN', {
                        day: '2-digit',
                        month: 'short',
                        year: 'numeric',
                      })}
                    </td>
                    <td className="px-4 py-3 text-ink-soft">{order.order_items?.[0]?.count ?? 0}</td>
                    <td className="px-4 py-3">
                      {method ? (
                        <div className="space-y-1">
                          <span
                            className={`badge ${DELIVERY_STYLES[method] ?? 'bg-stone-100 text-stone-600'}`}
                          >
                            {DELIVERY_LABELS[method] ?? method}
                          </span>
                          {method === 'pickup' && (
                            <p className="text-xs text-ink-mute">
                              {buyerPhone ? `Call buyer: ${buyerPhone}` : 'No phone on this order'}
                            </p>
                          )}
                        </div>
                      ) : (
                        <span className="text-xs text-ink-mute">—</span>
                      )}
                    </td>
                    <td className="px-4 py-3 uppercase text-ink-mute">{order.payment_method}</td>
                    <td className="px-4 py-3 font-medium text-ink">{formatPrice(order.total)}</td>
                    <td className="px-4 py-3">
                      <span
                        className={`badge capitalize ${
                          STATUS_STYLES[order.status] ?? 'bg-stone-100 text-stone-600'
                        }`}
                      >
                        {order.status}
                      </span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      <p className="text-xs text-ink-mute">
        Status updates (confirm, pack, ship, deliver) ship with the orders milestone. Buyers can
        only change the status to cancelled — prices and totals are locked by the database.
      </p>
    </div>
  );
}
