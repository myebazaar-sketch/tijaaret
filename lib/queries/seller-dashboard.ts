/**
 * Seller dashboard read models: stats + orders.
 * All queries run on the user-scoped client, so RLS proves ownership.
 */

import type { DbClient } from '@/lib/supabaseServer';

export interface SellerStats {
  totalProducts: number;
  liveProducts: number;
  totalOrders: number;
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
    pendingOrders: orderRows.filter((row) => row.status === 'pending').length,
    revenue,
  };
}

export interface SellerOrderRow {
  id: string;
  status: string;
  total: number | string;
  payment_method: string;
  /** Null only for orders placed before delivery methods existed. */
  delivery_method: string | null;
  delivery_charge: number | string;
  created_at: string;
  /** Buyer's delivery address (also holds the phone for pickup orders). */
  address: Record<string, unknown> | null;
  order_items: { count: number }[];
}

export async function listSellerOrders(
  db: DbClient,
  sellerId: string,
  limit = 50,
): Promise<SellerOrderRow[]> {
  const { data, error } = await db
    .from('orders')
    .select(
      'id, status, total, payment_method, delivery_method, delivery_charge, created_at, address, order_items(count)',
    )
    .eq('seller_id', sellerId)
    .order('created_at', { ascending: false })
    .limit(limit);

  if (error) {
    console.error('[sellerDashboard.listSellerOrders]', error.message);
    return [];
  }

  return (data ?? []) as unknown as SellerOrderRow[];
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
