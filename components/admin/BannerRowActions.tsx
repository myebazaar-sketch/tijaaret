'use client';

/** Show / hide or delete a homepage banner. */

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { deleteBanner, setBannerActive } from '@/lib/actions/admin';

export function BannerRowActions({
  bannerId,
  isActive,
}: {
  bannerId: string;
  isActive: boolean;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  function toggle() {
    setError(null);
    startTransition(async () => {
      const result = await setBannerActive(bannerId, !isActive);
      if (!result.ok) setError(result.error);
      else router.refresh();
    });
  }

  function remove() {
    if (!window.confirm('Delete this banner? The image file stays in storage.')) return;
    setError(null);
    startTransition(async () => {
      const result = await deleteBanner(bannerId);
      if (!result.ok) setError(result.error);
      else router.refresh();
    });
  }

  return (
    <div className="flex flex-col items-end gap-1">
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={toggle}
          disabled={pending}
          className="rounded-md px-2 py-1 text-xs font-semibold text-ink-soft hover:bg-stone-100 disabled:opacity-50"
        >
          {isActive ? 'Hide' : 'Show'}
        </button>
        <button
          type="button"
          onClick={remove}
          disabled={pending}
          className="rounded-md px-2 py-1 text-xs font-semibold text-red-600 hover:bg-red-50 disabled:opacity-50"
        >
          Delete
        </button>
      </div>
      {error && <span className="text-xs text-red-600">{error}</span>}
    </div>
  );
}
