/**
 * Admin read models.
 *
 * Every function here takes the *user-scoped* client: RLS lets an admin read
 * everything (`public.is_admin()` in the policies), so the service-role key is
 * never needed on these pages.
 */

import type { DbClient } from '@/lib/supabaseServer';
import type { ApprovalStatus, OrderStatus } from '@/lib/types';

/* -------------------------------------------------------------------------- */
/*  Dashboard                                                                 */
/* -------------------------------------------------------------------------- */

export interface AdminStats {
  totalSellers: number;
  totalProducts: number;
  totalOrders: number;
  /** Sum of delivered orders — the money the marketplace actually earned. */
  totalRevenue: number;
  pendingSellers: number;
  pendingProducts: number;
  pendingApprovals: number;
}

export async function getAdminStats(db: DbClient): Promise<AdminStats> {
  const [sellers, products, orders, pendingSellers, pendingProducts] = await Promise.all([
    db.from('sellers').select('id', { count: 'exact', head: true }),
    db.from('products').select('id', { count: 'exact', head: true }),
    db.from('orders').select('total, status'),
    db
      .from('sellers')
      .select('id', { count: 'exact', head: true })
      .eq('is_approved', false)
      .is('rejection_note', null),
    db
      .from('products')
      .select('id', { count: 'exact', head: true })
      .eq('approval_status', 'pending'),
  ]);

  const rows = (orders.data ?? []) as { total: number | string; status: string }[];
  const totalRevenue = rows
    .filter((row) => row.status === 'delivered')
    .reduce((sum, row) => sum + Number(row.total), 0);

  const pSellers = pendingSellers.count ?? 0;
  const pProducts = pendingProducts.count ?? 0;

  return {
    totalSellers: sellers.count ?? 0,
    totalProducts: products.count ?? 0,
    totalOrders: rows.length,
    totalRevenue,
    pendingSellers: pSellers,
    pendingProducts: pProducts,
    pendingApprovals: pSellers + pProducts,
  };
}

/* -------------------------------------------------------------------------- */
/*  Review approvals                                                          */
/* -------------------------------------------------------------------------- */

export interface AdminReviewRow {
  id: string;
  product_id: string;
  buyer_name: string | null;
  rating: number;
  comment: string | null;
  is_verified: boolean;
  source: 'tijaaret' | 'imported';
  created_at: string;
  product: { id: string; name: string; slug: string } | null;
}

/** Reviews that still need an admin decision. */
export async function listPendingReviews(db: DbClient): Promise<AdminReviewRow[]> {
  const { data, error } = await db
    .from('reviews')
    .select(
      'id, product_id, buyer_name, rating, comment, is_verified, source, created_at, product:products ( id, name, slug )',
    )
    .eq('is_approved', false)
    .order('created_at', { ascending: true })
    .limit(100);

  if (error) {
    console.error('[admin.listPendingReviews]', error.message);
    return [];
  }

  return (data ?? []) as unknown as AdminReviewRow[];
}

/* -------------------------------------------------------------------------- */
/*  Seller approvals                                                          */
/* -------------------------------------------------------------------------- */

export interface PendingSellerRow {
  id: string;
  user_id: string;
  store_name: string;
  store_slug: string;
  owner_name: string | null;
  city: string | null;
  state: string | null;
  logo: string | null;
  description: string | null;
  commission_rate: number;
  created_at: string;
}

/** Stores waiting for review. Rejected stores carry a rejection_note. */
export async function listPendingSellers(db: DbClient): Promise<PendingSellerRow[]> {
  const { data, error } = await db
    .from('sellers')
    .select(
      'id, user_id, store_name, store_slug, owner_name, city, state, logo, description, commission_rate, created_at',
    )
    .eq('is_approved', false)
    .is('rejection_note', null)
    .order('created_at', { ascending: true })
    .limit(100);

  if (error) {
    console.error('[admin.listPendingSellers]', error.message);
    return [];
  }

  return (data ?? []) as PendingSellerRow[];
}

export interface AdminSellerDetail {
  id: string;
  user_id: string;
  store_name: string;
  store_slug: string;
  owner_name: string | null;
  description: string | null;
  city: string | null;
  state: string | null;
  gst: string | null;
  fssai: string | null;
  commission_rate: number;
  rejection_note: string | null;
  is_approved: boolean;
  rating: number;
  created_at: string;
}

