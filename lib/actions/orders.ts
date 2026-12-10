'use server';

/**
 * Order placement.
 *
 * A multi-seller cart becomes ONE order row per seller (see the schema comment
 * on `public.orders`), with the cart's single delivery charge added to the
 * first order so that the sum of order totals equals what the buyer saw in
 * the cart summary.
 *
 * Prices are re-read from the database — the client only sends product ids and
 * quantities, never money.
 */

import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { createSupabaseServerClient } from '@/lib/supabaseServer';
import { getCurrentUser } from '@/lib/auth/session';
import { isSupabaseConfigured } from '@/lib/env';
import { deliveryFeeFor } from '@/lib/cart';
import { citiesMatch } from '@/lib/local';
import type { ActionResult } from '@/lib/types';

/* -------------------------------------------------------------------------- */
/*  Validation                                                               */
/* -------------------------------------------------------------------------- */

const addressSchema = z.object({
  full_name: z.string().trim().min(2, 'Enter the recipient name.').max(80),
  phone: z
    .string()
    .trim()
    .regex(/^[6-9]\d{9}$/, 'Enter a valid 10-digit Indian mobile number.'),
  line1: z.string().trim().min(5, 'Enter the street address.').max(200),
  line2: z.string().trim().max(200).optional(),
  city: z.string().trim().min(2, 'Enter the city.').max(80),
  state: z.string().trim().min(2, 'Enter the state.').max(80),
  pincode: z.string().trim().regex(/^\d{6}$/, 'Enter a valid 6-digit PIN code.'),
  country: z.string().trim().max(80).optional(),
});

const placeOrderSchema = z.object({
  items: z
    .array(
      z.object({
        product_id: z.string().uuid('One of the cart items is invalid.'),
        qty: z.coerce.number().int().min(1).max(99),
      }),
    )
    .min(1, 'Your cart is empty.'),
  address: addressSchema,
  paymentMethod: z.enum(['cod', 'upi', 'card', 'netbanking']).default('cod'),
});

export type PlaceOrderInput = z.input<typeof placeOrderSchema>;

/** Numeric columns come back as strings from PostgREST. */
function toMoney(value: number | string): number {
  const amount = Number(value);
  return Number.isFinite(amount) ? Math.round(amount * 100) / 100 : 0;
}

interface ProductRow {
  id: string;
  name: string;
  price: number | string;
  stock: number;
  seller_id: string;
  is_approved: boolean;
  is_active: boolean;
  selling_type: 'all_india' | 'local_only' | 'both';
  local_city: string | null;
}

/* -------------------------------------------------------------------------- */
/*  Action                                                                   */
/* -------------------------------------------------------------------------- */

export async function placeOrder(
  input: PlaceOrderInput,
): Promise<ActionResult<{ orderIds: string[]; total: number }>> {
  if (!isSupabaseConfigured) {
    return { ok: false, error: 'The marketplace database is not connected yet.' };
  }

  const user = await getCurrentUser();
  if (!user) {
    return { ok: false, error: 'Please sign in to place your order.' };
  }

  const parsed = placeOrderSchema.safeParse(input);
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    return {
      ok: false,
      error: issue?.message ?? 'Please check your order details.',
      fieldErrors: issue?.path
        ? { [issue.path.join('.')]: issue.message }
        : undefined,
    };
  }

  const { items, address, paymentMethod } = parsed.data;

  // A product can appear twice if the UI ever adds duplicates — merge them.
  const wanted = new Map<string, number>();
  for (const item of items) {
    wanted.set(item.product_id, (wanted.get(item.product_id) ?? 0) + item.qty);
  }

  const db = await createSupabaseServerClient();

  const { data, error: productsError } = await db
    .from('products')
    .select('id, name, price, stock, seller_id, is_approved, is_active, selling_type, local_city')
    .in('id', [...wanted.keys()]);

  if (productsError) {
    return { ok: false, error: 'We could not verify your items. Please try again.' };
  }

  const products = new Map(
    ((data ?? []) as ProductRow[]).map((row) => [row.id, row] as const),
  );

  // seller_id -> lines for that seller's order.
  const groups = new Map<
    string,
    { lines: { product_id: string; qty: number; price: number }[]; subtotal: number }
  >();

  for (const [productId, qty] of wanted) {
    const product = products.get(productId);

    if (!product || !product.is_approved || !product.is_active) {
      return {
        ok: false,
        error: 'One of the items in your cart is no longer available. Please remove it and retry.',
      };
    }

    if (typeof product.stock === 'number' && product.stock < qty) {
      return {
        ok: false,
        error: `Only ${product.stock} left of “${product.name}”. Please update the quantity.`,
      };
    }

    // Local Only listings can only be delivered inside the seller's city. This
    // is the authoritative check — the product page only disables the button.
    if (product.selling_type === 'local_only') {
      const city = product.local_city ?? 'the seller’s city';
      if (!product.local_city || !citiesMatch(address.city, product.local_city)) {
        return {
          ok: false,
          error: `“${product.name}” is available only in ${city}. Change the delivery city to continue.`,
          fieldErrors: { 'address.city': `This seller sells only in ${city}.` },
        };
      }
    }

    const price = toMoney(product.price);
    const group = groups.get(product.seller_id) ?? { lines: [], subtotal: 0 };

    group.lines.push({ product_id: productId, qty, price });
    group.subtotal = Math.round((group.subtotal + price * qty) * 100) / 100;
    groups.set(product.seller_id, group);
  }

  // Delivery is charged once per cart, on the first seller's order.
  const cartSubtotal = [...groups.values()].reduce((sum, group) => sum + group.subtotal, 0);
  const shipping = deliveryFeeFor(cartSubtotal);

  const orderIds: string[] = [];
  let overallTotal = 0;
  let isFirst = true;

  for (const [sellerId, group] of groups) {
    const total = Math.round((group.subtotal + (isFirst ? shipping : 0)) * 100) / 100;

    const { data: order, error: orderError } = await db
      .from('orders')
      .insert({
        buyer_id: user.id,
        seller_id: sellerId,
        total,
        status: 'pending',
        payment_method: paymentMethod,
        address: {
          full_name: address.full_name,
          phone: address.phone,
          line1: address.line1,
          line2: address.line2 ?? '',
          city: address.city,
          state: address.state,
          pincode: address.pincode,
          country: address.country ?? 'India',
        },
      })
      .select('id')
      .single();

    if (orderError || !order) {
      console.error('[orders.placeOrder] insert order failed:', orderError?.message);
      return { ok: false, error: 'We could not create your order. Please try again.' };
    }

    const orderId = (order as { id: string }).id;

    const { error: itemsError } = await db.from('order_items').insert(
      group.lines.map((line) => ({
        order_id: orderId,
        product_id: line.product_id,
        qty: line.qty,
        price: line.price,
      })),
    );

    if (itemsError) {
      console.error('[orders.placeOrder] insert items failed:', itemsError.message);
      return {
        ok: false,
        error: 'We could not save the items in your order. Please contact support.',
      };
    }

    orderIds.push(orderId);
    overallTotal = Math.round((overallTotal + total) * 100) / 100;
    isFirst = false;
  }

  revalidatePath('/orders');

  return { ok: true, data: { orderIds, total: overallTotal } };
}
