import Link from 'next/link';
import type { Metadata } from 'next';
import { requireAdmin } from '@/lib/auth/session';
import { createSupabaseServerClient } from '@/lib/supabaseServer';
import { listPendingSellers } from '@/lib/queries/admin';
import { noIndexMetadata } from '@/lib/seo';
import { SellerModerationActions } from '@/components/admin/SellerModerationActions';

export const metadata: Metadata = noIndexMetadata(
  'Seller approvals',
  'Review new store applications.',
  '/admin/sellers',
);

export const dynamic = 'force-dynamic';

export default async function AdminSellersPage() {
  await requireAdmin();

  const db = await createSupabaseServerClient();
  const sellers = await listPendingSellers(db);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-ink">Seller approvals</h1>
        <p className="mt-1 text-sm text-ink-mute">
          Approving a store makes it live and opens the seller dashboard for its owner.
        </p>
      </div>

      {sellers.length === 0 ? (
        <p className="card px-4 py-10 text-center text-sm text-ink-mute">
          No stores waiting for review.
        </p>
      ) : (
        <div className="card overflow-x-auto">
          <table className="w-full min-w-[760px] text-left text-sm">
            <thead className="border-b border-stone-200 bg-stone-50 text-xs uppercase tracking-wide text-ink-mute">
              <tr>
                <th scope="col" className="px-4 py-3 font-medium">
                  Store
                </th>
                <th scope="col" className="px-4 py-3 font-medium">
                  Owner
                </th>
                <th scope="col" className="px-4 py-3 font-medium">
                  City
                </th>
                <th scope="col" className="px-4 py-3 font-medium">
                  Applied
                </th>
                <th scope="col" className="px-4 py-3 text-right font-medium">
                  Actions
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-100">
              {sellers.map((seller) => (
                <tr key={seller.id}>
                  <td className="px-4 py-3">
                    <Link
                      href={`/admin/sellers/${seller.id}`}
                      className="font-medium text-ink hover:text-brand-700"
                    >
                      {seller.store_name}
                    </Link>
                    <span className="block text-xs text-ink-mute">/seller/{seller.store_slug}</span>
                  </td>
                  <td className="px-4 py-3 text-ink-soft">{seller.owner_name ?? '—'}</td>
                  <td className="px-4 py-3 text-ink-mute">
                    {[seller.city, seller.state].filter(Boolean).join(', ') || '—'}
                  </td>
                  <td className="px-4 py-3 text-ink-mute">
                    {new Date(seller.created_at).toLocaleDateString('en-IN', {
                      day: '2-digit',
                      month: 'short',
                      year: 'numeric',
                    })}
                  </td>
                  <td className="px-4 py-3">
                    <SellerModerationActions sellerId={seller.id} storeName={seller.store_name} />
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
