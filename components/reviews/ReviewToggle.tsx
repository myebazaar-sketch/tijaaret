'use client';

/**
 * "Write a Review" button that reveals the review form.
 * Used on the order detail page and the product page.
 */

import { useState } from 'react';
import { ReviewForm } from '@/components/reviews/ReviewForm';

export function ReviewToggle({
  productId,
  productName,
}: {
  productId: string;
  productName: string;
}) {
  const [open, setOpen] = useState(false);

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="btn-primary !py-2 !text-xs"
      >
        Write a Review
      </button>
    );
  }

  return (
    <div>
      <button
        type="button"
        onClick={() => setOpen(false)}
        className="mb-2 text-xs font-semibold text-ink-mute hover:text-ink"
      >
        Cancel
      </button>
      <ReviewForm productId={productId} productName={productName} />
    </div>
  );
}
