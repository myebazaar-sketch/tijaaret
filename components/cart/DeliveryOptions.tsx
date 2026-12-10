'use client';

/**
 * Delivery-method radios for ONE seller group.
 *
 * Shared by /cart and /checkout so the wording and the prices can never drift
 * apart. Which options appear is decided by `deliveryOptionsFor()` in
 * `lib/cart.ts` — this component only renders what the seller allowed.
 */

import {
  DELIVERY_FEE,
  FREE_DELIVERY_THRESHOLD,
  hasDeliveryOption,
  type DeliveryMethod,
  type GroupDeliveryOptions,
} from '@/lib/cart';
import { formatPrice } from '@/lib/utils';

interface DeliveryOptionsProps {
  options: GroupDeliveryOptions;
  /** Seller-group subtotal; standard delivery is free above ₹999. */
  subtotal: number;
  method: DeliveryMethod;
  onChange: (method: DeliveryMethod) => void;
  /** Unique per seller so two radio groups never share a name. */
  idPrefix: string;
  className?: string;
}

interface OptionRowProps {
  name: string;
  value: DeliveryMethod;
  checked: boolean;
  onSelect: () => void;
  title: string;
  price: string;
  free?: boolean;
  note: string;
}

function OptionRow({
  name,
  value,
  checked,
  onSelect,
  title,
  price,
  free = false,
  note,
}: OptionRowProps) {
  return (
    <label
      className={`flex cursor-pointer items-start gap-3 rounded-lg border p-3 transition ${
        checked
          ? 'border-brand-500 bg-brand-50 ring-1 ring-brand-500'
          : 'border-stone-200 bg-white hover:border-brand-300'
      }`}
    >
      <input
        type="radio"
        name={name}
        value={value}
        checked={checked}
        onChange={onSelect}
        className="mt-0.5 h-4 w-4 shrink-0 accent-brand-600"
      />
      <span className="min-w-0 flex-1">
        <span className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
          <span className="text-sm font-semibold text-ink">{title}</span>
          <span
            className={`text-sm font-bold ${free ? 'text-brand-700' : 'text-gold-700'}`}
          >
            {price}
          </span>
        </span>
        <span className="mt-0.5 block text-xs leading-relaxed text-ink-mute">{note}</span>
      </span>
    </label>
  );
}

export function DeliveryOptions({
  options,
  subtotal,
  method,
  onChange,
  idPrefix,
  className = '',
}: DeliveryOptionsProps) {
  const city = options.city ?? 'your city';
  const standardCharge = subtotal >= FREE_DELIVERY_THRESHOLD ? 0 : DELIVERY_FEE;

  // Only reachable if the data itself is inconsistent — never show a price the
  // server would refuse.
  if (!hasDeliveryOption(options)) {
    return (
      <p className={`text-xs font-medium text-red-700 ${className}`.trim()} role="alert">
        This store has no delivery option for these items right now.
      </p>
    );
  }

  return (
    <fieldset className={className}>
      <legend className="text-xs font-bold uppercase tracking-wide text-ink-mute">
        Delivery
      </legend>
      <div className="mt-2 space-y-2">
        {options.pickup && (
          <OptionRow
            name={idPrefix}
            value="pickup"
            checked={method === 'pickup'}
            onSelect={() => onChange('pickup')}
            title="Pickup from Shop"
            price="FREE"
            free
            note={`Pick up from ${city}, address will be shared after order`}
          />
        )}

        {options.localDelivery && (
          <OptionRow
            name={idPrefix}
            value="local_delivery"
            checked={method === 'local_delivery'}
            onSelect={() => onChange('local_delivery')}
            title="Seller Will Deliver in City"
            price={options.charge > 0 ? formatPrice(options.charge) : 'FREE'}
            free={options.charge <= 0}
            note={`Same day / Next day delivery in ${city}`}
          />
        )}

        {options.standard && (
          <OptionRow
            name={idPrefix}
            value="standard"
            checked={method === 'standard'}
            onSelect={() => onChange('standard')}
            title="Standard Delivery"
            price={standardCharge === 0 ? 'FREE' : formatPrice(DELIVERY_FEE)}
            free={standardCharge === 0}
            note={`Free above ${formatPrice(FREE_DELIVERY_THRESHOLD)} · Delivery in 3-5 days`}
          />
        )}
      </div>
    </fieldset>
  );
}
