/**
 * Seller dashboard read models: stats + orders.
 * All queries run on the user-scoped client, so RLS proves ownership.
 */

import type { DbClient } from '@/lib/supabaseServer';
import { OPEN_ORDER_STATUSES } from '@/lib/order-flow';
import type { DeliveryMethod, OrderStatus, PaymentStatus } from '@/lib/types';

export interface SellerStats {
  totalProducts: number;
  liveProducts: number;
  totalOrders: number;
  /** Orders the seller has not finished: pending, confirmed, packed, shipped. */
  pendingOrders: number;
  revenue: number;
}

export async function getSellerStats(db: DbClient, sellerId: string): Promise<SellerStats> {
  const [products, liveProducts, orders] = await Promise.all([
    db.from('products').select('id', { count: 'exact', head: true }).eq('seller_id', sellerId),
    db
      .from('products')
      .select('id', { count: 'exact', head: true })
      .eq('seller_id', sellerId)
      .eq('approval_status', 'approved'),
    db.from('orders').select('total, status').eq('seller_id', sellerId),
  ]);

  const orderRows = (orders.data ?? []) as { total: number | string; status: string }[];

  // Cancelled/refunded orders never count towards revenue.
  const revenue = orderRows
    .filter((row) => row.status !== 'cancelled' && row.status !== 'refunded')
    .reduce((sum, row) => sum + Number(row.total), 0);

  return {
    totalProducts: products.count ?? 0,
    liveProducts: liveProducts.count ?? 0,
    totalOrders: orderRows.length,
    pendingOrders: orderRows.filter((row) =>
      OPEN_ORDER_STATUSES.includes(row.status as OrderStatus),
    ).length,
    revenue,
  };
}

export interface SellerOrderItem {
  id: string;
  qty: number;
  price: number | string;
  /** Null when the listing was deleted after the sale. */
  product: { id: string; name: string; slug: string; images: string[] } | null;
}

/** Who receives the parcel — snapshotted on the order at checkout. */
export interface OrderAddress {
  full_name?: string;
  phone?: string;
  line1?: string;
  line2?: string;
  city?: string;
  state?: string;
  pincode?: string;
  country?: string;
}

export interface SellerOrder {
  id: string;
  status: OrderStatus;
  total: number | string;
  payment_method: string;
  /** Direct seller UPI state. COD orders stay `unpaid`. */
  payment_status: PaymentStatus;
  seller_upi_id: string | null;
  seller_upi_name: string | null;
  payment_utr: string | null;
  payment_submitted_at: string | null;
  payment_verified_at: string | null;
  payment_note: string | null;
  /** Null only for orders placed before delivery methods existed. */
  delivery_method: DeliveryMethod | null;
  delivery_charge: number | string;
  /** Pickup point snapshot — pickup orders only. */
  pickup_address: string | null;
  pickup_phone: string | null;
  /** Courier details the seller filled in when shipping. All optional. */
  tracking_courier: string | null;
  tracking_number: string | null;
  tracking_url: string | null;
  created_at: string;
  address: OrderAddress | null;
  items: SellerOrderItem[];
}

/**
 * Everything the seller needs to pack and hand over an order: the items (with
 * their photos), the buyer's details and the delivery method that was paid for.
 */
const SELLER_ORDER_SELECT = `
  id, status, total, payment_method, payment_status,
  seller_upi_id, seller_upi_name, payment_utr, payment_submitted_at,
  payment_verified_at, payment_note,
  delivery_method, delivery_charge,
  pickup_address, pickup_phone, tracking_courier, tracking_number, tracking_url,
  created_at, address,
  items:order_items (
    id, qty, price,
    product:products!order_items_product_id_fkey ( id, name, slug, images )
  )
`;

/** PostgREST returns a to-one join as an object, or a 1-item array. */
function one<T>(value: T | T[] | null): T | null {
  if (!value) return null;
  return Array.isArray(value) ? (value[0] ?? null) : value;
}

interface RawSellerOrder {
  id: string;
  status: string;
  total: number | string;
  payment_method: string;
  payment_status: string | null;
  seller_upi_id: string | null;
  seller_upi_name: string | null;
  payment_utr: string | null;
  payment_submitted_at: string | null;
  payment_verified_at: string | null;
  payment_note: string | null;
  delivery_method: string | null;
  delivery_charge: number | string;
  pickup_address: string | null;
  pickup_phone: string | null;
  tracking_courier: string | null;
  tracking_number: string | null;
  tracking_url: string | null;
  created_at: string;
  address: OrderAddress | null;
  items:
    | {
        id: string;
        qty: number;
        price: number | string;
        product:
          | { id: string; name: string; slug: string; images: string[] | null }
          | { id: string; name: string; slug: string; images: string[] | null }[]
          | null;
      }[]
    | null;
}

