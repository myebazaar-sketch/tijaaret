'use client';

/**
 * Purchase block on the product page.
 *
 * Combines the local-availability panel with the cart buttons so both share a
 * single "who is looking?" lookup. Buy Now is disabled when a Local Only
 * listing cannot be bought by a buyer whose saved city is different.
 */

import { useEffect, useState } from 'react';
import { getLocalViewerState } from '@/lib/actions/local';
import { citiesMatch } from '@/lib/local';
import { AddToCartButtons } from '@/components/AddToCartButtons';
import { LocalSellingBox } from '@/components/product/LocalSellingBox';
import type { CartProductInput } from '@/context/CartContext';
import type { LocalViewerState, SellingType } from '@/lib/types';

export function ProductPurchaseActions({
  product,
  stock,
  sellingType,
  localCity,
  showAddressPublicly,
}: {
  product: CartProductInput;
  stock: number;
  sellingType: SellingType;
  localCity: string | null;
  showAddressPublicly: boolean;
}) {
  const [viewer, setViewer] = useState<LocalViewerState | null>(null);

  useEffect(() => {
    let active = true;
    getLocalViewerState()
      .then((state) => {
        if (active) setViewer(state);
      })
      .catch(() => {
        // A failed lookup simply leaves the buyer unblocked; checkout re-checks.
      });
    return () => {
      active = false;
    };
  }, []);

  const buyNowBlocked =
    sellingType === 'local_only' &&
    Boolean(localCity) &&
    Boolean(viewer?.buyerCity) &&
    !citiesMatch(viewer?.buyerCity, localCity);

  return (
    <>
      <LocalSellingBox
        productId={product.id}
        productSlug={product.slug}
        sellingType={sellingType}
        localCity={localCity}
        showAddressPublicly={showAddressPublicly}
        viewer={viewer}
      />
      <AddToCartButtons product={product} stock={stock} buyNowBlocked={buyNowBlocked} />
    </>
  );
}
