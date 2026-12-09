/**
 * Cart contract shared by the client provider (`context/CartContext.tsx`) and
 * the server action that turns a cart into orders (`lib/actions/orders.ts`).
 *
 * This file is intentionally framework-free (no 'use client' / 'use server') so
 * both sides can import it. It does NOT store anything — localStorage lives
 * exclusively in the provider.
 */

/** The only localStorage key the app ever reads or writes for the cart. */
export const CART_STORAGE_KEY = 'tijaaret_cart';

/** Delivery is free from this cart subtotal (inclusive). */
export const FREE_DELIVERY_THRESHOLD = 999;

/** Flat delivery charge below the free-delivery threshold. */
export const DELIVERY_FEE = 49;

/** The one and only cart item shape. */
export interface CartItem {
  id: string;
  product_id: string;
  name: string;
  slug: string;
  price: number;
  mrp: number | null;
  image: string | null;
  images: string[];
  seller_id: string;
  store_name: string;
  qty: number;
  /** Stock snapshot at add-time; used to cap the qty stepper. */
  stock: number | null;
}

/** What a product page hands to `addToCart()`. */
export interface CartProductInput {
  id: string;
  name: string;
  slug: string;
  price: number;
  mrp?: number | null;
  images?: string[] | null;
  seller_id: string;
  store_name: string;
  stock?: number | null;
}

/** ₹0 for an empty cart, free above ₹999, otherwise ₹49. */
export function deliveryFeeFor(subtotal: number): number {
  if (subtotal <= 0) return 0;
  return subtotal >= FREE_DELIVERY_THRESHOLD ? 0 : DELIVERY_FEE;
}