export async function getSellerById(db: DbClient, id: string): Promise<AdminSellerDetail | null> {
  const { data, error } = await db
    .from('sellers')
    .select(
      'id, user_id, store_name, store_slug, owner_name, description, city, state, gst, fssai, commission_rate, rejection_note, is_approved, rating, created_at',
    )
    .eq('id', id)
    .maybeSingle();

  if (error) {
    console.error('[admin.getSellerById]', error.message);
    return null;
  }

  return (data as AdminSellerDetail | null) ?? null;
}

/* -------------------------------------------------------------------------- */
/*  Product approvals                                                         */
/* -------------------------------------------------------------------------- */

export interface PendingProductRow {
  id: string;
  seller_id: string;
  name: string;
  slug: string;
  price: number | string;
  images: string[];
  created_at: string;
  approval_status: ApprovalStatus;
  category: { name: string } | null;
  seller: { store_name: string; store_slug: string } | null;
}

export async function listPendingProducts(db: DbClient): Promise<PendingProductRow[]> {
  const { data, error } = await db
    .from('products')
    .select(
      `id, seller_id, name, slug, price, images, created_at, approval_status,
       category:categories!products_category_id_fkey ( name ),
       seller:sellers!products_seller_id_fkey ( store_name, store_slug )`,
    )
    .eq('approval_status', 'pending')
    .order('created_at', { ascending: true })
    .limit(100);

  if (error) {
    console.error('[admin.listPendingProducts]', error.message);
    return [];
  }

  return (data ?? []) as unknown as PendingProductRow[];
}

/**
 * Everything an admin needs to inspect one listing before deciding.
 *
 * `select('*')` keeps this page working before optional migrations
 * (`preparation_days`, `admin_note`) have been applied — those columns simply
 * come back undefined instead of breaking the query.
 */
export interface AdminProductReview {
  id: string;
  seller_id: string;
  category_id: string | null;
  name: string;
  slug: string;
  short_description: string | null;
  description: string | null;
  price: number | string;
  mrp: number | string | null;
  stock: number;
  images: string[];
  attributes: Record<string, string>;
  is_halal: boolean;
  is_veg: 'veg' | 'non_veg' | 'na';
  is_alcohol_free: boolean;
  certification_note: string | null;
  focus_keyword: string | null;
  seo_title: string | null;
  seo_description: string | null;
  tags: string[] | null;
  video_url: string | null;
  selling_type: 'all_india' | 'local_only';
  local_city: string | null;
  local_delivery_type: string | null;
  local_radius: string | null;
  delivery_charge: number | string;
  preparation_days?: number | null;
  approval_status: ApprovalStatus;
  rejection_note: string | null;
  admin_note?: string | null;
  is_approved: boolean;
  is_active: boolean;
  created_at: string;
  updated_at: string;
  category: { id: string; name: string; slug: string } | null;
  seller: {
    id: string;
    store_name: string;
    store_slug: string;
    logo: string | null;
    city: string | null;
    state: string | null;
  } | null;
}

export async function getProductForReview(
  db: DbClient,
  productId: string,
): Promise<AdminProductReview | null> {
  const { data, error } = await db
    .from('products')
    .select(
      `*, category:categories!products_category_id_fkey ( id, name, slug ),
       seller:sellers!products_seller_id_fkey ( id, store_name, store_slug, logo, city, state )`,
    )
    .eq('id', productId)
    .maybeSingle();

  if (error) {
    console.error('[admin.getProductForReview]', error.message);
    return null;
  }

  return (data as unknown as AdminProductReview | null) ?? null;
}

/* -------------------------------------------------------------------------- */
/*  Orders                                                                    */
/* -------------------------------------------------------------------------- */

export interface AdminOrderRow {
  id: string;
  total: number | string;
  status: OrderStatus;
  payment_method: string;
  created_at: string;
  buyer: { name: string | null; phone: string | null } | null;
  seller: { store_name: string } | null;
  order_items: { count: number }[];
}

