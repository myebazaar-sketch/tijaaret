'use client';

/** Approve or remove a pending product review. */

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { deleteReview, setReviewApproved } from '@/lib/actions/admin';

export function ReviewModerationActions({ reviewId }: { reviewId: string }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  function approve() {
    setError(null);
    startTransition(async () => {
      const result = await setReviewApproved(reviewId, true);
      if (!result.ok) setError(result.error);
      else router.refresh();
    });
  }

  function remove() {
    if (!window.confirm('Remove this review permanently?')) return;
    setError(null);
    startTransition(async () => {
      const result = await deleteReview(reviewId);
      if (!result.ok) setError(result.error);
      else router.refresh();
    });
  }

  return (
    <div className="space-y-1 text-right">
      <div className="flex flex-wrap items-center justify-end gap-2">
        <button
          type="button"
          onClick={approve}
          disabled={pending}
          className="rounded-md bg-brand-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-brand-700 disabled:opacity-50"
        >
          Approve
        </button>
        <button
          type="button"
          onClick={remove}
          disabled={pending}
          className="rounded-md border border-stone-300 px-3 py-1.5 text-xs font-semibold text-red-600 hover:bg-red-50 disabled:opacity-50"
        >
          Reject
        </button>
      </div>
      {error && (
        <p role="alert" className="text-xs text-red-600">
          {error}
        </p>
      )}
    </div>
  );
}
