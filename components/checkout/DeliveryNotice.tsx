/**
 * What the buyer must do next, based on how the seller will hand over the parcel.
 *
 * Server-safe (no client hooks) so both the order-success page and the order
 * detail page can render it.
 *
 *   pickup         -> full shop address, the seller's phone, "show this order ID"
 *   local_delivery -> seller delivers in the city within a day, will call first
 *   standard       -> courier, 3-5 days
 */

import { formatPrice } from '@/lib/utils';
import type { DeliveryMethod } from '@/lib/types';

interface DeliveryNoticeProps {
  method: DeliveryMethod | null;
  /** First 8 characters are enough to recognise the order at the counter. */
  orderId: string;
  /** Buyer's delivery city — also the shop's city for local fulfilment. */
  city?: string | null;
  pickupAddress?: string | null;
  /** The seller's coordination number (snapshotted when the order was placed). */
  pickupPhone?: string | null;
  /** The buyer's own phone, so the seller can call ahead. */
  buyerPhone?: string | null;
  deliveryCharge?: number | string | null;
  className?: string;
}

const TITLES: Record<DeliveryMethod, string> = {
  pickup: 'Pickup from Shop',
  local_delivery: 'Seller Delivery in Your City',
  standard: 'Standard Delivery',
};

export function DeliveryNotice({
  method,
  orderId,
  city,
  pickupAddress,
  pickupPhone,
  buyerPhone,
  deliveryCharge,
  className = '',
}: DeliveryNoticeProps) {
  const resolved: DeliveryMethod = method ?? 'standard';
  const charge = Number(deliveryCharge) || 0;
  const shortId = `#${orderId.slice(0, 8)}`;

  return (
    <div
      className={`rounded-xl border border-brand-200 bg-brand-50/70 p-4 ${className}`.trim()}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-sm font-bold text-brand-900">{TITLES[resolved]}</h3>
        <span className="badge bg-white text-brand-800">
          {charge > 0 ? formatPrice(charge) : 'FREE'}
        </span>
      </div>

      {resolved === 'pickup' && (
        <dl className="mt-3 space-y-2 text-sm text-brand-900">
          <div>
            <dt className="text-xs font-semibold uppercase tracking-wide text-brand-700">
              Pickup details
            </dt>
            <dd className="mt-0.5 leading-relaxed">
              {pickupAddress ?? 'The seller will share the pickup address before you visit.'}
            </dd>
          </div>
          <div>
            <dt className="text-xs font-semibold uppercase tracking-wide text-brand-700">Phone</dt>
            <dd className="mt-0.5">{pickupPhone ?? 'The seller will share a number before pickup.'}</dd>
          </div>
          <p className="border-t border-brand-200 pt-2 text-xs font-medium text-brand-800">
            Show this order ID at the shop: <span className="font-mono">{shortId}</span>
          </p>
        </dl>
      )}

      {resolved === 'local_delivery' && (
        <div className="mt-3 space-y-1 text-sm text-brand-900">
          <p>
            Seller will deliver in {city ?? 'your city'} in 1 day. Seller will call you on{' '}
            {buyerPhone ?? 'your registered number'}.
          </p>
          <p className="text-xs font-medium text-brand-800">
            Keep order ID <span className="font-mono">{shortId}</span> handy when they call.
          </p>
        </div>
      )}

      {resolved === 'standard' && (
        <div className="mt-3 space-y-1 text-sm text-brand-900">
          <p>Your order will arrive in 3-5 days.</p>
          <p className="text-xs font-medium text-brand-800">
            Track it from your orders page with ID <span className="font-mono">{shortId}</span>.
          </p>
        </div>
      )}
    </div>
  );
}
