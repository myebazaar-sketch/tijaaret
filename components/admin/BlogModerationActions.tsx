'use client';

/** Approve or reject a pending blog post. */

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { setBlogPostStatus } from '@/lib/actions/admin';

export function BlogModerationActions({
  postId,
  postTitle,
}: {
  postId: string;
  postTitle: string;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [rejecting, setRejecting] = useState(false);
  const [reason, setReason] = useState('');
  const [error, setError] = useState<string | null>(null);

  function approve() {
    setError(null);
    startTransition(async () => {
      const result = await setBlogPostStatus(postId, 'approved');
      if (!result.ok) setError(result.error);
      else router.refresh();
    });
  }

  function reject() {
    setError(null);
    startTransition(async () => {
      const result = await setBlogPostStatus(postId, 'rejected', reason);
      if (!result.ok) setError(result.error);
      else {
        setRejecting(false);
        router.refresh();
      }
    });
  }

  return (
    <div className="space-y-2">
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
          onClick={() => setRejecting((value) => !value)}
          disabled={pending}
          className="rounded-md border border-stone-300 px-3 py-1.5 text-xs font-semibold text-ink-soft hover:bg-stone-50 disabled:opacity-50"
        >
          Reject
        </button>
      </div>

      {rejecting && (
        <div className="rounded-lg border border-stone-200 bg-stone-50 p-2">
          <label htmlFor={`blog-reject-${postId}`} className="mb-1 block text-xs text-ink-mute">
            Why is “{postTitle}” being rejected?
          </label>
          <textarea
            id={`blog-reject-${postId}`}
            value={reason}
            onChange={(event) => setReason(event.target.value)}
            rows={2}
            maxLength={300}
            className="input !py-1.5 !text-xs"
            placeholder="Optional note shown to the author"
          />
          <div className="mt-2 flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setRejecting(false)}
              className="rounded-md px-2 py-1 text-xs text-ink-mute"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={reject}
              disabled={pending}
              className="rounded-md bg-red-600 px-3 py-1 text-xs font-semibold text-white hover:bg-red-700 disabled:opacity-50"
            >
              Confirm reject
            </button>
          </div>
        </div>
      )}

      {error && (
        <p role="alert" className="text-right text-xs text-red-600">
          {error}
        </p>
      )}
    </div>
  );
}
