'use client';

/**
 * Local availability panel on the product page.
 *
 * Everything rendered here comes from *public* columns. The exact pickup point
 * is requested from `getLocalPickupDetails()` — a Server Action — only after
 * the viewer is known to be signed in (or the seller opted into public pickup
 * details). That is why no address reaches the page source for a logged-out
 * visitor.
 */

import { useEffect, useRef, useState, useTransition } from 'react';
import Link from 'next/link';
import { getLocalPickupDetails } from '@/lib/actions/local';
import { citySlug, citiesMatch } from '@/lib/local';
import type { LocalDetailsResult, LocalViewerState, SellingType } from '@/lib/types';

export interface LocalSellingBoxProps {
  productId: string;
  productSlug: string;
  sellingType: SellingType;
  localCity: string | null;
  /** Seller opted into showing the pickup point to logged-out shoppers. */
  showAddressPublicly: boolean;
  /** Resolved by the parent after mount; null while loading. */
  viewer: LocalViewerState | null;
}

type DetailsState =
  | { status: 'idle' }
  | { status: 'loading' }
  | { status: 'error'; requiresLogin: boolean; message: string }
  | { status: 'ready'; data: Extract<LocalDetailsResult, { ok: true }>['data'] };

export function LocalSellingBox({
  productId,
  productSlug,
  sellingType,
  localCity,
  showAddressPublicly,
  viewer,
}: LocalSellingBoxProps) {
  const [details, setDetails] = useState<DetailsState>({ status: 'idle' });
  const [pending, startTransition] = useTransition();
  const autoRequested = useRef(false);

  // Show the address without an extra click when the viewer is allowed to see
  // it: signed-in buyers always, logged-out shoppers only when the seller
  // opted into public pickup details.
  useEffect(() => {
    if (sellingType === 'all_india') return;
    if (autoRequested.current || !viewer) return;
    if (!viewer.authenticated && !showAddressPublicly) return;
    autoRequested.current = true;

    setDetails({ status: 'loading' });
    getLocalPickupDetails(productId)
      .then((result) => {
        if (result.ok) {
          setDetails({ status: 'ready', data: result.data });
        } else {
          setDetails({
            status: 'error',
            requiresLogin: result.requiresLogin,
            message: result.error,
          });
        }
      })
      .catch(() => {
        setDetails({
          status: 'error',
          requiresLogin: false,
          message: 'We could not load the pickup details. Please try again.',
        });
      });
  }, [viewer, showAddressPublicly, productId, sellingType]);

  if (sellingType === 'all_india') {
    return (
      <div className="mt-5 rounded-xl border border-stone-200 bg-stone-50 px-4 py-3 text-sm">
        <p className="font-medium text-ink">
          <span aria-hidden>🚚</span> Ships All India <span className="mx-1 text-ink-mute">|</span>
          <span className="font-normal text-ink-soft">Delivery in 3-5 days</span>
        </p>
      </div>
    );
  }

  const city = localCity?.trim() || '';
  const cityHref = `/city/${citySlug(city)}`;
  const buyerCity = viewer?.buyerCity ?? null;

  // Local Only: a buyer whose saved city is different cannot order this item.
  const cityMismatch =
    sellingType === 'local_only' && Boolean(city) && Boolean(buyerCity) && !citiesMatch(buyerCity, city);

  function toggleDetails() {
    if (details.status === 'ready') {
      setDetails({ status: 'idle' });
      return;
    }

    startTransition(async () => {
      setDetails({ status: 'loading' });
      try {
        const result = await getLocalPickupDetails(productId);
        if (result.ok) {
          setDetails({ status: 'ready', data: result.data });
        } else {
          setDetails({
            status: 'error',
            requiresLogin: result.requiresLogin,
            message: result.error,
          });
        }
      } catch {
        setDetails({
          status: 'error',
          requiresLogin: false,
          message: 'We could not load the pickup details. Please try again.',
        });
      }
    });
  }

  return (
    <div className="mt-5 rounded-xl border border-brand-200 bg-brand-50 px-4 py-4">
      {sellingType === 'local_only' ? (
        <>
          <p className="text-sm font-semibold text-brand-900">
            <span aria-hidden>📍</span> Available Locally in {city}
          </p>
          <p className="mt-1 text-sm text-brand-800">
            Pickup / Delivery available in {city} only.
          </p>
        </>
      ) : (
        <>
          <p className="text-sm font-medium text-ink">
            <span aria-hidden>🚚</span> Ships All India
          </p>
          <p className="mt-1 text-sm text-brand-800">
            <span aria-hidden>📍</span> Local Pickup Also Available in {city} —{' '}
            <button
              type="button"
              onClick={toggleDetails}
              disabled={pending}
              className="font-semibold text-brand-700 underline underline-offset-2 hover:text-brand-800"
            >
              {details.status === 'ready' ? 'Hide Details' : 'View Details'}
            </button>
          </p>
        </>
      )}

      {sellingType === 'local_only' && (
        <button
          type="button"
          onClick={toggleDetails}
          disabled={pending}
          className="btn-secondary mt-3 h-9 px-3 text-xs"
        >
          {details.status === 'ready' ? 'Hide Pickup Details' : 'View Pickup Details'}
        </button>
      )}

      {city && (
        <p className="mt-3 text-xs">
          <Link href={cityHref} className="font-medium text-brand-700 hover:underline">
            See all shops in {city} →
          </Link>
        </p>
      )}

      {/* ------------------------- Details result ------------------------- */}
      {(details.status === 'loading' || pending) && (
        <p className="mt-3 text-xs text-ink-mute">Loading pickup details…</p>
      )}

      {details.status === 'error' && (
        <div className="mt-3 rounded-lg border border-stone-200 bg-white px-3 py-3">
          <p className="text-sm text-ink-soft">{details.message}</p>
          {details.requiresLogin && (
            <Link
              href={`/login?next=${encodeURIComponent(`/product/${productSlug}`)}`}
              className="btn-primary mt-2 h-9 px-4 text-xs"
            >
              Login
            </Link>
          )}
        </div>
      )}

      {details.status === 'ready' && (
        <dl className="mt-3 space-y-2 rounded-lg border border-stone-200 bg-white px-3 py-3 text-sm">
          <div>
            <dt className="text-xs font-medium uppercase tracking-wide text-ink-mute">Pickup address</dt>
            <dd className="mt-0.5 whitespace-pre-line text-ink">{details.data.localAddress}</dd>
          </div>
          {details.data.localPhoneMasked && (
            <div>
              <dt className="text-xs font-medium uppercase tracking-wide text-ink-mute">Phone</dt>
              <dd className="mt-0.5 font-mono text-ink">{details.data.localPhoneMasked}</dd>
            </div>
          )}
          {details.data.deliveryLabel && (
            <div>
              <dt className="text-xs font-medium uppercase tracking-wide text-ink-mute">Local delivery</dt>
              <dd className="mt-0.5 text-ink">
                {details.data.deliveryLabel}
                {details.data.radiusLabel ? ` · ${details.data.radiusLabel}` : ''}
              </dd>
            </div>
          )}
        </dl>
      )}

      {/* ----------------------- Different-city block --------------------- */}
      {cityMismatch && (
        <div className="mt-3 rounded-lg border border-red-200 bg-red-50 px-3 py-3">
          <p className="text-sm font-medium text-red-800">
            This seller sells only in {city}. Browse similar products in your city.
          </p>
          <Link
            href={cityHref}
            className="mt-2 inline-block text-sm font-semibold text-red-800 underline underline-offset-2"
          >
            See shops in {city} →
          </Link>
        </div>
      )}
    </div>
  );
}
