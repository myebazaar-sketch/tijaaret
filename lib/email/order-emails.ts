import { createSupabaseAdminClient } from '@/lib/supabaseAdmin';
import { getSiteUrl } from '@/lib/env';
import { statusLabelFor } from '@/lib/order-flow';
import { sendEmail } from './client';
import {
  buyerOrderPlacedEmail,
  buyerOrderStatusEmail,
  buyerTrackingEmail,
  sellerNewOrderEmail,
  type EmailItem,
  type OrderEmailData,
} from './templates';
import type { DeliveryMethod, OrderStatus } from '@/lib/types';

/**
 * Order-related emails.
 *
 * These run AFTER the write has succeeded (see `after()` in the action files)
 * and swallow every error: a mail provider hiccup must never fail a checkout,
 * a status change or a tracking update.
 *
 * Reading is done with the service-role client because:
 *   - the buyer's email lives in `auth.users`, not in `profiles`;
 *   - the seller's address is not readable by the buyer's JWT;
 *   - `after()` runs once the request's cookies are gone.
 */

const METHOD_LABEL: Record<DeliveryMethod, string> = {
  pickup: 'Pickup from shop',
  local_delivery: 'Seller delivery in your city',
  standard: 'Standard shipping',
};

interface RawOrderRow {
  id: string;
  buyer_id: string;
  seller_id: string;
  total: number | string;
  status: OrderStatus;
  delivery_method: DeliveryMethod | null;
  tracking_courier: string | null;
  tracking_number: string | null;
  tracking_url: string | null;
  address: { full_name?: string; city?: string } | null;
  seller:
    | { store_name: string; user_id: string }
    | { store_name: string; user_id: string }[]
    | null;
  items:
    | {
        qty: number;
        price: number | string;
        product: { name: string } | { name: string }[] | null;
      }[]
    | null;
}

interface OrderContext extends OrderEmailData {
  buyerEmail: string | null;
  sellerEmail: string | null;
  status: OrderStatus;
  deliveryMethod: DeliveryMethod | null;
}

function first<T>(value: T | T[] | null): T | null {
  if (!value) return null;
  return Array.isArray(value) ? (value[0] ?? null) : value;
}

/** `auth.users.email`, or null. Never throws. */
async function emailForUser(userId: string): Promise<string | null> {
  try {
    const admin = createSupabaseAdminClient();
    const { data, error } = await admin.auth.admin.getUserById(userId);
    if (error) return null;
    return data.user?.email ?? null;
  } catch {
    return null;
  }
}

async function loadOrder(orderId: string): Promise<OrderContext | null> {
  const admin = createSupabaseAdminClient();

  const { data, error } = await admin
    .from('orders')
    .select(
      `id, buyer_id, seller_id, total, status, delivery_method,
       tracking_courier, tracking_number, tracking_url, address,
       seller:sellers!orders_seller_id_fkey ( store_name, user_id ),
       items:order_items ( qty, price, product:products!order_items_product_id_fkey ( name ) )`,
    )
    .eq('id', orderId)
    .maybeSingle();

  if (error || !data) {
    if (error) console.error('[email] loadOrder:', error.message);
    return null;
  }

  const row = data as unknown as RawOrderRow;
  const seller = first(row.seller);
  const siteUrl = getSiteUrl();

  const items: EmailItem[] = (row.items ?? []).map((item) => ({
    name: first(item.product)?.name ?? 'Item',
    qty: item.qty,
    price: Number(item.price) || 0,
  }));

  const [buyerEmail, sellerEmail] = await Promise.all([
    emailForUser(row.buyer_id),
    seller?.user_id ? emailForUser(seller.user_id) : Promise.resolve(null),
  ]);

  return {
    orderId: row.id,
    orderNumber: `#${row.id.slice(0, 8)}`,
    storeName: seller?.store_name ?? 'the store',
    buyerName: row.address?.full_name ?? 'there',
    items,
    total: Number(row.total) || 0,
    deliveryLabel: row.delivery_method
      ? METHOD_LABEL[row.delivery_method]
      : 'Delivery as agreed',
    buyerUrl: `${siteUrl}/orders/${row.id}`,
    sellerUrl: `${siteUrl}/seller/dashboard/orders/${row.id}`,
    tracking: {
      courier: row.tracking_courier,
      number: row.tracking_number,
      url: row.tracking_url,
    },
    buyerEmail,
    sellerEmail,
    status: row.status,
    deliveryMethod: row.delivery_method,
  };
}

