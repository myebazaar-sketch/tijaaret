'use client';

/**
 * /cart — the single place that renders CartContext state.
 *
 * Groups items by seller ("Sold by …"), supports qty +/−, remove, and shows
 * subtotal / delivery / total that update instantly (state is the source of
 * truth; localStorage is persisted by the provider).
 */

import Image from 'next/image';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import {
  FREE_DELIVERY_THRESHOLD,
  useCart,
  type DeliveryMethod,
} from '@/context/CartContext';
import { DeliveryOptions } from '@/components/cart/DeliveryOptions';
import { formatPrice, primaryImage } from '@/lib/utils';

const METHOD_LABEL: Record<DeliveryMethod, string> = {
  pickup: 'Pickup',
  local_delivery: 'Local delivery',
  standard: 'Standard delivery',
};

export function CartView() {
  const router = useRouter();
  const {
    items,
    groups,
    ready,
    cartCount,
    subtotal,
    deliveryFee,
    grandTotal,
    updateQty,
    removeFromCart,
    setDeliveryMethod,
    syncCart,
  } = useCart();

  // The cart lives in localStorage, so it can be minutes (or days) old. Refresh
  // it once per mount: a seller may have changed the price, the selling type or
  // the local delivery charge since the item was added.
  const [syncNotice, setSyncNotice] = useState<string | null>(null);
  const didSync = useRef(false);

  useEffect(() => {
    if (!ready || didSync.current || items.length === 0) return;
    didSync.current = true;

    void syncCart().then((result) => {
      if (!result) return;
      if (result.removed > 0) {
        setSyncNotice(
          `${result.removed} item${result.removed === 1 ? '' : 's'} removed — no longer available from the store.`,
        );
      } else if (result.updated > 0) {
        setSyncNotice('Prices and delivery options updated from the store.');
      }
    });
  }, [ready, items.length, syncCart]);

  const undeliverable = groups.filter((group) => !group.deliverable);

  const singleGroup = groups.length === 1 ? groups[0] : null;
  const standardGap = groups
    .filter((group) => group.method === 'standard' && group.deliveryCharge > 0)
    .reduce<number | null>((smallest, group) => {
      const gap = FREE_DELIVERY_THRESHOLD - group.subtotal;
      return smallest === null || gap < smallest ? gap : smallest;
    }, null);

  /* ------------------------------ Loading ------------------------------- */
  if (!ready) {
    return (
      <div>
        <div className="h-8 w-48 animate-pulse rounded bg-stone-100" aria-hidden />
        <div className="mt-6 grid gap-6 lg:grid-cols-[1fr_22rem]">
          <div className="h-64 animate-pulse rounded-xl bg-stone-100" aria-hidden />
          <div className="h-48 animate-pulse rounded-xl bg-stone-100" aria-hidden />
        </div>
        <p className="sr-only">Loading your cart…</p>
      </div>
    );
  }

  /* ------------------------------- Empty -------------------------------- */
  if (items.length === 0) {
    return (
      <div className="mx-auto max-w-md py-16 text-center">
        <span className="text-4xl" aria-hidden>
          🛒
        </span>
        <h1 className="mt-4 text-2xl font-bold tracking-tight text-ink">Your cart is empty</h1>
        <p className="mt-2 text-sm text-ink-mute">
          Add a few products and they will show up here, ready for checkout.
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-3">
          <Link href="/search" className="btn-primary">
            Shop Now
          </Link>
          <Link href="/" className="btn-secondary">
            Back to home
          </Link>
        </div>
      </div>
    );
  }

  /* ------------------------------- Cart -------------------------------- */
  return (
    <>
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h1 className="text-2xl font-bold tracking-tight text-ink">Your cart</h1>
        <p className="text-sm text-ink-mute">
          {cartCount} item{cartCount === 1 ? '' : 's'}
        </p>
      </div>

      {syncNotice && (
        <p
          role="status"
          className="mt-4 rounded-lg border border-gold-200 bg-gold-50 px-4 py-2 text-xs font-medium text-gold-900"
        >
          {syncNotice}
        </p>
      )}

      <div className="mt-6 grid items-start gap-8 lg:grid-cols-[1fr_22rem]">
        {/* ---------------------------- Items ---------------------------- */}
        <div className="space-y-6">
          {groups.map((group) => (
            <section key={group.sellerId} className="card overflow-hidden">
              <header className="flex flex-wrap items-center justify-between gap-2 border-b border-stone-200 bg-stone-50 px-4 py-3">
                <p className="text-sm font-semibold text-ink">
                  Sold by <span className="text-brand-700">{group.storeName}</span>
                </p>
                <p className="text-xs text-ink-mute">
                  {formatPrice(group.subtotal)} goods · {METHOD_LABEL[group.method]}
                </p>
              </header>

              <ul className="divide-y divide-stone-200">
                {group.items.map((item) => {
                  const image = item.image ?? primaryImage(item.images);
                  const cap = item.stock !== null && item.stock > 0 ? item.stock : 99;

                  return (
                    <li key={item.id} className="flex gap-4 p-4">
                      {/* Image */}
                      <Link
                        href={item.slug ? `/product/${item.slug}` : '/search'}
                        className="relative h-20 w-20 shrink-0 overflow-hidden rounded-lg bg-stone-100"
                        aria-label={item.name}
                      >
                        {image ? (
                          <Image
                            src={image}
                            alt={item.name}
                            fill
                            sizes="80px"
                            className="object-cover"
                          />
                        ) : (
                          <span className="grid h-full place-items-center text-xl text-stone-300" aria-hidden>
                            🛍️
                          </span>
                        )}
                      </Link>

                      {/* Details */}
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div className="min-w-0">
                            <Link
                              href={item.slug ? `/product/${item.slug}` : '/search'}
                              className="line-clamp-2 text-sm font-semibold text-ink hover:text-brand-700"
                            >
                              {item.name}
                            </Link>
                            <p className="mt-1 text-sm">
                              <span className="font-semibold text-ink">
                                {formatPrice(item.price)}
                              </span>
                              {item.mrp && item.mrp > item.price && (
                                <span className="ml-2 text-xs text-ink-mute line-through">
                                  {formatPrice(item.mrp)}
                                </span>
                              )}
                            </p>
                          </div>

                          <p className="text-sm font-bold text-ink">
                            {formatPrice(item.price * item.qty)}
                          </p>
                        </div>

                        {item.stock !== null && item.stock <= 10 && (
                          <p className="mt-1 text-xs text-gold-800">
                            Only {item.stock} left in stock
                          </p>
                        )}

                        <div className="mt-3 flex flex-wrap items-center gap-3">
                          {/* Qty stepper */}
                          <div className="inline-flex items-center rounded-lg border border-stone-300">
                            <button
                              type="button"
                              onClick={() => updateQty(item.id, item.qty - 1)}
                              aria-label={`Decrease quantity of ${item.name}`}
                              className="grid h-9 w-9 place-items-center text-base text-ink-soft hover:bg-stone-50"
                            >
                              −
                            </button>
                            <span
                              aria-live="polite"
                              className="grid h-9 w-10 place-items-center border-x border-stone-300 text-sm font-medium text-ink"
                            >
                              {item.qty}
                            </span>
                            <button
                              type="button"
                              onClick={() => updateQty(item.id, item.qty + 1)}
                              disabled={item.qty >= cap}
                              aria-label={`Increase quantity of ${item.name}`}
                              className="grid h-9 w-9 place-items-center text-base text-ink-soft hover:bg-stone-50 disabled:opacity-40"
                            >
                              +
                            </button>
                          </div>

                          <button
                            type="button"
                            onClick={() => removeFromCart(item.id)}
                            className="text-xs font-semibold text-red-700 hover:underline"
                          >
                            Remove
                          </button>
                        </div>
                      </div>
                    </li>
                  );
                })}
              </ul>

              <div className="border-t border-stone-200 bg-stone-50/60 px-4 py-3">
                {group.deliverable ? (
                  <DeliveryOptions
                    options={group.options}
                    subtotal={group.subtotal}
                    method={group.method}
                    onChange={(method) => setDeliveryMethod(group.sellerId, method)}
                    idPrefix={`cart-delivery-${group.sellerId}`}
                  />
                ) : (
                  <p className="text-xs font-medium text-red-700" role="alert">
                    This store has no delivery option for these items right now. Remove them to
                    continue.
                  </p>
                )}
              </div>
            </section>
          ))}

          <Link href="/search" className="inline-block text-sm font-medium text-brand-700 hover:underline">
            ← Continue shopping
          </Link>
        </div>

        {/* --------------------------- Summary --------------------------- */}
        <aside className="card sticky top-20 p-5">
          <h2 className="text-sm font-bold uppercase tracking-wide text-ink-mute">Order summary</h2>

          <dl className="mt-4 space-y-2 text-sm">
            <div className="flex justify-between">
              <dt className="text-ink-soft">Subtotal</dt>
              <dd className="font-medium text-ink">{formatPrice(subtotal)}</dd>
            </div>

            {singleGroup ? (
              <div className="flex justify-between">
                <dt className="text-ink-soft">Delivery · {METHOD_LABEL[singleGroup.method]}</dt>
                <dd className="font-medium text-ink">
                  {singleGroup.deliveryCharge === 0 ? (
                    <span className="text-brand-700">FREE</span>
                  ) : (
                    formatPrice(singleGroup.deliveryCharge)
                  )}
                </dd>
              </div>
            ) : (
              groups.map((group) => (
                <div key={group.sellerId} className="flex justify-between gap-3">
                  <dt className="min-w-0 truncate text-ink-soft">
                    Delivery · {group.storeName}
                  </dt>
                  <dd className="shrink-0 font-medium text-ink">
                    {group.deliveryCharge === 0 ? (
                      <span className="text-brand-700">FREE</span>
                    ) : (
                      formatPrice(group.deliveryCharge)
                    )}
                  </dd>
                </div>
              ))
            )}

            <div className="flex justify-between border-t border-stone-200 pt-3 text-base">
              <dt className="font-semibold text-ink">Total</dt>
              <dd className="font-bold text-ink">{formatPrice(grandTotal)}</dd>
            </div>
          </dl>

          {standardGap !== null && standardGap > 0 && (
            <p className="mt-3 rounded-lg bg-brand-50 px-3 py-2 text-xs text-brand-800">
              Add {formatPrice(standardGap)} more for free standard delivery.
            </p>
          )}

          <p className="mt-3 text-xs text-ink-mute">
            {deliveryFee === 0
              ? 'No delivery charge on this order.'
              : `${formatPrice(deliveryFee)} total delivery across ${groups.length} store${groups.length === 1 ? '' : 's'}.`}
          </p>

          <button
            type="button"
            onClick={() => router.push('/checkout')}
            disabled={items.length === 0 || undeliverable.length > 0}
            className="btn-primary mt-4 w-full"
          >
            Proceed to Checkout
          </button>

          <p className="mt-3 text-center text-xs text-ink-mute">
            Secure checkout · All prices include GST where applicable
          </p>
        </aside>
      </div>
    </>
  );
}
