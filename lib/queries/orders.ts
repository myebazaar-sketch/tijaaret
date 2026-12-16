/**
 * Buyer order read models (dashboard + order detail with review entry points).
 */

import type { DbClient } from '@/lib/supabaseServer';
import type { DeliveryMethod, OrderStatus, PaymentStatus } from '@/lib/types';

export interface BuyerOrderSummary {
  id: string;
  total: number | string;
  status: OrderStatus;
  payment_method: string;
  payment_status: PaymentStatus;
  /** Drives the delivery-aware wording of the status ("Out for delivery"). */
  delivery_method: DeliveryMethod | null;
  created_at: string;
  seller: { store_name: string; store_slug: string } | null;
  order_items: { count: number }[];
}

export interface BuyerOrderItemRow {
  id: string;
  qty: number;
  price: number | string;
  product: { id: string; name: string; slug: string; images: string[] } | null;
}

export interface BuyerOrderDetail {
  id: string;
  total: number | string;
  status: OrderStatus;
  payment_method: string;
  payment_status: PaymentStatus;
  seller_upi_id: string | null;
  seller_upi_name: string | null;
  payment_utr: string | null;
  payment_submitted_at: string | null;
  payment_verified_at: string | null;
  payment_note: string | null;
  delivery_method: DeliveryMethod | null;
  delivery_charge: number | string;
  pickup_address: string | null;
  pickup_phone: string | null;
  /** Courier details, shown to the buyer once the seller ships. */
  tracking_courier: string | null;
  tracking_number: string | null;
  tracking_url: string | null;
  address: Record<string, string | undefined> | null;
  created_at: string;
  seller: { store_name: string; store_slug: string; whatsapp_number: string | null } | null;
  items: BuyerOrderItemRow[];
}

export async function listBuyerOrders(db: DbClient, buyerId: string): Promise<BuyerOrderSummary[]> {
  const { data, error } = await db
    .from('orders')
    .select(
      'id, total, status, payment_method, payment_status, delivery_method, created_at, seller:sellers!orders_seller_id_fkey ( store_name, store_slug ), order_items(count)',
    )
    .eq('buyer_id', buyerId)
    .order('created_at', { ascending: false });

  if (error) {
    console.error('[orders.listBuyerOrders]', error.message);
    return [];
  }

  return (data ?? []) as unknown as BuyerOrderSummary[];
}

export async function getBuyerOrder(
  db: DbClient,
  orderId: string,
): Promise<BuyerOrderDetail | null> {
  const { data, error } = await db
    .from('orders')
    .select(
      `id, total, status, payment_method, payment_status, address, created_at,
       seller_upi_id, seller_upi_name, payment_utr, payment_submitted_at,
       payment_verified_at, payment_note,
       delivery_method, delivery_charge, pickup_address, pickup_phone,
       tracking_courier, tracking_number, tracking_url,
       seller:sellers!orders_seller_id_fkey ( store_name, store_slug, whatsapp_number ),
       items:order_items ( id, qty, price, product:products!order_items_product_id_fkey ( id, name, slug, images ) )`,
    )
    .eq('id', orderId)
    .maybeSingle();

  if (error) {
    console.error('[orders.getBuyerOrder]', error.message);
    return null;
  }

  return (data as unknown as BuyerOrderDetail | null) ?? null;
}

/** Product ids this buyer has already reviewed — used to hide the review form. */
export async function getReviewedProductIds(db: DbClient, buyerId: string): Promise<Set<string>> {
  const { data, error } = await db
    .from('reviews')
    .select('product_id')
    .eq('buyer_id', buyerId);

  if (error) return new Set();
  return new Set(((data ?? []) as { product_id: string }[]).map((row) => row.product_id));
}