/** Delivery-aware sentence for each step of the flow. */
function statusCopy(
  status: OrderStatus,
  storeName: string,
  method: DeliveryMethod | null,
  courier: string | null,
): { label: string; message: string } {
  const label = statusLabelFor(status, method);

  switch (status) {
    case 'confirmed':
      return {
        label,
        message: `${storeName} has confirmed your order and is getting it ready.`,
      };
    case 'packed':
      return {
        label,
        message: `Your order is packed and waiting to be handed over. We will email you again as soon as it moves.`,
      };
    case 'shipped':
      return {
        label,
        message:
          method === 'pickup'
            ? `Your order is ready to collect from ${storeName}. Bring the order number with you.`
            : method === 'local_delivery'
              ? `${storeName} has sent your order out for delivery in your city.`
              : `Your parcel is on its way${courier ? ` with ${courier}` : ''}. Follow it with the courier details below.`,
      };
    case 'delivered':
      return {
        label,
        message:
          'Your order was delivered. We hope everything is as expected — a short review helps other buyers and the seller.',
      };
    case 'cancelled':
      return {
        label,
        message: `${storeName} cancelled this order. If you paid online, the refund is processed by the marketplace.`,
      };
    case 'refunded':
      return {
        label,
        message: 'This order has been refunded to your original payment method.',
      };
    default:
      return {
        label,
        message: `Your order from ${storeName} is in progress.`,
      };
  }
}

/* -------------------------------------------------------------------------- */
/*  Public helpers — all fire-and-forget safe                                 */
/* -------------------------------------------------------------------------- */

/** New order: confirmation to the buyer, alert to the seller. */
export async function emailOrderPlaced(orderId: string): Promise<void> {
  try {
    const context = await loadOrder(orderId);
    if (!context) return;

    const jobs: Promise<boolean>[] = [];

    if (context.buyerEmail) {
      const { subject, html } = buyerOrderPlacedEmail(context);
      jobs.push(sendEmail({ to: context.buyerEmail, subject, html }));
    }

    if (context.sellerEmail) {
      const { subject, html } = sellerNewOrderEmail(context);
      jobs.push(sendEmail({ to: context.sellerEmail, subject, html }));
    }

    await Promise.allSettled(jobs);
  } catch (error) {
    console.error('[email] emailOrderPlaced:', error);
  }
}

/** Status moved: tell the buyer, including any tracking that was saved with it. */
export async function emailOrderStatus(
  orderId: string,
  status: OrderStatus,
): Promise<void> {
  try {
    const context = await loadOrder(orderId);
    if (!context || !context.buyerEmail) return;

    const { label, message } = statusCopy(
      status,
      context.storeName,
      context.deliveryMethod,
      context.tracking?.courier ?? null,
    );
    const { subject, html } = buyerOrderStatusEmail({
      ...context,
      statusLabel: label,
      statusMessage: message,
    });

    await sendEmail({ to: context.buyerEmail, subject, html });
  } catch (error) {
    console.error('[email] emailOrderStatus:', error);
  }
}

/** Tracking was added or corrected without a status change. */
export async function emailOrderTracking(orderId: string): Promise<void> {
  try {
    const context = await loadOrder(orderId);
    if (!context || !context.buyerEmail) return;

    const hasTracking = Boolean(context.tracking?.number || context.tracking?.url);
    if (!hasTracking) return;

    const { subject, html } = buyerTrackingEmail(context);
    await sendEmail({ to: context.buyerEmail, subject, html });
  } catch (error) {
    console.error('[email] emailOrderTracking:', error);
  }
}
