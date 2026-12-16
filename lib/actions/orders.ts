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
import { createSupabaseAdminClient } from '@/lib/supabaseAdmin';
import { getCurrentUser } from '@/lib/auth/session';
import { env, isSupabaseConfigured } from '@/lib/env';
import { emailOrderPlaced } from '@/lib/email/order-emails';
import type { UpiDraftPayload } from '@/lib/payments';
import {
  deliveryChargeFor,
  deliveryOptionsFor,
  isDeliveryMethodAvailable,
  resolveDeliveryMethod,
  shippingRatesFromRow,
  type DeliveryMethod,
  type SellerShippingRow,
} from '@/lib/cart';
import { citiesMatch } from '@/lib/local';
import type {
  ActionResult,
  LocalDeliveryType,
  PaymentMethod,
  SellerShippingRates,
  SellingType,
} from '@/lib/types';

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
  /** Legacy single choice; `payments` below overrides it per store. */
  paymentMethod: z.enum(['cod', 'upi', 'card', 'netbanking']).default('cod'),
  /** One payment choice per seller group: Cash on Delivery or direct UPI. */
  payments: z
    .array(
      z.object({
        seller_id: z.string().uuid(),
        method: z.enum(['cod', 'upi']),
      }),
    )
    .max(20)
    .optional(),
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

/** Service-role client used only for server-trusted payment_drafts writes. */
function paymentAdminClient(): DbClient | null {
  if (!env.serviceRoleKey) return null;
  try {
    return createSupabaseAdminClient();
  } catch {
    return null;
  }
}

/** True when the write failed only because supabase/seller-payments.sql is not applied. */
function missingPaymentColumns(error: { code?: string; message?: string } | null): boolean {
  return Boolean(
    error?.code === '42703' &&
      /(payment_status|payment_utr|payment_submitted_at|payment_verified_at|payment_note|seller_upi_id|seller_upi_name)/i.test(
        error.message ?? '',
      ),
  );
}

