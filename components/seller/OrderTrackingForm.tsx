'use client';

/**
 * Add or correct the courier details of an order WITHOUT moving its status.
 *
 * Used after the parcel is already shipped: the seller often gets the AWB
 * number later than the pickup, or mistypes it.
 */

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { saveSellerOrderTracking } from '@/lib/actions/seller';

interface OrderTrackingFormProps {
  orderId: string;
  courier: string | null;
  number: string | null;
  url: string | null;
}

export function OrderTrackingForm({ orderId, courier, number, url }: OrderTrackingFormProps) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [form, setForm] = useState({
    courier: courier ?? '',
    number: number ?? '',
    url: url ?? '',
  });
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function save() {
    setError(null);
    setSaved(false);

    startTransition(async () => {
      const result = await saveSellerOrderTracking(orderId, form);
      if (!result.ok) {
        setError(result.error);
        return;
      }
      setSaved(true);
      router.refresh();
    });
  }

  return (
    <div className="mt-3 space-y-2">
      <div className="grid gap-2 sm:grid-cols-2">
        <label className="block">
          <span className="label">Courier</span>
          <input
            value={form.courier}
            onChange={(event) => setForm((prev) => ({ ...prev, courier: event.target.value }))}
            className="input"
            placeholder="e.g. Delhivery"
            maxLength={60}
            disabled={pending}
          />
        </label>

        <label className="block">
          <span className="label">AWB / tracking no.</span>
          <input
            value={form.number}
            onChange={(event) => setForm((prev) => ({ ...prev, number: event.target.value }))}
            className="input"
            placeholder="e.g. 1234567890"
            maxLength={64}
            disabled={pending}
          />
        </label>

        <label className="block sm:col-span-2">
          <span className="label">Tracking link (optional)</span>
          <input
            value={form.url}
            onChange={(event) => setForm((prev) => ({ ...prev, url: event.target.value }))}
            className="input"
            placeholder="https://courier.com/track/1234567890"
            maxLength={300}
            inputMode="url"
            disabled={pending}
          />
        </label>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <button type="button" onClick={save} disabled={pending} className="btn-secondary h-10">
          {pending ? 'Saving…' : 'Save tracking'}
        </button>

        {saved && !pending && (
          <span role="status" className="text-xs font-medium text-brand-700">
            Saved — the buyer can see it now.
          </span>
        )}
        {error && (
          <span role="alert" className="text-xs font-medium text-red-700">
            {error}
          </span>
        )}
      </div>
    </div>
  );
}
