'use client';

/**
 * Replaces the buy box on a used listing.
 *
 * There is deliberately no "Add to cart" / "Buy now" here: a second-hand item
 * is inspected and paid for in person. The buyer reveals the seller's address
 * and (masked) phone through the same privacy-checked Server Action the local
 * selling flow uses.
 */

import { useState, useTransition } from 'react';
import Link from 'next/link';
import { getLocalPickupDetails } from '@/lib/actions/local';
import type { LocalDetailsResult } from '@/lib/types';

export function UsedItemContact({
  productId,
  city,
  loginHref,
}: {
  productId: string;
  city: string | null;
  loginHref: string;
}) {
  const [details, setDetails] = useState<LocalDetailsResult | null>(null);
  const [pending, startTransition] = useTransition();

  function reveal() {
    startTransition(async () => {
      try {
        const result = await getLocalPickupDetails(productId);
        setDetails(result);
      } catch {
        setDetails({
          ok: false,
          requiresLogin: false,
          error: 'Contact details are unavailable right now.',
        });
      }
    });
  }

  return (
    <section className="mt-6 rounded-xl border border-gold-200 bg-gold-50/60 p-5">
      <h2 className="text-sm font-bold text-ink">Buy from the owner — in person</h2>
      <p className="mt-1 text-xs leading-relaxed text-ink-mute">
        This is a used item, so it is not sold through the cart. Inspect it, agree a price and pay
        the seller directly{city ? ` in ${city}` : ''}.
      </p>

      {details?.ok ? (
        <div className="mt-3 space-y-1 rounded-lg border border-stone-200 bg-white p-3 text-sm text-ink-soft">
          <p className="font-semibold text-ink">{details.data.localCity}</p>
          <p className="whitespace-pre-line">{details.data.localAddress}</p>
          {details.data.localPhoneMasked && (
            <p>
              Phone: <span className="font-medium text-ink">{details.data.localPhoneMasked}</span>
            </p>
          )}
        </div>
      ) : (
        <div className="mt-3 flex flex-wrap gap-2">
          <button type="button" onClick={reveal} disabled={pending} className="btn-primary">
            {pending ? 'Loading…' : 'Show seller contact'}
          </button>
          <Link href="#comments" className="btn-secondary">
            Ask a question
          </Link>
        </div>
      )}

      {details && !details.ok && (
        <p className="mt-2 text-xs text-red-700">
          {details.requiresLogin ? (
            <Link href={loginHref} className="font-semibold underline">
              {details.error}
            </Link>
          ) : (
            details.error
          )}
        </p>
      )}
    </section>
  );
}
