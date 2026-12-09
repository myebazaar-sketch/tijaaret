'use client';

/**
 * Quantity picker + add-to-cart.
 *
 * Cart/checkout is the next milestone, so the button is intentionally inert —
 * it explains rather than pretending to work.
 */

import { useState } from 'react';

export function AddToCartPanel({ stock }: { stock: number }) {
  const [qty, setQty] = useState(1);
  const max = Math.max(stock, 1);
  const disabled = stock <= 0;

  const clamp = (value: number) => Math.min(Math.max(value, 1), max);

  return (
    <div className="mt-8">
      <div className="flex flex-wrap items-center gap-3">
        <div className="inline-flex items-center rounded-lg border border-stone-300">
          <button
            type="button"
            onClick={() => setQty((q) => clamp(q - 1))}
            disabled={disabled || qty <= 1}
            aria-label="Decrease quantity"
            className="grid h-11 w-11 place-items-center text-lg text-ink-soft disabled:opacity-40"
          >
            −
          </button>
          <input
            type="number"
            min={1}
            max={max}
            value={qty}
            disabled={disabled}
            onChange={(event) => setQty(clamp(Number(event.target.value) || 1))}
            aria-label="Quantity"
            className="h-11 w-14 border-x border-stone-300 text-center text-sm text-ink [appearance:textfield] disabled:opacity-40 [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
          />
          <button
            type="button"
            onClick={() => setQty((q) => clamp(q + 1))}
            disabled={disabled || qty >= max}
            aria-label="Increase quantity"
            className="grid h-11 w-11 place-items-center text-lg text-ink-soft disabled:opacity-40"
          >
            +
          </button>
        </div>

        <button type="button" disabled={disabled} className="btn-primary h-11 flex-1 sm:flex-none sm:px-10">
          {disabled ? 'Out of stock' : 'Add to cart'}
        </button>

        <button type="button" disabled={disabled} className="btn-gold h-11">
          Buy now
        </button>
      </div>

      <p className="mt-3 text-xs leading-relaxed text-ink-mute">
        Cart and checkout go live in the next release. Prices are in INR and include GST where
        applicable.
      </p>
    </div>
  );
}
