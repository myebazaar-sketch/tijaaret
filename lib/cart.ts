/**
 * Cart contract shared by the client provider (`context/CartContext.tsx`) and
 * the server action that turns a cart into orders (`lib/actions/orders.ts`).
 *
 * This file is intentionally framework-free (no 'use client' / 'use server') so
 * both sides can import it. It does NOT store anything — localStorage lives
 * exclusively in the provider.
 */

import type {
  DeliveryMethod,
  LocalDeliveryType,
  SellerShippingRates,
  SellingType,
} from '@/lib/types';

export type { DeliveryMethod, SellerShippingRates };

/** The only localStorage key the app ever reads or writes for the cart. */
export const CART_STORAGE_KEY = 'tijaaret_cart';

/** Per-store delivery choices: `{ [seller_id]: 'pickup' | 'local_delivery' | 'standard' }`. */
export const DELIVERY_METHOD_STORAGE_KEY = 'tijaaret_cart_delivery';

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
  /** Where the listing can be bought, snapshotted at add-time. */
  selling_type: SellingType;
  local_city: string | null;
  local_delivery_type: LocalDeliveryType | null;
  /** The one delivery price for this listing. 0 = FREE. */
  delivery_charge: number;
  /** Seller's cart-value standard shipping slabs (null until synced). */
  seller_shipping: SellerShippingRates | null;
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
  sellingType?: SellingType;
  localCity?: string | null;
  localDeliveryType?: LocalDeliveryType | null;
  /** The one delivery price for this listing. 0 = FREE. */
  deliveryCharge?: number | string | null;
  /** Seller's cart-value standard shipping slabs. */
  sellerShipping?: SellerShippingRates | null;
}

/* -------------------------------------------------------------------------- */
/*  Seller cart-value shipping slabs                                          */
/* -------------------------------------------------------------------------- */

/** Raw seller row fields returned by PostgREST. */
export interface SellerShippingRow {
  shipping_rate_under_100?: number | string | null;
  shipping_rate_100_499?: number | string | null;
  shipping_rate_500_999?: number | string | null;
  shipping_rate_1000_plus?: number | string | null;
}

function rateToNumber(value: number | string | null | undefined): number {
  const amount = Number(value);
  return Number.isFinite(amount) ? Math.max(0, Math.round(amount * 100) / 100) : 0;
}

/**
 * Converts a seller row to shipping rates. Returns null when the columns are
 * not present (migration not applied) so callers can keep the old per-product
 * fallback instead of silently making shipping free.
 */
export function shippingRatesFromRow(
  row: SellerShippingRow | null | undefined,
): SellerShippingRates | null {
  if (!row || typeof row.shipping_rate_under_100 === 'undefined') return null;
  return {
    under100: rateToNumber(row.shipping_rate_under_100),
    from100To499: rateToNumber(row.shipping_rate_100_499),
    from500To999: rateToNumber(row.shipping_rate_500_999),
    from1000Plus: rateToNumber(row.shipping_rate_1000_plus),
  };
}

/** Standard shipping charge for one store's cart goods value. */
export function shippingChargeForSubtotal(
  subtotal: number,
  rates: SellerShippingRates | null | undefined,
): number {
  if (!rates) return 0;
  const value = Math.max(0, Number(subtotal) || 0);
  if (value < 100) return rateToNumber(rates.under100);
  if (value < 500) return rateToNumber(rates.from100To499);
  if (value < 1000) return rateToNumber(rates.from500To999);
  return rateToNumber(rates.from1000Plus);
}

/* -------------------------------------------------------------------------- */
/*  Delivery methods (one choice per seller group)                            */
/* -------------------------------------------------------------------------- */

/** The minimum a row must tell us about how it can be delivered. */
export interface DeliverySource {
  id?: string;
  product_id?: string;
  selling_type: SellingType;
  local_city: string | null;
  local_delivery_type: LocalDeliveryType | null;
  delivery_charge: number | string | null;
  /** Used by the cart client to total a seller's goods for shipping slabs. */
  price?: number | string;
  qty?: number;
  /** Seller-level standard shipping slabs (client cart rows). */
  seller_shipping?: SellerShippingRates | null;
}

/** Which delivery methods one seller's items allow. */
export interface GroupDeliveryOptions {
  pickup: boolean;
  localDelivery: boolean;
  standard: boolean;
  /** The seller's city, when local fulfilment is on offer. */
  city: string | null;
  /** Rupees the seller charges for local delivery (0 = free). */
  charge: number;
  /** Rupees the sellers charge to ship this group (0 = free). */
  shipping: number;
}

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

const LOCAL_DELIVERY_TYPES: Record<string, 'pickup' | 'delivery' | 'both'> = {
  pickup_only: 'pickup',
  seller_delivery: 'delivery',
  both: 'both',
};

/**
 * A listing sold locally ALWAYS has at least one way to reach the buyer, even
 * when the stored delivery type is missing (rows saved before that field was
 * mandatory). A priced delivery means the seller does deliver; otherwise the
 * only safe assumption is that the buyer collects from the shop.
 */
function effectiveLocalType(item: DeliverySource): 'pickup' | 'delivery' | 'both' | null {
  const stored = LOCAL_DELIVERY_TYPES[item.local_delivery_type ?? ''];
  if (stored) return stored;
  if (item.selling_type === 'all_india') return null;
  return (Number(item.delivery_charge) || 0) > 0 ? 'both' : 'pickup';
}

/**
 * A Global listing ships: one option. A Local listing can be collected (always
 * free) and, if the seller delivers, delivered for the listing's one charge.
 *
 * Standard shipping uses the seller's cart-value slabs when provided; if the
 * seller row has no slab columns yet, it falls back to summing per-product
 * delivery_charge (the previous behaviour).
 */