export async function listAllOrders(db: DbClient, limit = 100): Promise<AdminOrderRow[]> {
  const { data, error } = await db
    .from('orders')
    .select(
      `id, total, status, payment_method, created_at,
       buyer:profiles!orders_buyer_id_fkey ( name, phone ),
       seller:sellers!orders_seller_id_fkey ( store_name ),
       order_items(count)`,
    )
    .order('created_at', { ascending: false })
    .limit(limit);

  if (error) {
    console.error('[admin.listAllOrders]', error.message);
    return [];
  }

  return (data ?? []) as unknown as AdminOrderRow[];
}

/* -------------------------------------------------------------------------- */
/*  Commission & payouts                                                      */
/* -------------------------------------------------------------------------- */

export interface PayoutOverviewRow {
  sellerId: string;
  storeName: string;
  storeSlug: string;
  commissionRate: number;
  deliveredOrders: number;
  deliveredRevenue: number;
  commission: number;
  netEarnings: number;
  paidTotal: number;
  /** netEarnings - paidTotal. This is what "Mark as paid" settles. */
  outstanding: number;
}

/**
 * Payout maths, in one place:
 *   commission  = deliveredRevenue * commission_rate / 100
 *   netEarnings = deliveredRevenue - commission
 *   outstanding = netEarnings - already paid
 *
 * Only *delivered* orders count, so marking an order delivered is what makes
 * a seller's earnings appear.
 */
export async function getPayoutOverview(db: DbClient): Promise<PayoutOverviewRow[]> {
  const [sellers, orders, payouts] = await Promise.all([
    db.from('sellers').select('id, store_name, store_slug, commission_rate'),
    db.from('orders').select('seller_id, total').eq('status', 'delivered'),
    db.from('payouts').select('seller_id, amount, status'),
  ]);

  const sellerRows = (sellers.data ?? []) as {
    id: string;
    store_name: string;
    store_slug: string;
    commission_rate: number | string;
  }[];
  const orderRows = (orders.data ?? []) as { seller_id: string; total: number | string }[];
  const payoutRows = (payouts.data ?? []) as {
    seller_id: string;
    amount: number | string;
    status: string;
  }[];

  const revenueBySeller = new Map<string, { total: number; count: number }>();
  for (const order of orderRows) {
    const current = revenueBySeller.get(order.seller_id) ?? { total: 0, count: 0 };
    current.total += Number(order.total);
    current.count += 1;
    revenueBySeller.set(order.seller_id, current);
  }

  const paidBySeller = new Map<string, number>();
  for (const payout of payoutRows) {
    if (payout.status !== 'paid') continue;
    paidBySeller.set(
      payout.seller_id,
      (paidBySeller.get(payout.seller_id) ?? 0) + Number(payout.amount),
    );
  }

  return sellerRows
    .map((seller) => {
      const delivered = revenueBySeller.get(seller.id) ?? { total: 0, count: 0 };
      const rate = Number(seller.commission_rate);
      const commission = round2((delivered.total * rate) / 100);
      const netEarnings = round2(delivered.total - commission);
      const paidTotal = round2(paidBySeller.get(seller.id) ?? 0);

      return {
        sellerId: seller.id,
        storeName: seller.store_name,
        storeSlug: seller.store_slug,
        commissionRate: rate,
        deliveredOrders: delivered.count,
        deliveredRevenue: round2(delivered.total),
        commission,
        netEarnings,
        paidTotal,
        outstanding: round2(Math.max(netEarnings - paidTotal, 0)),
      };
    })
    .filter((row) => row.deliveredRevenue > 0)
    .sort((a, b) => b.outstanding - a.outstanding);
}

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

/* -------------------------------------------------------------------------- */
/*  Banners                                                                   */
/* -------------------------------------------------------------------------- */

export interface AdminBannerRow {
  id: string;
  title: string;
  subtitle: string | null;
  button_text: string | null;
  link: string | null;
  image: string | null;
  sort_order: number;
  is_active: boolean;
  created_at: string;
}

export async function listAllBanners(db: DbClient): Promise<AdminBannerRow[]> {
  const { data, error } = await db
    .from('banners')
    .select('id, title, subtitle, button_text, link, image, sort_order, is_active, created_at')
    .order('sort_order', { ascending: true })
    .order('created_at', { ascending: false });

  if (error) {
    console.error('[admin.listAllBanners]', error.message);
    return [];
  }

  return (data ?? []) as AdminBannerRow[];
}
