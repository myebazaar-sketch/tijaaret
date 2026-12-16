'use server';

/**
 * Live product facts for the items already sitting in the browser cart.
 *
 * WHY THIS EXISTS
 *   The cart is stored in localStorage, so every row is a *snapshot* taken when
 *   the buyer clicked "Add to cart". A seller can change the price, the selling
 *   type or the local delivery charge afterwards. Without this action the cart
 *   keeps showing the old numbers (e.g. "Standard ₹49" for a listing that has
 *   since become Local Only) and `/checkout` fails with a delivery mismatch.
 *
 * WHAT IT RETURNS
 *   Only the buyer-facing columns. `local_address` and `local_phone` are
 *   deliberately NOT selected: the logged-out role cannot read them, and the
 *   cart has no business holding them.
 */

import { z } from 'zod';
import { createSupabaseServerClient } from '@/lib/supabaseServer';
import { isSupabaseConfigured } from '@/lib/env';
import { shippingRatesFromRow, type SellerShippingRow } from '@/lib/cart';
import type {
  ActionResult,
  LocalDeliveryType,
  SellerShippingRates,
  SellingType,
} from '@/lib/types';

/** Everything the cart needs to re-price and re-resolve a delivery method. */
export interface CartFact {
  id: string;
  name: string;
  price: number;
  mrp: number | null;
  stock: number;
  images: string[];
  seller_id: string;
  store_name: string;
  selling_type: SellingType;
  local_city: string | null;
  local_delivery_type: LocalDeliveryType | null;
  /** The one delivery price for this listing. 0 = FREE. */
  delivery_charge: number;
  /** Seller-level cart-value standard shipping slabs (null before migration). */
  shipping_rates: SellerShippingRates | null;
  /** False when the listing was paused, unapproved, deleted or sold out. */
  available: boolean;
}

const idsSchema = z.array(z.string().uuid()).min(1).max(50);

interface ProductRow {
  id: string;
  name: string;
  price: number | string;
  mrp: number | string | null;
  stock: number;
  images: string[] | null;
  seller_id: string;
  is_approved: boolean;
  is_active: boolean;
  selling_type: SellingType;
  local_city: string | null;
  local_delivery_type: LocalDeliveryType | null;
  delivery_charge: number | string | null;
  /** PostgREST returns a to-one join as an object (or a 1-item array). */
  seller: (SellerShippingRow & { store_name: string })[] | (SellerShippingRow & { store_name: string }) | null;
}

function sellerOf(seller: ProductRow['seller']) {
  if (!seller) return null;
  return Array.isArray(seller) ? (seller[0] ?? null) : seller;
}

function storeNameOf(seller: ProductRow['seller']): string {
  return sellerOf(seller)?.store_name ?? 'Store';
}

function toMoney(value: number | string | null): number {
  const amount = Number(value);
  return Number.isFinite(amount) ? Math.round(amount * 100) / 100 : 0;
}

export async function getCartFacts(ids: string[]): Promise<ActionResult<CartFact[]>> {
  // Nothing to refresh is a success, not an error — the cart may be empty.
  if (!ids.length) return { ok: true, data: [] };
  if (!isSupabaseConfigured) return { ok: false, error: 'The marketplace database is not connected.' };

  const parsed = idsSchema.safeParse(ids);
  if (!parsed.success) return { ok: true, data: [] };

  const db = await createSupabaseServerClient();

  const productSelect = (withShipping: boolean) => `id, name, price, mrp, stock, images, seller_id, is_approved, is_active,
       selling_type, local_city, local_delivery_type, delivery_charge,
       seller:sellers!products_seller_id_fkey ( store_name${
         withShipping
           ? ', shipping_rate_under_100, shipping_rate_100_499, shipping_rate_500_999, shipping_rate_1000_plus'
           : ''
       } )`;

  let result = await db
    .from('products')
    .select(productSelect(true))
    .in('id', parsed.data);

  // Before supabase/seller-shipping-slabs.sql, fall back to the old columns.
  if (result.error?.code === '42703') {
    result = await db.from('products').select(productSelect(false)).in('id', parsed.data);
  }

  const { data, error } = result;

  if (error) {
    console.error('[cart.getCartFacts] query failed:', error.message);
    return { ok: false, error: 'We could not refresh your cart. Please reload the page.' };
  }

  const facts = ((data ?? []) as unknown as ProductRow[]).map<CartFact>((row) => {
    const seller = sellerOf(row.seller);
    return {
      id: row.id,
      name: row.name,
      price: toMoney(row.price),
      mrp: row.mrp === null ? null : toMoney(row.mrp),
      stock: row.stock,
      images: Array.isArray(row.images) ? row.images.filter(Boolean) : [],
      seller_id: row.seller_id,
      store_name: storeNameOf(row.seller),
      selling_type: row.selling_type ?? 'all_india',
      local_city: row.local_city,
      local_delivery_type: row.local_delivery_type,
      delivery_charge: toMoney(row.delivery_charge),
      shipping_rates: shippingRatesFromRow(seller),
      available: row.is_approved && row.is_active && row.stock > 0,
    };
  });

  return { ok: true, data: facts };
}
