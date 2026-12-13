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
import { after } from 'next/server';
import { z } from 'zod';
import { createSupabaseServerClient, type DbClient } from '@/lib/supabaseServer';
import { getCurrentUser } from '@/lib/auth/session';
import { isSupabaseConfigured } from '@/lib/env';
import { emailOrderPlaced } from '@/lib/email/order-emails';
import {
  deliveryChargeFor,
  deliveryOptionsFor,
  isDeliveryMethodAvailable,
  resolveDeliveryMethod,
  type DeliveryMethod,
} from '@/lib/cart';
import { citiesMatch } from '@/lib/local';
import type { ActionResult, LocalDeliveryType, SellingType } from '@/lib/types';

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
  /** One choice per store; the server re-checks it and prices it itself. */
  delivery: z
    .array(
      z.object({
        seller_id: z.string().uuid(),
        method: z.enum(['pickup', 'local_delivery', 'standard']),
      }),
    )
    .max(20)
    .optional(),
  /** Copy the delivery address into the buyer's address book. */
  saveAddress: z.boolean().optional().default(false),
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
  selling_type: SellingType;
  local_city: string | null;
  local_address: string | null;
  local_phone: string | null;
  local_delivery_type: LocalDeliveryType | null;
  delivery_charge: number | string | null;
}

type AddressPayload = z.infer<typeof addressSchema>;

/**
 * Copies a checkout address into the buyer's address book (best effort).
 * Duplicate house+street+PIN pairs are skipped. Missing tables (before the
 * addresses migration is applied) and other failures never fail the order.
 */
async function rememberAddress(
  db: DbClient,
  buyerId: string,
  address: AddressPayload,
): Promise<void> {
  try {
    const { data: existing } = await db
      .from('addresses')
      .select('id')
      .eq('user_id', buyerId)
      .eq('line1', address.line1)
      .eq('pincode', address.pincode)
      .maybeSingle();

    if (existing) return;

    const { count } = await db
      .from('addresses')
      .select('id', { count: 'exact', head: true })
      .eq('user_id', buyerId);

    const { error } = await db.from('addresses').insert({
      user_id: buyerId,
      label: 'Home',
      full_name: address.full_name,
      phone: address.phone,
      line1: address.line1,
      line2: address.line2 ?? null,
      city: address.city,
      state: address.state,
      pincode: address.pincode,
      country: address.country ?? 'India',
      is_default: (count ?? 0) === 0,
    });

    if (error && !/relation .* does not exist/i.test(error.message)) {
      console.error('[orders.rememberAddress]', error.message);
    }
  } catch (error) {
    console.error('[orders.rememberAddress]', error);
  }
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
  const delivery = parsed.data.delivery ?? [];

  // A product can appear twice if the UI ever adds duplicates — merge them.
  const wanted = new Map<string, number>();
  for (const item of items) {
    wanted.set(item.product_id, (wanted.get(item.product_id) ?? 0) + item.qty);
  }

  const db = await createSupabaseServerClient();

  const { data, error: productsError } = await db
    .from('products')
    .select(
      'id, name, price, stock, seller_id, is_approved, is_active, selling_type, local_city, local_address, local_phone, local_delivery_type, delivery_charge',
    )
    .in('id', [...wanted.keys()]);

  if (productsError) {
    return { ok: false, error: 'We could not verify your items. Please try again.' };
  }

  const products = new Map(
    ((data ?? []) as ProductRow[]).map((row) => [row.id, row] as const),
  );

  /*
   * Used items are inspected and paid for in person — they must never reach a
   * cart or an order. Checked in its own query so checkout keeps working on a
   * database where supabase/used-items.sql has not been applied yet.
   */
  const { data: usedRows } = await db
    .from('products')
    .select('id')
    .in('id', [...wanted.keys()])
    .eq('item_condition', 'used')
    .limit(1);

  if ((usedRows ?? []).length > 0) {
    return {
      ok: false,
      error:
        'A used item in your cart cannot be ordered online — contact the seller directly. Please remove it and try again.',
    };
  }

  // seller_id -> lines for that seller's order.
  const groups = new Map<
    string,
    {
      lines: { product_id: string; qty: number; price: number }[];
      subtotal: number;
      products: ProductRow[];
    }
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
    const group = groups.get(product.seller_id) ?? { lines: [], subtotal: 0, products: [] };

    group.lines.push({ product_id: productId, qty, price });
    group.products.push(product);
    group.subtotal = Math.round((group.subtotal + price * qty) * 100) / 100;
    groups.set(product.seller_id, group);
  }

  // What the buyer asked for, per seller. Unknown sellers are ignored.
  const requested = new Map<string, DeliveryMethod>(
    delivery.map((choice) => [choice.seller_id, choice.method]),
  );

  const orderIds: string[] = [];
  let overallTotal = 0;

  for (const [sellerId, group] of groups) {
    const options = deliveryOptionsFor(group.products);
    const choice = requested.get(sellerId);

    if (choice && !isDeliveryMethodAvailable(choice, options)) {
      // The store changed what it offers after the item went into the cart.
      // Name the store so the buyer knows which delivery section to look at.
      const { data: store } = await db
        .from('sellers')
        .select('store_name')
        .eq('id', sellerId)
        .maybeSingle();

      const storeName = (store as { store_name: string } | null)?.store_name ?? 'This store';

      return {
        ok: false,
        error: `${storeName} has changed how it delivers since you added these items. Open your cart, choose a delivery method again, and place the order.`,
      };
    }

    const method = resolveDeliveryMethod(choice, options);

    // Pickup and seller delivery only happen inside the shop's own city.
    if (method !== 'standard') {
      const localCity = options.city;

      if (!localCity) {
        return {
          ok: false,
          error:
            'This store no longer offers local pickup or delivery. Please choose standard delivery.',
        };
      }

      if (!citiesMatch(address.city, localCity)) {
        return {
          ok: false,
          error: `Pickup and seller delivery are available only in ${localCity}. Change your delivery city, or choose standard delivery.`,
          fieldErrors: {
            'address.city': `This store delivers locally in ${localCity}.`,
          },
        };
      }
    }

    const deliveryCharge = deliveryChargeFor(method, options);
    const total = Math.round((group.subtotal + deliveryCharge) * 100) / 100;

    // The pickup point is snapshotted: editing the listing later must not
    // rewrite an order that has already been placed.
    const pickupSource =
      method === 'pickup' ? group.products.find((row) => row.local_address) : undefined;
    const pickupAddress = method === 'pickup' ? (pickupSource?.local_address ?? null) : null;
    const pickupPhone = method === 'pickup' ? (pickupSource?.local_phone ?? null) : null;

    const { data: order, error: orderError } = await db
      .from('orders')
      .insert({
        buyer_id: user.id,
        seller_id: sellerId,
        total,
        status: 'pending',
        payment_method: paymentMethod,
        delivery_method: method,
        delivery_charge: deliveryCharge,
        pickup_address: pickupAddress,
        pickup_phone: pickupPhone,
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
  }

  if (parsed.data.saveAddress && orderIds.length > 0) {
    await rememberAddress(db, user.id, address);
  }

  revalidatePath('/orders');
  revalidatePath('/account/addresses');
  revalidatePath('/seller/dashboard/orders');

  // Confirmation to the buyer + "new order" alert to each seller. Runs after
  // the response is sent; a mail failure can never fail the checkout.
  after(async () => {
    await Promise.allSettled(orderIds.map((id) => emailOrderPlaced(id)));
  });

  return { ok: true, data: { orderIds, total: overallTotal } };
}
