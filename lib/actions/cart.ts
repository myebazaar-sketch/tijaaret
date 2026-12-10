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
import type { ActionResult, LocalDeliveryType, SellingType } from '@/lib/types';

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
  /** Rupees the seller charges for local delivery. 0 = FREE. */
  local_delivery_charge: number;
  /** Rupees the seller charges to ship this product. 0 = FREE. */
  shipping_charge: number;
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
  local_delivery_charge: number | string | null;
  shipping_charge: number | string | null;
  /** PostgREST returns a to-one join as an object (or a 1-item array). */
  seller: { store_name: string } | { store_name: string }[] | null;
}

function storeNameOf(seller: ProductRow['seller']): string {
  if (!seller) return 'Store';
  if (Array.isArray(seller)) return seller[0]?.store_name ?? 'Store';
  return seller.store_name ?? 'Store';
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

  const { data, error } = await db
    .from('products')
    .select(
      `id, name, price, mrp, stock, images, seller_id, is_approved, is_active,
       selling_type, local_city, local_delivery_type, local_delivery_charge,
       shipping_charge, seller:sellers!products_seller_id_fkey ( store_name )`,
    )
    .in('id', parsed.data);

  if (error) {
    console.error('[cart.getCartFacts] query failed:', error.message);
    return { ok: false, error: 'We could not refresh your cart. Please reload the page.' };
  }

  const facts = ((data ?? []) as ProductRow[]).map<CartFact>((row) => ({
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
    local_delivery_charge: toMoney(row.local_delivery_charge),
    shipping_charge: toMoney(row.shipping_charge),
    available: row.is_approved && row.is_active && row.stock > 0,
  }));

  return { ok: true, data: facts };
}
