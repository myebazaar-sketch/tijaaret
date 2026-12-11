'use client';

/**
 * Product-page review prompt.
 *
 * The eligibility lookup runs through a Server Action after mount so the
 * product page itself can stay ISR-cached for logged-out visitors.
 */

import { useEffect, useState } from 'react';
import { getReviewEligibility, type ReviewEligibility } from '@/lib/actions/reviews';
import { ReviewToggle } from '@/components/reviews/ReviewToggle';

export function ProductReviewPrompt({
  productId,
  productName,
}: {
  productId: string;
  productName: string;
}) {
  const [state, setState] = useState<ReviewEligibility | null>(null);

  useEffect(() => {
    let active = true;
    getReviewEligibility(productId)
      .then((result) => {
        if (active) setState(result);
      })
      .catch(() => {
        if (active) setState({ authenticated: false, canReview: false, alreadyReviewed: false });
      });
    return () => {
      active = false;
    };
  }, [productId]);

  if (!state) {
    return <span className="sr-only">Checking your review eligibility…</span>;
  }

  return (
    <section id="write-review" className="mt-10 rounded-xl border border-brand-200 bg-brand-50/60 p-4">
      {state.canReview ? (
        state.alreadyReviewed ? (
          <p className="text-sm font-medium text-brand-900">
            You have already reviewed this product. Thank you for helping other buyers.
          </p>
        ) : (
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-sm font-semibold text-brand-900">
                You bought this product.
              </p>
              <p className="text-xs text-brand-800">
                Share an honest review. It appears after our team approves it.
              </p>
            </div>
            <ReviewToggle productId={productId} productName={productName} />
          </div>
        )
      ) : (
        <p className="text-sm font-medium text-brand-900">Buy this product to review it.</p>
      )}
    </section>
  );
}
