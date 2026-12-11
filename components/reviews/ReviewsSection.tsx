import { StarRating } from '@/components/common/StarRating';
import type { ProductReview } from '@/lib/queries/reviews';

/** Presentational reviews block used on the public product page. */
export function ReviewsSection({
  reviews,
  average,
  count,
}: {
  reviews: ProductReview[];
  average: number;
  count: number;
}) {
  return (
    <section id="reviews" className="mt-12 border-t border-stone-200 pt-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-lg font-bold text-ink">Customer reviews</h2>
        {count > 0 && <StarRating value={average} count={count} size="md" />}
      </div>

      {reviews.length === 0 ? (
        <p className="mt-4 rounded-xl border border-dashed border-stone-300 bg-stone-50 px-4 py-8 text-center text-sm text-ink-mute">
          No reviews yet. Reviews come from buyers after their order is delivered.
        </p>
      ) : (
        <ul className="mt-6 space-y-5">
          {reviews.map((review) => (
            <li key={review.id} className="rounded-xl border border-stone-200 bg-white p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="grid h-8 w-8 place-items-center rounded-full bg-brand-100 text-xs font-bold text-brand-800">
                    {(review.buyer_name ?? 'V').charAt(0).toUpperCase()}
                  </span>
                  <div>
                    <p className="text-sm font-semibold text-ink">
                      {review.buyer_name ?? 'Buyer'}
                    </p>
                    <div className="mt-1 flex flex-wrap items-center gap-2">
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
                  </div>
                </div>
                <StarRating value={review.rating} />
              </div>

              {review.comment && (
                <p className="mt-3 whitespace-pre-line text-sm leading-relaxed text-ink-soft">
                  {review.comment}
                </p>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
