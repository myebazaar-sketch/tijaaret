/**
 * The order fulfilment flow, shared by the seller action (server) and the
 * seller dashboard (client/server components).
 *
 * Framework-free on purpose: a `'use server'` module may only export async
 * functions, so the rules cannot live there.
 */

import type { DeliveryMethod, OrderStatus, PaymentStatus } from '@/lib/types';

/**
 * The only moves a seller may make. Refunds and reopening a cancelled order
 * belong to support, so they are not listed.
 */
export const SELLER_TRANSITIONS: Record<OrderStatus, OrderStatus[]> = {
  pending: ['confirmed', 'cancelled'],
  confirmed: ['packed', 'cancelled'],
  packed: ['shipped', 'cancelled'],
  shipped: ['delivered'],
  delivered: [],
  cancelled: [],
  refunded: [],
};

/** Statuses the seller still has to act on — drives the dashboard counter. */
export const OPEN_ORDER_STATUSES: OrderStatus[] = ['pending', 'confirmed', 'packed', 'shipped'];

/** The single "next step" the seller is offered for a status. */
export const SELLER_NEXT_STATUS: Partial<Record<OrderStatus, OrderStatus>> = {
  pending: 'confirmed',
  confirmed: 'packed',
  packed: 'shipped',
  shipped: 'delivered',
};

/** Statuses where cancelling is still possible. */
export const CANCELLABLE_STATUSES: OrderStatus[] = ['pending', 'confirmed', 'packed'];

/** Human label for the seller's primary button at each step. */
export function sellerNextActionLabel(
  status: OrderStatus,
  method: DeliveryMethod | null,
): string | null {
  switch (status) {
    case 'pending':
      return 'Confirm order';
    case 'confirmed':
      return 'Mark packed';
    case 'packed':
      // Only a courier order is "shipped".
      if (method === 'pickup') return 'Ready for pickup';
      if (method === 'local_delivery') return 'Send for delivery';
      return 'Mark shipped';
    case 'shipped':
      return 'Mark delivered';
    default:
      return null;
  }
}

/** What the buyer is told at each step (kept in sync with the buyer page). */
export const STATUS_LABEL: Record<OrderStatus, string> = {
  pending: 'Pending',
  confirmed: 'Confirmed',
  packed: 'Packed',
  shipped: 'Shipped',
  delivered: 'Delivered',
  cancelled: 'Cancelled',
  refunded: 'Refunded',
};

/** For pickup / local delivery "shipped" means something else entirely. */
export function statusLabelFor(status: OrderStatus, method: DeliveryMethod | null): string {
  if (status === 'shipped') {
    if (method === 'pickup') return 'Ready for pickup';
    if (method === 'local_delivery') return 'Out for delivery';
  }
  return STATUS_LABEL[status];
}

/** Buyer/seller-facing wording for the direct UPI payment state. */
export const PAYMENT_STATUS_LABEL: Record<PaymentStatus, string> = {
  unpaid: 'Payment pending',
  submitted: 'Verification pending',
  paid: 'Payment received',
  rejected: 'Payment not received',
};

export function paymentStatusLabel(status: PaymentStatus | string | null | undefined): string {
  return PAYMENT_STATUS_LABEL[(status ?? 'unpaid') as PaymentStatus] ?? 'Payment pending';
}

/**
 * True when a UPI order still needs payment before the seller may confirm it.
 * COD orders (and any non-UPI method) are never blocked by this.
 */
export function isUpiPaymentPending(
  method: string | null | undefined,
  status: string | null | undefined,
): boolean {
  return method === 'upi' && status !== 'paid';
}
