'use client';

/** "Mark as Paid" — settles the outstanding balance for one store. */

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { markPayoutPaid } from '@/lib/actions/admin';
import { formatPrice } from '@/lib/utils';

export function PayoutAction({
  sellerId,
  storeName,
  outstanding,
}: {
  sellerId: string;
  storeName: string;
  outstanding: number;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  function settle() {
    if (!window.confirm(`Mark ${formatPrice(outstanding)} as paid to ${storeName}?`)) return;
    setError(null);
    startTransition(async () => {
      const result = await markPayoutPaid(sellerId);
      if (!result.ok) setError(result.error);
      else {
        setDone(true);
        router.refresh();
      }
    });
  }

  if (done) {
    return <span className="text-xs font-semibold text-brand-700">Paid ✓</span>;
  }

  return (
    <div className="flex flex-col items-end gap-1">
      <button
        type="button"
        onClick={settle}
        disabled={pending || outstanding <= 0}
        className="rounded-md bg-brand-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-brand-700 disabled:opacity-50"
      >
        {pending ? 'Processing…' : 'Mark as Paid'}
      </button>
      {error && <span className="text-xs text-red-600">{error}</span>}
    </div>
  );
}
