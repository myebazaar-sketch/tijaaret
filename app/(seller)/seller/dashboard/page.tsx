import Link from 'next/link';
import { requireSeller } from '@/lib/auth/session';
import { createSupabaseServerClient } from '@/lib/supabaseServer';
import { listSellerProducts } from '@/lib/queries/products';
import { getSellerStats } from '@/lib/queries/seller-dashboard';
import { formatPrice } from '@/lib/utils';
import { EmptyState } from '@/components/ui/EmptyState';

export const dynamic = 'force-dynamic';

const STATUS_STYLES: Record<string, string> = {
  pending: 'bg-gold-50 text-gold-800',
  approved: 'bg-brand-50 text-brand-800',
  rejected: 'bg-red-50 text-red-700',
};

export default async function SellerDashboardPage() {
  const { seller } = await requireSeller();
  const supabase = await createSupabaseServerClient();

  const [stats, products] = await Promise.all([
    getSellerStats(supabase, seller.id),
    listSellerProducts(supabase, seller.id),
  ]);

  const recent = products.items.slice(0, 5);

  // The four headline numbers required by the dashboard spec.
  const cards = [
    { label: 'Total Products', value: String(stats.totalProducts), hint: `${stats.liveProducts} live` },
    { label: 'Total Orders', value: String(stats.totalOrders), hint: 'all time' },
    { label: 'Total Revenue', value: formatPrice(stats.revenue), hint: 'excl. cancelled' },
    { label: 'Pending Orders', value: String(stats.pendingOrders), hint: 'need action' },
  ];

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-ink">{seller.store_name}</h1>
          <p className="mt-1 text-sm text-ink-mute">
            {[seller.city, seller.state].filter(Boolean).join(', ') || 'Location not set'} ·{' '}
            {seller.is_approved ? (
              <span className="text-brand-700">Verified seller</span>
            ) : (
              <span className="text-gold-700">Under review</span>
            )}
          </p>
        </div>

        <div className="flex gap-2">
          <Link href="/seller/dashboard/products/new" className="btn-primary">
            Add product
          </Link>
          <Link href={`/seller/${seller.store_slug}`} className="btn-secondary">
            View store
          </Link>
        </div>
      </div>

      <ul className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        {cards.map((card) => (
          <li key={card.label} className="card p-5">
            <p className="text-xs font-medium uppercase tracking-wide text-ink-mute">{card.label}</p>
            <p className="mt-1 text-2xl font-bold text-ink">{card.value}</p>
            <p className="mt-0.5 text-xs text-ink-mute">{card.hint}</p>
          </li>
        ))}
      </ul>

      <section>
        <div className="flex items-center justify-between gap-4">
          <h2 className="text-lg font-bold text-ink">Recent products</h2>
          <Link
            href="/seller/dashboard/products"
            className="text-sm font-medium text-brand-700 hover:underline"
          >
            View all
          </Link>
        </div>

        <div className="mt-4">
          {recent.length === 0 ? (
            <EmptyState
              title="No products yet"
              description="Add your first listing. It will be reviewed before it goes live."
              action={{ href: '/seller/dashboard/products/new', label: 'Add a product' }}
            />
          ) : (
            <div className="card overflow-hidden">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-stone-200 bg-stone-50 text-xs uppercase tracking-wide text-ink-mute">
                  <tr>
                    <th scope="col" className="px-4 py-3 font-medium">
                      Product
                    </th>
                    <th scope="col" className="px-4 py-3 font-medium">
                      Price
                    </th>
                    <th scope="col" className="hidden px-4 py-3 font-medium sm:table-cell">
                      Stock
                    </th>
                    <th scope="col" className="px-4 py-3 font-medium">
                      Status
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-100">
                  {recent.map((product) => (
                    <tr key={product.id}>
                      <td className="px-4 py-3">
                        <Link
                          href={`/seller/dashboard/products/${product.id}/edit`}
                          className="font-medium text-ink hover:text-brand-700"
                        >
                          {product.name}
                        </Link>
                        <span className="block text-xs text-ink-mute">
                          {product.category?.name ?? 'Uncategorised'}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-ink-soft">{formatPrice(product.price)}</td>
                      <td className="hidden px-4 py-3 text-ink-soft sm:table-cell">
                        {product.stock}
                      </td>
                      <td className="px-4 py-3">
                        {!product.is_active ? (
                          <span className="badge bg-stone-100 text-stone-600">Inactive</span>
                        ) : (
                          <span
                            className={`badge capitalize ${
                              STATUS_STYLES[product.approval_status] ?? 'bg-stone-100 text-stone-600'
                            }`}
                          >
                            {product.approval_status}
                          </span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
