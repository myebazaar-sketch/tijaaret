'use client';

/**
 * Seller fulfilment controls for ONE order.
 *
 * Only the moves in `SELLER_TRANSITIONS` (lib/order-flow.ts) are offered, and
 * the server re-checks the same rules — a seller cannot skip a step or reopen a
 * cancelled order from here, or by calling the action directly.
 *
 * Couriers need an AWB number, so when a shipping order is about to be marked
 * shipped we also offer the (optional) courier details. They are saved with the
 * status change in one write, and can be corrected later from the order page.
 */

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { updateSellerOrderStatus } from '@/lib/actions/seller';
import { CANCELLABLE_STATUSES, SELLER_NEXT_STATUS, sellerNextActionLabel } from '@/lib/order-flow';
import type { DeliveryMethod, OrderStatus } from '@/lib/types';

interface OrderFulfilmentActionsProps {
  orderId: string;
  status: OrderStatus;
  deliveryMethod: DeliveryMethod | null;
  /** `inline` = compact buttons for a list row, `panel` = detail page. */
  variant?: 'inline' | 'panel';
  /** True for a UPI order whose payment is not verified yet. */
  paymentPending?: boolean;
  className?: string;
}

export function OrderFulfilmentActions({
  orderId,
  status,
  deliveryMethod,
  variant = 'inline',
  paymentPending = false,
  className = '',
}: OrderFulfilmentActionsProps) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [confirmCancel, setConfirmCancel] = useState(false);

  // Optional courier details, offered at the shipping step.
  const [courier, setCourier] = useState('');
  const [awb, setAwb] = useState('');
  const [trackingUrl, setTrackingUrl] = useState('');

  const next = SELLER_NEXT_STATUS[status];
  const nextLabel = sellerNextActionLabel(status, deliveryMethod);
  const canCancel = CANCELLABLE_STATUSES.includes(status);
  const askTracking = next === 'shipped' && deliveryMethod === 'standard';

  function move(to: OrderStatus) {
    setError(null);
    startTransition(async () => {
      const wantsTracking =
        to === 'shipped' && Boolean(courier.trim() || awb.trim() || trackingUrl.trim());

      const result = await updateSellerOrderStatus(
        orderId,
        to,
        wantsTracking
          ? { courier: courier.trim(), number: awb.trim(), url: trackingUrl.trim() }
          : undefined,
      );

      if (!result.ok) {
        setError(result.error);
        return;
      }

      setConfirmCancel(false);
      router.refresh();
    });
  }

  const primaryClasses =
    variant === 'panel'
      ? 'btn-primary h-11 px-6'
      : 'rounded-lg bg-brand-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-brand-700 disabled:opacity-50';
  const ghostClasses =
    variant === 'panel'
      ? 'btn-secondary h-11 px-6'
      : 'rounded-lg border border-stone-300 bg-white px-3 py-1.5 text-xs font-semibold text-ink-soft hover:bg-stone-50 disabled:opacity-50';
  const inputClasses =
    variant === 'panel'
      ? 'input'
      : 'rounded-lg border border-stone-300 px-2 py-1.5 text-xs text-ink';

  if (!next && !canCancel) {
    return (
      <p className={`text-xs text-ink-mute ${className}`.trim()}>
        {status === 'delivered' ? 'Delivered — nothing left to do.' : 'No action available.'}
      </p>
    );
  }

  return (
    <div className={`flex flex-col gap-2 ${className}`.trim()}>
      {/* Courier details — only for an order that leaves by courier. */}
      {askTracking && (
        <div
          className={`rounded-lg border border-stone-200 bg-stone-50 p-2.5 ${
            variant === 'panel' ? 'sm:p-3' : ''
          }`}
        >
          <p className="text-xs font-semibold text-ink-soft">
            Courier tracking <span className="font-normal text-ink-mute">(optional)</span>
          </p>
          <div
            className={`mt-2 grid gap-2 ${variant === 'panel' ? 'sm:grid-cols-2' : 'grid-cols-1'}`}
          >
            <label className="block">
              <span className="sr-only">Courier name</span>
              <input
                value={courier}
                onChange={(event) => setCourier(event.target.value)}
                className={inputClasses}
                placeholder="Courier (e.g. Delhivery)"
                maxLength={60}
                disabled={pending}
              />
            </label>
            <label className="block">
              <span className="sr-only">Tracking number</span>
              <input
                value={awb}
                onChange={(event) => setAwb(event.target.value)}
                className={inputClasses}
                placeholder="AWB / tracking no."
                maxLength={64}
                disabled={pending}
              />
            </label>
            <label
              className={`block ${variant === 'panel' ? 'sm:col-span-2' : ''}`}
            >
              <span className="sr-only">Tracking link</span>
              <input
                value={trackingUrl}
                onChange={(event) => setTrackingUrl(event.target.value)}
                className={inputClasses}
                placeholder="Tracking link (optional) — https://…"
                maxLength={300}
                inputMode="url"
                disabled={pending}
              />
            </label>
          </div>
          <p className="mt-1.5 text-[11px] leading-relaxed text-ink-mute">
            The buyer sees these on their order page. Leave blank if you will add them later.
          </p>
        </div>
      )}

      <div className={`flex flex-wrap items-center gap-2 ${variant === 'panel' ? '' : 'justify-end'}`}>
        {next && nextLabel && (
          <button
            type="button"
            onClick={() => move(next)}
            disabled={pending || paymentPending}
            className={primaryClasses}
            title={
              paymentPending
                ? 'Verify the buyer’s UPI payment before confirming this order.'
                : undefined
            }
          >
            {pending ? 'Saving…' : nextLabel}
          </button>
        )}

        {canCancel && !confirmCancel && (
          <button
            type="button"
            onClick={() => setConfirmCancel(true)}
            disabled={pending}
            className={ghostClasses}
          >
            Cancel order
          </button>
        )}

        {canCancel && confirmCancel && (
          <>
            <button
              type="button"
              onClick={() => move('cancelled')}
              disabled={pending}
              className="rounded-lg bg-red-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-red-700 disabled:opacity-50"
            >
              {pending ? 'Cancelling…' : 'Yes, cancel it'}
            </button>
            <button
              type="button"
              onClick={() => setConfirmCancel(false)}
              disabled={pending}
              className={ghostClasses}
            >
              Keep it
            </button>
          </>
        )}
      </div>

      {paymentPending && (
        <p className="text-xs font-medium text-gold-800">
          Verify the buyer’s UPI payment before confirming this order.
        </p>
      )}

      {confirmCancel && (
        <p className="text-xs text-red-700">
          Cancelling cannot be undone. The buyer keeps the order in their history.
        </p>
      )}

      {error && (
        <p role="alert" className="text-xs font-medium text-red-700">
          {error}
        </p>
      )}
    </div>
  );
}
