'use client';

/** Edit a store's commission rate (default 8%). */

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { updateCommissionRate } from '@/lib/actions/admin';

export function CommissionForm({
  sellerId,
  rate,
}: {
  sellerId: string;
  rate: number;
}) {
  const router = useRouter();
  const [value, setValue] = useState(String(rate));
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  function save(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setSaved(false);
    startTransition(async () => {
      const result = await updateCommissionRate(sellerId, Number(value));
      if (!result.ok) setError(result.error);
      else {
        setSaved(true);
        router.refresh();
      }
    });
  }

  return (
    <form onSubmit={save} className="space-y-3">
      <div>
        <label htmlFor="commission" className="label">
          Commission rate (%)
        </label>
        <div className="flex items-center gap-2">
          <input
            id="commission"
            type="number"
            min={0}
            max={100}
            step="0.5"
            value={value}
            onChange={(event) => setValue(event.target.value)}
            className="input max-w-[120px]"
          />
          <span className="text-sm text-ink-mute">of delivered revenue</span>
        </div>
        <p className="mt-1 text-xs text-ink-mute">
          Applies to future payouts. Already-settled payouts are not recalculated.
        </p>
      </div>

      {error && (
        <p role="alert" className="text-xs text-red-600">
          {error}
        </p>
      )}
      {saved && <p className="text-xs text-brand-700">Commission updated.</p>}

      <button type="submit" disabled={pending} className="btn-primary !py-2 !text-xs">
        {pending ? 'Saving…' : 'Save commission'}
      </button>
    </form>
  );
}
