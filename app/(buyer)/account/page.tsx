import Link from 'next/link';
import type { Metadata } from 'next';
import { getCurrentProfile, getCurrentSeller, requireUser } from '@/lib/auth/session';
import { createSupabaseServerClient } from '@/lib/supabaseServer';
import { getBuyerOverview, listBuyerAddresses } from '@/lib/queries/account';
import { listBuyerOrders } from '@/lib/queries/orders';
import { noIndexMetadata } from '@/lib/seo';
import { formatPrice } from '@/lib/utils';
import { EmptyState } from '@/components/ui/EmptyState';
import { OrderStatusBadge } from '@/components/account/OrderStatusBadge';

export const metadata: Metadata = noIndexMetadata(
  'My account',
  'Orders, saved addresses and profile settings.',
  '/account',
);

export const dynamic = 'force-dynamic';

function formatDate(value: string) {
  return new Date(value).toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

function StatCard({ label, value, hint }: { label: string; value: number; hint?: string }) {
  return (
    <div className="card p-4">
      <p className="text-xs font-semibold uppercase tracking-wide text-ink-mute">{label}</p>
      <p className="mt-1 text-2xl font-bold text-ink">{value}</p>
      {hint && <p className="mt-0.5 text-xs text-ink-mute">{hint}</p>}
    </div>
  );
}

export default async function AccountPage() {
  const user = await requireUser('/account');
  const [profile, seller] = await Promise.all([getCurrentProfile(), getCurrentSeller()]);

  const db = await createSupabaseServerClient();
  const [overview, orders, addresses] = await Promise.all([
    getBuyerOverview(db, user.id),
    listBuyerOrders(db, user.id),
    listBuyerAddresses(db, user.id),
  ]);

  const recentOrders = orders.slice(0, 3);
  const defaultAddress = addresses.find((row) => row.is_default) ?? addresses[0] ?? null;
  const memberSince = profile?.created_at ? formatDate(profile.created_at) : null;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-ink">
            Hello, {profile?.name?.split(' ')[0] ?? 'there'}
          </h1>
          <p className="mt-1 text-sm text-ink-mute">
            Track your orders, manage delivery addresses and keep your profile up to date.
          </p>
        </div>
        <Link href="/search" className="btn-primary !py-2 !text-xs">
          Continue shopping
        </Link>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label="Total orders" value={overview.totalOrders} hint="All time" />
        <StatCard label="In progress" value={overview.openOrders} hint="Being prepared or shipped" />
        <StatCard label="Delivered" value={overview.deliveredOrders} hint="Ready to review" />
        <StatCard label="Saved addresses" value={overview.totalAddresses} />
      </div>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_300px]">
        <section className="card overflow-hidden">
          <div className="flex items-center justify-between gap-3 border-b border-stone-200 bg-stone-50 px-4 py-3">
            <h2 className="text-sm font-bold uppercase tracking-wide text-ink-mute">
              Recent orders
            </h2>
            <Link href="/orders" className="text-xs font-semibold text-brand-700 hover:underline">
              View all orders →
            </Link>
          </div>

          {recentOrders.length === 0 ? (
            <div className="p-4">
              <EmptyState
                title="No orders yet"
                description="When you place an order it will appear here with its delivery status."
                action={{ href: '/search', label: 'Start shopping' }}
              />
            </div>
          ) : (
            <ul className="divide-y divide-stone-100">
              {recentOrders.map((order) => (
                <li key={order.id}>
                  <Link
                    href={`/orders/${order.id}`}
                    className="flex flex-wrap items-center gap-3 px-4 py-3 hover:bg-stone-50"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium text-ink">
                        {order.seller?.store_name ?? 'Store'}
                      </p>
                      <p className="mt-0.5 text-xs text-ink-mute">
                        <span className="font-mono">#{order.id.slice(0, 8)}</span>
                        {' · '}
                        {formatDate(order.created_at)}
                        {' · '}
                        {order.order_items?.[0]?.count ?? 0} item
                        {(order.order_items?.[0]?.count ?? 0) === 1 ? '' : 's'}
                      </p>
                    </div>
                    <OrderStatusBadge status={order.status} method={order.delivery_method} />
                    <span className="text-sm font-semibold text-ink">
                      {formatPrice(order.total)}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>

        <div className="space-y-6">
          <section className="card p-4">
            <div className="flex items-center justify-between gap-3">
              <h2 className="text-sm font-bold uppercase tracking-wide text-ink-mute">
                Default address
              </h2>
              <Link
                href="/account/addresses"
                className="text-xs font-semibold text-brand-700 hover:underline"
              >
                Manage
              </Link>
            </div>

            {defaultAddress ? (
              <div className="mt-3 text-sm leading-relaxed text-ink-soft">
                <p className="font-semibold text-ink">{defaultAddress.full_name}</p>
                <p className="mt-1">
                  {[defaultAddress.line1, defaultAddress.line2, defaultAddress.city, defaultAddress.state, defaultAddress.pincode]
                    .filter(Boolean)
                    .join(', ')}
                </p>
                <p className="mt-1 text-xs text-ink-mute">Phone {defaultAddress.phone}</p>
              </div>
            ) : (
              <div className="mt-3">
                <p className="text-sm text-ink-mute">
                  Save an address to check out faster next time.
                </p>
                <Link href="/account/addresses?new=1" className="btn-secondary mt-3 !py-2 !text-xs">
                  Add an address
                </Link>
              </div>
            )}
          </section>

          <section className="card p-4">
            <h2 className="text-sm font-bold uppercase tracking-wide text-ink-mute">
              Account details
            </h2>
            <dl className="mt-3 space-y-2 text-sm">
              <div>
                <dt className="text-xs text-ink-mute">Name</dt>
                <dd className="truncate text-ink">{profile?.name ?? 'Not set'}</dd>
              </div>
              <div>
                <dt className="text-xs text-ink-mute">Email</dt>
                <dd className="truncate text-ink">{user.email ?? '—'}</dd>
              </div>
              <div>
                <dt className="text-xs text-ink-mute">Mobile</dt>
                <dd className="truncate text-ink">{profile?.phone ?? user.phone ?? 'Not set'}</dd>
              </div>
              {memberSince && (
                <div>
                  <dt className="text-xs text-ink-mute">Member since</dt>
                  <dd className="text-ink">{memberSince}</dd>
                </div>
              )}
            </dl>
            <Link href="/account/profile" className="btn-secondary mt-4 !py-2 !text-xs">
              Edit profile
            </Link>
          </section>
        </div>
      </div>

      {seller && (
        <section className="card flex flex-wrap items-center justify-between gap-3 p-4">
          <div>
            <p className="text-sm font-semibold text-ink">You sell on the marketplace</p>
            <p className="text-xs text-ink-mute">Manage listings, orders and payouts for your store.</p>
          </div>
          <div className="flex gap-2">
            <Link href={`/seller/${seller.store_slug}`} className="btn-secondary !py-2 !text-xs">
              View store
            </Link>
            <Link href="/seller/dashboard" className="btn-primary !py-2 !text-xs">
              Seller dashboard
            </Link>
          </div>
        </section>
      )}
    </div>
  );
}

