'use client';

/**
 * Header cart icon + live item count.
 *
 * Reads the shared CartContext, so the badge changes the instant
 * `addToCart()` runs — no refresh, no polling.
 */

import Link from 'next/link';
import { useCart } from '@/context/CartContext';

export function CartLink() {
  const { cartCount } = useCart();
  const label = `Cart, ${cartCount} item${cartCount === 1 ? '' : 's'}`;

  return (
    <Link
      href="/cart"
      aria-label={label}
      className="relative grid h-10 w-10 place-items-center rounded-lg border border-stone-300 bg-white text-ink transition-colors hover:bg-stone-50"
    >
      <svg
        aria-hidden="true"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
        className="h-5 w-5"
      >
        <circle cx="9" cy="20" r="1.4" />
        <circle cx="18" cy="20" r="1.4" />
        <path d="M2.5 3h2.2l2.3 11.2a2 2 0 0 0 2 1.6h8.8a2 2 0 0 0 2-1.6L21.5 7H6" />
      </svg>

      <span
        aria-hidden="true"
        className="absolute -right-1.5 -top-1.5 grid h-5 min-w-[1.25rem] place-items-center rounded-full bg-brand-600 px-1 text-[10px] font-bold leading-none text-white"
      >
        {cartCount > 99 ? '99+' : cartCount}
      </span>
    </Link>
  );
}
