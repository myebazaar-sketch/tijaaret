'use client';

/** Admin order status control. Delivered is what unlocks seller earnings. */

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { updateOrderStatus } from '@/lib/actions/admin';
import type { OrderStatus } from '@/lib/types';

const STATUSES: OrderStatus[] = [
  'pending',
  'confirmed',
  'packed',
  'shipped',
  'delivered',
  'cancelled',
  'refunded',
];

export function OrderStatusControl({
  orderId,
  status,
}: {
  orderId: string;
  status: OrderStatus;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  function change(next: string) {
    setError(null);
    startTransition(async () => {
      const result = await updateOrderStatus(orderId, next as OrderStatus);
      if (!result.ok) setError(result.error);
      else router.refresh();
    });
  }

  return (
    <div className="flex flex-col items-start gap-1">
      <label htmlFor={`status-${orderId}`} className="sr-only">
        Order status
      </label>
      <select
        id={`status-${orderId}`}
        value={status}
        disabled={pending}
        onChange={(event) => change(event.target.value)}
        className={`rounded-lg border px-2 py-1.5 text-xs font-medium capitalize disabled:opacity-50 ${
          status === 'delivered'
            ? 'border-brand-300 bg-brand-50 text-brand-800'
            : status === 'cancelled' || status === 'refunded'
              ? 'border-red-200 bg-red-50 text-red-700'
              : 'border-stone-300 bg-white text-ink-soft'
        }`}
      >
        {STATUSES.map((option) => (
          <option key={option} value={option}>
            {option}
          </option>
        ))}
      </select>
      {error && <span className="text-xs text-red-600">{error}</span>}
    </div>
  );
}
