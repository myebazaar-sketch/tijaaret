'use client';

/**
 * Product-page purchase actions.
 *
 * The product page is a Server Component, so the interactive part lives here.
 * `onClick` only — deliberately NOT a <form>/<button type="submit">.
 */

import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  useCart,
  type CartProductInput,
} from '@/context/CartContext';
import { formatPrice } from '@/lib/utils';

interface AddToCartButtonsProps {
  product: CartProductInput;
  stock: number;
  /** True for a Local Only listing the buyer cannot receive in their city. */
  buyNowBlocked?: boolean;
}

export function AddToCartButtons({ product, stock, buyNowBlocked = false }: AddToCartButtonsProps) {
  const router = useRouter();
  const { addToCart, cartCount } = useCart();

  const [qty, setQty] = useState(1);
  const [toast, setToast] = useState<string | null>(null);
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const disabled = stock <= 0;
  const max = Math.max(stock, 1);
  const clamp = (value: number) => Math.min(Math.max(value, 1), max);
  const shipping = Math.max(0, Number(product.deliveryCharge) || 0);

  useEffect(() => {
    return () => {
      if (toastTimer.current) clearTimeout(toastTimer.current);
    };
  }, []);

  const showToast = (message: string) => {
    setToast(message);
    if (toastTimer.current) clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(null), 2500);
  };

  const handleAddToCart = () => {
    if (disabled) return;
    addToCart(product, qty);
    showToast(`Added to cart — ${product.name}`);
  };

  const handleBuyNow = () => {
    if (disabled) return;
    addToCart(product, qty);
    router.push('/cart');
  };

  return (
    <div className="mt-8">
      <div className="flex flex-wrap items-center gap-3">
        {/* ------------------------------ Qty ------------------------------ */}
        <div className="inline-flex items-center rounded-lg border border-stone-300">
          <button
            type="button"
            onClick={() => setQty((value) => clamp(value - 1))}
            disabled={disabled || qty <= 1}
            aria-label="Decrease quantity"
            className="grid h-11 w-11 place-items-center text-lg text-ink-soft disabled:opacity-40"
          >
            −
          </button>
          <input
            type="number"
            inputMode="numeric"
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
            onClick={() => setQty((value) => clamp(value + 1))}
            disabled={disabled || qty >= max}
            aria-label="Increase quantity"
            className="grid h-11 w-11 place-items-center text-lg text-ink-soft disabled:opacity-40"
          >
            +
          </button>
        </div>

        {/* ------------------------- Add to cart --------------------------- */}
        <button
          type="button"
          onClick={handleAddToCart}
          disabled={disabled}
          className="btn-primary h-11 flex-1 sm:flex-none sm:px-10"
        >
          {disabled ? 'Out of stock' : 'Add to Cart'}
        </button>

        {/* --------------------------- Buy now ----------------------------- */}
        <button
          type="button"
          onClick={handleBuyNow}
          disabled={disabled || buyNowBlocked}
          title={
            buyNowBlocked ? 'This seller sells only in their own city.' : undefined
          }
          className="btn-gold h-11"
        >
          Buy Now
        </button>
      </div>

      <p className="mt-3 text-xs leading-relaxed text-ink-mute">
        {cartCount > 0 && (
          <span className="font-medium text-brand-700">
            {cartCount} item{cartCount === 1 ? '' : 's'} in your cart. {' '}
          </span>
        )}
        {shipping > 0
          ? `Shipping ${formatPrice(shipping)}, set by the store. `
          : 'Shipping is set by the store. '}
        Delivery charges are confirmed in your cart. Prices are in INR and include GST where
        applicable.
      </p>

      {/* Toast — announced politely, auto-dismisses after 2.5s. */}
      <div aria-live="polite" className="pointer-events-none fixed inset-x-0 bottom-6 z-50 px-4">
        {toast && (
          <div className="mx-auto flex w-full max-w-sm items-center gap-2 rounded-xl bg-ink px-4 py-3 text-sm font-medium text-white shadow-lg">
            <span aria-hidden>✓</span>
            <span className="line-clamp-2">{toast}</span>
            <button
              type="button"
              onClick={() => setToast(null)}
              className="pointer-events-auto ml-auto text-white/70 hover:text-white"
              aria-label="Dismiss notification"
            >
              ×
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
