import Link from 'next/link';
import type { Metadata } from 'next';
import { requireAdmin } from '@/lib/auth/session';
import { createSupabaseServerClient } from '@/lib/supabaseServer';
import { listPendingReviews } from '@/lib/queries/admin';
import { noIndexMetadata } from '@/lib/seo';
import { StarRating } from '@/components/common/StarRating';
import { ReviewModerationActions } from '@/components/admin/ReviewModerationActions';

export const metadata: Metadata = noIndexMetadata(
  'Review approvals',
  'Approve genuine buyer reviews before they appear publicly.',
  '/admin/reviews',
);

export const dynamic = 'force-dynamic';

export default async function AdminReviewsPage() {
  await requireAdmin();

  const db = await createSupabaseServerClient();
  const reviews = await listPendingReviews(db);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-ink">Review approvals</h1>
        <p className="mt-1 text-sm text-ink-mute">
          Only verified buyer reviews reach this queue. Approving publishes the review; rejecting
          removes it.
        </p>
      </div>

      {reviews.length === 0 ? (
        <p className="card px-4 py-10 text-center text-sm text-ink-mute">
          No reviews waiting for approval.
        </p>
      ) : (
        <ul className="space-y-3">
          {reviews.map((review) => (
            <li key={review.id} className="card p-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-semibold text-ink">
                      {review.buyer_name ?? 'Buyer'}
                    </span>
                    <StarRating value={review.rating} />
                    {review.source === 'imported' ? (
                      <span className="badge bg-stone-100 text-stone-600">
                        From Seller&apos;s Other Store
                      </span>
                    ) : review.is_verified ? (
                      <span className="badge bg-brand-50 text-brand-800">
                        <span aria-hidden>✓</span> Verified Purchase
                      </span>
                    ) : null}
                    <span className="text-xs text-ink-mute">
                      {new Date(review.created_at).toLocaleDateString('en-IN', {
                        day: '2-digit',
                        month: 'short',
                        year: 'numeric',
                      })}
                    </span>
                  </div>

                  {review.product ? (
                    <Link
                      href={`/product/${review.product.slug}`}
                      className="mt-1 inline-block text-xs font-medium text-brand-700 hover:underline"
                    >
                      {review.product.name}
                    </Link>
                  ) : (
                    <span className="mt-1 block text-xs text-ink-mute">Product unavailable</span>
                  )}

                  {review.comment && (
                    <p className="mt-2 line-clamp-4 text-sm leading-relaxed text-ink-soft">
                      {review.comment}
                    </p>
                  )}
                </div>

                <ReviewModerationActions reviewId={review.id} />
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