export function deliveryOptionsFor(
  items: DeliverySource[],
  shippingContext?: { rates?: SellerShippingRates | null; subtotal?: number },
): GroupDeliveryOptions {
  const local = items.filter((item) => item.selling_type !== 'all_india');

  const anyPickup = local.some((item) => {
    const type = effectiveLocalType(item);
    return type === 'pickup' || type === 'both';
  });
  const anyDelivery = local.some((item) => {
    const type = effectiveLocalType(item);
    return type === 'delivery' || type === 'both';
  });

  const city =
    local.map((item) => item.local_city?.trim() ?? '').find((value) => value !== '') ?? null;

  // Local delivery: one store, one charge — the highest, so a mixed group is
  // never undercharged.
  const charge = local.reduce(
    (max, item) => Math.max(max, Number(item.delivery_charge) || 0),
    0,
  );

  // Standard shipping: seller's cart-value slab when configured, otherwise
  // fall back to the old once-per-product delivery_charge sum.
  const rates =
    shippingContext?.rates ?? items.find((item) => item.seller_shipping)?.seller_shipping ?? null;
  let shipping = 0;

  if (rates) {
    const subtotal =
      shippingContext?.subtotal ??
      items.reduce(
        (sum, item) => sum + (Number(item.price) || 0) * (Number(item.qty) || 1),
        0,
      );
    shipping = shippingChargeForSubtotal(subtotal, rates);
  } else {
    const seen = new Set<string>();
    for (const item of items) {
      const key = item.product_id ?? item.id ?? `row-${seen.size}`;
      if (seen.has(key)) continue;
      seen.add(key);
      shipping += Math.max(0, Number(item.delivery_charge) || 0);
    }
  }

  return {
    pickup: anyPickup,
    localDelivery: anyDelivery,
    standard: items.some((item) => item.selling_type !== 'local_only'),
    city,
    charge: round2(charge),
    shipping: round2(shipping),
  };
}

/** True when the seller's own preferences allow `method`. */
export function isDeliveryMethodAvailable(
  method: DeliveryMethod,
  options: GroupDeliveryOptions,
): boolean {
  if (method === 'pickup') return options.pickup;
  if (method === 'local_delivery') return options.localDelivery;
  return options.standard;
}

/** False only for data we cannot fulfil at all — the UI blocks checkout then. */
export function hasDeliveryOption(options: GroupDeliveryOptions): boolean {
  return options.pickup || options.localDelivery || options.standard;
}

/** Local delivery first (it is the seller's own promise), then free pickup. */
export function defaultDeliveryMethod(options: GroupDeliveryOptions): DeliveryMethod {
  if (options.localDelivery) return 'local_delivery';
  if (options.pickup) return 'pickup';
  return 'standard';
}

/**
 * Honours the saved choice when it is still valid, otherwise falls back to a
 * method this store really offers — never to one it does not.
 */
export function resolveDeliveryMethod(
  requested: DeliveryMethod | undefined,
  options: GroupDeliveryOptions,
): DeliveryMethod {
  if (requested && isDeliveryMethodAvailable(requested, options)) return requested;
  return defaultDeliveryMethod(options);
}

/** ₹0 for pickup, the seller's charge for local delivery, seller shipping otherwise. */
export function deliveryChargeFor(
  method: DeliveryMethod,
  options: GroupDeliveryOptions,
): number {
  if (method === 'pickup') return 0;
  if (method === 'local_delivery') return round2(Math.max(0, options.charge));
  return round2(Math.max(0, options.shipping));
}

/** One seller's slice of the cart, priced with its chosen delivery method. */
export interface CartGroup {
  /** seller_id (or the store name when an old cart row had no seller id). */
  sellerId: string;
  storeName: string;
  items: CartItem[];
  subtotal: number;
  options: GroupDeliveryOptions;
  method: DeliveryMethod;
  deliveryCharge: number;
  total: number;
  /** False when this store offers no usable delivery option at all. */
  deliverable: boolean;
}

/** Groups by seller (insertion order preserved) and prices each delivery. */
export function summariseCart(
  items: CartItem[],
  methods: Record<string, DeliveryMethod> = {},
): CartGroup[] {
  const map = new Map<string, CartGroup>();

  for (const item of items) {
    const key = item.seller_id || item.store_name || 'store';
    const existing = map.get(key);

    if (existing) {
      existing.items.push(item);
      existing.subtotal = round2(existing.subtotal + item.price * item.qty);
      continue;
    }

    map.set(key, {
      sellerId: key,
      storeName: item.store_name || 'Store',
      items: [item],
      subtotal: round2(item.price * item.qty),
      options: {
        pickup: false,
        localDelivery: false,
        standard: true,
        city: null,
        charge: 0,
        shipping: 0,
      },
      method: 'standard',
      deliveryCharge: 0,
      total: 0,
      deliverable: true,
    });
  }

  for (const group of map.values()) {
    const sellerShipping =
      group.items.find((item) => item.seller_shipping)?.seller_shipping ?? null;
    const options = deliveryOptionsFor(group.items, {
      rates: sellerShipping,
      subtotal: group.subtotal,
    });
    const method = resolveDeliveryMethod(methods[group.sellerId], options);
    const deliverable = hasDeliveryOption(options);
    const deliveryCharge = deliverable
      ? deliveryChargeFor(method, options)
      : 0;

    group.options = options;
    group.method = method;
    group.deliverable = deliverable;
    group.deliveryCharge = deliveryCharge;
    group.total = round2(group.subtotal + deliveryCharge);
  }

  return [...map.values()];
}