function toSellerOrder(row: RawSellerOrder): SellerOrder {
  const items = (row.items ?? []).map<SellerOrderItem>((item) => {
    const product = one(item.product);

    return {
      id: item.id,
      qty: item.qty,
      price: item.price,
      product: product
        ? {
            id: product.id,
            name: product.name,
            slug: product.slug,
            images: (product.images ?? []).filter(Boolean),
          }
        : null,
    };
  });

  return {
    id: row.id,
    status: row.status as OrderStatus,
    total: row.total,
    payment_method: row.payment_method,
    payment_status: (row.payment_status ?? 'unpaid') as PaymentStatus,
    seller_upi_id: row.seller_upi_id,
    seller_upi_name: row.seller_upi_name,
    payment_utr: row.payment_utr,
    payment_submitted_at: row.payment_submitted_at,
    payment_verified_at: row.payment_verified_at,
    payment_note: row.payment_note,
    delivery_method: (row.delivery_method ?? null) as DeliveryMethod | null,
    delivery_charge: row.delivery_charge,
    pickup_address: row.pickup_address,
    pickup_phone: row.pickup_phone,
    tracking_courier: row.tracking_courier,
    tracking_number: row.tracking_number,
    tracking_url: row.tracking_url,
    created_at: row.created_at,
    address: row.address,
    items,
  };
}

export async function listSellerOrders(
  db: DbClient,
  sellerId: string,
  limit = 100,
): Promise<SellerOrder[]> {
  const { data, error } = await db
    .from('orders')
    .select(SELLER_ORDER_SELECT)
    .eq('seller_id', sellerId)
    .order('created_at', { ascending: false })
    .limit(limit);

  if (error) {
    console.error('[sellerDashboard.listSellerOrders]', error.message);
    return [];
  }

  return ((data ?? []) as unknown as RawSellerOrder[]).map(toSellerOrder);
}

/** One order, scoped by RLS to the seller's own store. */
export async function getSellerOrder(
  db: DbClient,
  sellerId: string,
  orderId: string,
): Promise<SellerOrder | null> {
  const { data, error } = await db
    .from('orders')
    .select(SELLER_ORDER_SELECT)
    .eq('id', orderId)
    .eq('seller_id', sellerId)
    .maybeSingle();

  if (error) {
    console.error('[sellerDashboard.getSellerOrder]', error.message);
    return null;
  }

  return data ? toSellerOrder(data as unknown as RawSellerOrder) : null;
}

/* -------------------------------------------------------------------------- */
/*  Earnings & payouts                                                        */
/* -------------------------------------------------------------------------- */

export interface PayoutRecord {
  id: string;
  amount: number | string;
  status: string;
  note: string | null;
  created_at: string;
  paid_at: string | null;
}

export interface SellerEarnings {
  deliveredRevenue: number;
  deliveredOrders: number;
  commissionRate: number;
  commission: number;
  netEarnings: number;
  paidTotal: number;
  /** Commission already deducted, plus commission on unsettled revenue. */
  pendingPayout: number;
  history: PayoutRecord[];
}

/**
 * Same maths as the admin payout screen, scoped to one store:
 *   commission  = deliveredRevenue * commission_rate / 100
 *   netEarnings = deliveredRevenue - commission
 *   pending     = netEarnings - already paid
 */
export async function getSellerEarnings(
  db: DbClient,
  sellerId: string,
): Promise<SellerEarnings> {
  const round2 = (value: number) => Math.round(value * 100) / 100;

  const [seller, orders, payouts] = await Promise.all([
    db.from('sellers').select('commission_rate').eq('id', sellerId).maybeSingle(),
    db.from('orders').select('total, status').eq('seller_id', sellerId).eq('status', 'delivered'),
    db
      .from('payouts')
      .select('id, amount, status, note, created_at, paid_at')
      .eq('seller_id', sellerId)
      .order('created_at', { ascending: false }),
  ]);

  const deliveredRevenue = round2(
    ((orders.data ?? []) as { total: number | string }[]).reduce(
      (sum, row) => sum + Number(row.total),
      0,
    ),
  );
  const deliveredOrders = (orders.data ?? []).length;

  const rate = Number(
    (seller.data as { commission_rate?: number | string } | null)?.commission_rate ?? 8,
  );
  const commission = round2((deliveredRevenue * rate) / 100);
  const netEarnings = round2(deliveredRevenue - commission);

  const history = (payouts.data ?? []) as PayoutRecord[];
  const paidTotal = round2(
    history.filter((row) => row.status === 'paid').reduce((sum, row) => sum + Number(row.amount), 0),
  );

  return {
    deliveredRevenue,
    deliveredOrders,
    commissionRate: rate,
    commission,
    netEarnings,
    paidTotal,
    pendingPayout: round2(Math.max(netEarnings - paidTotal, 0)),
    history,
  };
}
