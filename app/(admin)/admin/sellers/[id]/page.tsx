import Link from 'next/link';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { requireAdmin } from '@/lib/auth/session';
import { createSupabaseServerClient } from '@/lib/supabaseServer';
import { getSellerById, getPayoutOverview } from '@/lib/queries/admin';
import { formatPrice } from '@/lib/utils';
import { noIndexMetadata } from '@/lib/seo';
import { CommissionForm } from '@/components/admin/CommissionForm';
import { SellerModerationActions } from '@/components/admin/SellerModerationActions';

export const metadata: Metadata = noIndexMetadata(
  'Seller details',
  'Review a store and set its commission rate.',
  '/admin/sellers',
);

export const dynamic = 'force-dynamic';

interface PageProps {
  params: Promise<{ id: string }>;
}

export default async function AdminSellerDetailPage({ params }: PageProps) {
  await requireAdmin();

  const { id } = await params;
  const db = await createSupabaseServerClient();

  const seller = await getSellerById(db, id);
  if (!seller) notFound();

  const payouts = await getPayoutOverview(db);
  const payout = payouts.find((row) => row.sellerId === seller.id);

  return (
    <div className="space-y-6">
      <nav aria-label="Breadcrumb" className="text-xs text-ink-mute">
        <ol className="flex items-center gap-2">
          <li>
            <Link href="/admin/sellers" className="hover:text-brand-700">
              Seller approvals
            </Link>
          </li>
          <li aria-hidden>/</li>
          <li className="font-medium text-ink">{seller.store_name}</li>
        </ol>
      </nav>

      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-ink">{seller.store_name}</h1>
          <p className="mt-1 text-sm text-ink-mute">
            /seller/{seller.store_slug} ·{' '}
            {seller.is_approved ? (
              <span className="text-brand-700">Approved</span>
            ) : seller.rejection_note ? (
              <span className="text-red-600">Rejected</span>
            ) : (
              <span className="text-gold-700">Pending review</span>
            )}
          </p>
        </div>
        <Link href={`/seller/${seller.store_slug}`} className="btn-secondary !py-2 !text-xs">
          Preview store
        </Link>
      </div>

      {seller.rejection_note && (
        <p className="rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700">
          Rejection note: {seller.rejection_note}
        </p>
      )}

      <div className="grid gap-4 lg:grid-cols-2">
        <div className="card p-5">
          <h2 className="text-base font-bold text-ink">Store details</h2>
          <dl className="mt-3 space-y-2 text-sm">
            <div className="flex justify-between gap-4">
              <dt className="text-ink-mute">Owner</dt>
              <dd className="text-right text-ink">{seller.owner_name ?? '—'}</dd>
            </div>
            <div className="flex justify-between gap-4">
              <dt className="text-ink-mute">Location</dt>
              <dd className="text-right text-ink">
                {[seller.city, seller.state].filter(Boolean).join(', ') || '—'}
              </dd>
            </div>
            <div className="flex justify-between gap-4">
              <dt className="text-ink-mute">GSTIN</dt>
              <dd className="text-right text-ink">{seller.gst ?? '—'}</dd>
            </div>
            <div className="flex justify-between gap-4">
              <dt className="text-ink-mute">FSSAI</dt>
              <dd className="text-right text-ink">{seller.fssai ?? '—'}</dd>
            </div>
            <div className="flex justify-between gap-4">
              <dt className="text-ink-mute">Applied</dt>
              <dd className="text-right text-ink">
                {new Date(seller.created_at).toLocaleDateString('en-IN')}
              </dd>
            </div>
          </dl>
          {seller.description && (
            <p className="mt-4 border-t border-stone-200 pt-3 text-sm leading-relaxed text-ink-soft">
              {seller.description}
            </p>
          )}
        </div>

        <div className="space-y-4">
          <div className="card p-5">
            <h2 className="text-base font-bold text-ink">Commission</h2>
            <div className="mt-3">
              <CommissionForm sellerId={seller.id} rate={Number(seller.commission_rate)} />
            </div>
          </div>

          <div className="card p-5">
            <h2 className="text-base font-bold text-ink">Earnings so far</h2>
            <dl className="mt-3 space-y-2 text-sm">
              <div className="flex justify-between gap-4">
                <dt className="text-ink-mute">Delivered revenue</dt>
                <dd className="text-right text-ink">
                  {formatPrice(payout?.deliveredRevenue ?? 0)}
                </dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-ink-mute">Commission</dt>
                <dd className="text-right text-ink">{formatPrice(payout?.commission ?? 0)}</dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-ink-mute">Outstanding</dt>
                <dd className="text-right font-semibold text-ink">
                  {formatPrice(payout?.outstanding ?? 0)}
                </dd>
              </div>
            </dl>
            <Link
              href="/admin/payouts"
              className="mt-3 inline-block text-xs font-semibold text-brand-700 hover:underline"
            >
              Go to payouts
            </Link>
          </div>

          {!seller.is_approved && (
            <div className="card p-5">
              <h2 className="text-base font-bold text-ink">Moderation</h2>
              <div className="mt-3">
                <SellerModerationActions sellerId={seller.id} storeName={seller.store_name} />
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