/** Classifies payment_drafts failures so checkout can show an actionable error. */
function paymentDraftIssue(
  error: { code?: string; message?: string } | null,
): 'missing' | 'permission' | 'other' {
  const code = error?.code ?? '';
  const message = error?.message ?? '';

  if (
    code === '42P01' ||
    code === '42703' ||
    code === 'PGRST205' ||
    /payment_drafts/i.test(message) ||
    /schema cache/i.test(message) ||
    /relation .* does not exist/i.test(message)
  ) {
    return 'missing';
  }
  if (code === '42501' || /permission denied/i.test(message)) {
    return 'permission';
  }
  return 'other';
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
): Promise<ActionResult<{ orderIds: string[]; draftIds: string[]; total: number }>> {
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

  // Per-seller payment choice. A multi-seller cart therefore becomes one order
  // per seller, each paid separately (each seller has its own UPI account).
  const requestedPayment = new Map<string, 'cod' | 'upi'>(
    (parsed.data.payments ?? []).map((choice) => [choice.seller_id, choice.method]),
  );

  // Snapshot each store's payment setup and shipping slabs once. Older
  // databases (before seller-payments / seller-shipping-slabs) degrade safely.
  type SellerInfoRow = {
    id: string;
    store_name: string;
    accept_upi?: boolean | null;
    upi_id?: string | null;
  } & SellerShippingRow;

  const sellerInfo = new Map<
    string,
    {
      store_name: string;
      accept_upi: boolean;
      upi_id: string | null;
      shipping_rates: SellerShippingRates | null;
    }
  >();

  let sellerRows: SellerInfoRow[] = [];
  let sellerError: { code?: string; message?: string } | null = null;

  const withAll = await db
    .from('sellers')
    .select(
      'id, store_name, accept_upi, upi_id, shipping_rate_100_499, shipping_rate_1000_plus, shipping_rate_500_999, shipping_rate_under_100',
    )
    .in('id', [...groups.keys()]);

  if (!withAll.error) {
    sellerRows = (withAll.data ?? []) as SellerInfoRow[];
  } else if (withAll.error.code === '42703') {
    const withPayments = await db
      .from('sellers')
      .select('id, store_name, accept_upi, upi_id')
      .in('id', [...groups.keys()]);

    if (!withPayments.error) {
      sellerRows = (withPayments.data ?? []) as SellerInfoRow[];
    } else if (withPayments.error.code === '42703') {
      const legacy = await db
        .from('sellers')
        .select('id, store_name')
        .in('id', [...groups.keys()]);
      sellerRows = (legacy.data ?? []) as SellerInfoRow[];
      sellerError = legacy.error;
    } else {
      sellerError = withPayments.error;
    }
  } else {
    sellerError = withAll.error;
  }

  if (sellerError) {
    console.error('[orders.placeOrder] seller lookup failed:', sellerError.message);
    return { ok: false, error: 'We could not load the store details. Please try again.' };
  }

  for (const row of sellerRows) {
    sellerInfo.set(row.id, {
      store_name: row.store_name,
      accept_upi: Boolean(row.accept_upi),
      upi_id: row.upi_id ?? null,
      shipping_rates: shippingRatesFromRow(row),
    });
  }

  interface PreparedGroup {
    sellerId: string;
    lines: { product_id: string; qty: number; price: number }[];
    paymentMethod: PaymentMethod;
    upiId: string | null;
    upiName: string | null;
    storeName: string;
    deliveryMethod: DeliveryMethod;
    deliveryCharge: number;
    total: number;
    pickupAddress: string | null;
    pickupPhone: string | null;
  }

  // Pass 1 — validate every seller's delivery and payment choice BEFORE any
  // database write, so one bad store cannot leave half an order behind.
  const prepared: PreparedGroup[] = [];
  let overallTotal = 0;

  for (const [sellerId, group] of groups) {
    const choice = requested.get(sellerId);
    const storeInfo = sellerInfo.get(sellerId);
    const storeName = storeInfo?.store_name ?? 'This store';
    const options = deliveryOptionsFor(group.products, {
      rates: storeInfo?.shipping_rates ?? null,
      subtotal: group.subtotal,
    });

    if (choice && !isDeliveryMethodAvailable(choice, options)) {
      // The store changed what it offers after the item went into the cart.
      return {
        ok: false,
        error: `${storeName} has changed how it delivers since you added these items. Open your cart, choose a delivery method again, and place the order.`,
      };
    }

    const deliveryMethod = resolveDeliveryMethod(choice, options);

    // Pickup and seller delivery only happen inside the shop's own city.
    if (deliveryMethod !== 'standard') {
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

    const paymentChoice =
      requestedPayment.get(sellerId) ?? (paymentMethod === 'upi' ? 'upi' : undefined);
    const orderPaymentMethod: PaymentMethod = paymentChoice ?? paymentMethod;
    let upiId: string | null = null;
    let upiName: string | null = null;

    if (orderPaymentMethod === 'upi') {
      if (!storeInfo?.accept_upi || !storeInfo.upi_id) {
        return {
          ok: false,
          error: `${storeName} does not accept direct UPI payments right now. Choose Cash on Delivery or remove their items.`,
        };
      }
      upiId = storeInfo.upi_id;
      upiName = storeInfo.store_name;
    }

    const deliveryCharge = deliveryChargeFor(deliveryMethod, options);
    const total = Math.round((group.subtotal + deliveryCharge) * 100) / 100;

    // The pickup point is snapshotted: editing the listing later must not
    // rewrite an order that has already been placed.
    const pickupSource =
      deliveryMethod === 'pickup'
        ? group.products.find((row) => row.local_address)
        : undefined;

    prepared.push({
      sellerId,
      lines: group.lines,
      paymentMethod: orderPaymentMethod,
      upiId,
      upiName,
      storeName,
      deliveryMethod,
      deliveryCharge,
      total,
      pickupAddress: deliveryMethod === 'pickup' ? (pickupSource?.local_address ?? null) : null,
      pickupPhone: deliveryMethod === 'pickup' ? (pickupSource?.local_phone ?? null) : null,
    });
    overallTotal = Math.round((overallTotal + total) * 100) / 100;
  }

  const hasUpiDrafts = prepared.some((group) => group.paymentMethod === 'upi');
  const draftDb = hasUpiDrafts ? paymentAdminClient() : null;
  if (hasUpiDrafts && !draftDb) {
    return {
      ok: false,
      error:
        'Direct UPI payments are not configured on this server. Please choose Cash on Delivery or contact support.',
    };
  }

  const addressSnapshot = {
    full_name: address.full_name,
    phone: address.phone,
    line1: address.line1,
    line2: address.line2 ?? '',
    city: address.city,
    state: address.state,
    pincode: address.pincode,
    country: address.country ?? 'India',
  };

  const orderIds: string[] = [];
  const draftIds: string[] = [];

  // Pass 2 — COD orders are created now; UPI orders stay as payment drafts
  // until the buyer submits the payment reference (see submitDraftUpiPayment).
  for (const group of prepared) {
    if (group.paymentMethod === 'upi') {
      const payload: UpiDraftPayload = {
        lines: group.lines,
        delivery_method: group.deliveryMethod,
        delivery_charge: group.deliveryCharge,
        pickup_address: group.pickupAddress,
        pickup_phone: group.pickupPhone,
        address: addressSnapshot,
      };

      const { data: draft, error: draftError } = await draftDb!
        .from('payment_drafts')
        .insert({
          buyer_id: user.id,
          seller_id: group.sellerId,
          store_name: group.storeName,
          upi_id: group.upiId,
          upi_name: group.upiName,
          amount: group.total,
          payload,
        })
        .select('id')
        .single();

      if (draftError || !draft) {
        console.error(
          '[orders.placeOrder] insert payment draft failed:',
          draftError?.code,
          draftError?.message,
        );

        const issue = paymentDraftIssue(draftError);
        if (issue === 'missing') {
          return {
            ok: false,
            error:
              'Direct UPI payments are not set up on this database yet. Run supabase/seller-payments.sql in Supabase (it creates the payment_drafts table), reload the API schema, and try again.',
          };
        }
        if (issue === 'permission') {
          return {
            ok: false,
            error:
              'Direct UPI payments cannot access the server database role. Check SUPABASE_SERVICE_ROLE_KEY and re-run supabase/seller-payments.sql, then try again.',
          };
        }
        return {
          ok: false,
          error: `We could not start your UPI payment${draftError?.code ? ` (${draftError.code})` : ''}. Please try again.`,
        };
      }

      draftIds.push((draft as { id: string }).id);
      continue;
    }

    const orderPayload = {
      buyer_id: user.id,
      seller_id: group.sellerId,
      total: group.total,
      status: 'pending',
      payment_method: group.paymentMethod,
      payment_status: 'unpaid',
      seller_upi_id: null,
      seller_upi_name: null,
      delivery_method: group.deliveryMethod,
      delivery_charge: group.deliveryCharge,
      pickup_address: group.pickupAddress,
      pickup_phone: group.pickupPhone,
      address: addressSnapshot,
    };

    let order: { id: string } | null = null;
    let orderError: { code?: string; message?: string } | null = null;
    const firstInsert = await db.from('orders').insert(orderPayload).select('id').single();
    order = firstInsert.data as { id: string } | null;
    orderError = firstInsert.error;

    // Graceful fallback for a database without supabase/seller-payments.sql.
    if (orderError && missingPaymentColumns(orderError)) {
      const legacyPayload: Record<string, unknown> = { ...orderPayload };
      delete legacyPayload.payment_status;
      delete legacyPayload.seller_upi_id;
      delete legacyPayload.seller_upi_name;
      const retry = await db.from('orders').insert(legacyPayload).select('id').single();
      order = retry.data as { id: string } | null;
      orderError = retry.error;
    }

    if (orderError || !order) {
      console.error('[orders.placeOrder] insert order failed:', orderError?.message);
      return { ok: false, error: 'We could not create your order. Please try again.' };
    }

    const orderId = order.id;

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
  }

  if (parsed.data.saveAddress && (orderIds.length > 0 || draftIds.length > 0)) {
    await rememberAddress(db, user.id, address);
  }

  revalidatePath('/orders');
  revalidatePath('/account/addresses');
  revalidatePath('/seller/dashboard/orders');

  // Confirmation to the buyer + "new order" alert to each seller. Runs after
  // the response is sent; a mail failure can never fail the checkout. UPI
  // drafts are NOT emailed here — their order is created (and emailed) only
  // after the buyer submits the payment reference.
  after(async () => {
    await Promise.allSettled(orderIds.map((id) => emailOrderPlaced(id)));
  });

  return { ok: true, data: { orderIds, draftIds, total: overallTotal } };
}
