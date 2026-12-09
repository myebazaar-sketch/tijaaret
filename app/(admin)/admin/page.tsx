import Link from 'next/link';
import { requireAdmin } from '@/lib/auth/session';
import { createSupabaseServerClient } from '@/lib/supabaseServer';
import { getAdminStats } from '@/lib/queries/admin';
import { formatPrice } from '@/lib/utils';

export const dynamic = 'force-dynamic';

export default async function AdminDashboardPage() {
  await requireAdmin();

  const db = await createSupabaseServerClient();
  const stats = await getAdminStats(db);

  const cards = [
    { label: 'Total Sellers', value: String(stats.totalSellers), href: '/admin/sellers' },
    { label: 'Total Products', value: String(stats.totalProducts), href: '/admin/products' },
    { label: 'Total Orders', value: String(stats.totalOrders), href: '/admin/orders' },
    { label: 'Total Revenue', value: formatPrice(stats.totalRevenue), href: '/admin/payouts' },
    {
      label: 'Pending Approvals',
      value: String(stats.pendingApprovals),
      href: '/admin/sellers',
      highlight: stats.pendingApprovals > 0,
    },
  ];

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-ink">Dashboard</h1>
        <p className="mt-1 text-sm text-ink-mute">
          Revenue counts delivered orders only — the same basis used for seller payouts.
        </p>
      </div>

      <ul className="grid grid-cols-2 gap-4 lg:grid-cols-5">
        {cards.map((card) => (
          <li key={card.label}>
            <Link
              href={card.href}
              className={`block h-full rounded-xl border p-4 transition-colors hover:border-brand-300 ${
                card.highlight ? 'border-gold-300 bg-gold-50' : 'border-stone-200 bg-white'
              }`}
            >
              <p className="text-xs font-medium uppercase tracking-wide text-ink-mute">
                {card.label}
              </p>
              <p className="mt-1 text-2xl font-bold text-ink">{card.value}</p>
            </Link>
          </li>
        ))}
      </ul>

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="card p-5">
          <h2 className="text-base font-bold text-ink">Approvals waiting</h2>
          <p className="mt-1 text-sm text-ink-mute">
            {stats.pendingSellers} store{stats.pendingSellers === 1 ? '' : 's'} ·{' '}
            {stats.pendingProducts} product{stats.pendingProducts === 1 ? '' : 's'}
          </p>
          <div className="mt-4 flex flex-wrap gap-2">
            <Link href="/admin/sellers" className="btn-primary !py-2 !text-xs">
              Review stores
            </Link>
            <Link href="/admin/products" className="btn-secondary !py-2 !text-xs">
              Review products
            </Link>
          </div>
        </div>

        <div className="card p-5">
          <h2 className="text-base font-bold text-ink">Quick links</h2>
          <ul className="mt-3 space-y-2 text-sm">
            <li>
              <Link href="/admin/orders" className="text-brand-700 hover:underline">
                Orders &amp; fulfilment
              </Link>
            </li>
            <li>
              <Link href="/admin/payouts" className="text-brand-700 hover:underline">
                Commission &amp; payouts
              </Link>
            </li>
            <li>
              <Link href="/admin/banners" className="text-brand-700 hover:underline">
                Homepage banners
              </Link>
            </li>
            <li>
              <Link href="/admin/categories" className="text-brand-700 hover:underline">
                Categories
              </Link>
            </li>
          </ul>
        </div>
      </div>
    </div>
  );
}
