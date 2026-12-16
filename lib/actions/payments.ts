'use server';

/**
 * Buyer-side direct UPI payment actions.
 *
 * Every seller order is paid separately to that store's own UPI ID. A buyer
 * can only submit a UTR/reference for their own order — the seller verifies it
 * from their dashboard (see `verifyUpiPayment` in lib/actions/seller.ts).
 *
 * The database trigger (`guard_order_fields`) additionally prevents a buyer
 * from ever marking an order as paid, even through a direct REST call.
 */

import { revalidatePath } from 'next/cache';
import { after } from 'next/server';
import { z } from 'zod';
import { createSupabaseServerClient } from '@/lib/supabaseServer';
import { createSupabaseAdminClient } from '@/lib/supabaseAdmin';
import { getCurrentUser } from '@/lib/auth/session';
import { isSupabaseConfigured } from '@/lib/env';
import { emailOrderPlaced } from '@/lib/email/order-emails';
import { isValidUtr, normalizeUtr, type UpiDraftPayload } from '@/lib/payments';
import type { ActionResult } from '@/lib/types';

const NOT_CONNECTED = {
  ok: false as const,
  error: 'The marketplace database is not connected yet. Add your Supabase keys and retry.',
};

const PAYMENTS_MIGRATION =
  'Direct UPI payments are not enabled on this database yet. Apply supabase/seller-payments.sql and try again.';

const submitSchema = z.object({
  orderId: z.string().uuid('That order is not valid.'),
  utr: z
    .string()
    .trim()
    .min(6, 'Enter the UPI reference / UTR number from your payment app.')
    .max(64, 'That reference number is too long.'),
});

/**
 * Buyer says "I have paid" for one seller order and supplies the UPI
 * reference (UTR). The seller still has to verify it before the order can move
 * past pending.
 */
export async function submitUpiPayment(
  orderId: string,
  utr: string,
): Promise<ActionResult<{ status: 'submitted' }>> {
  if (!isSupabaseConfigured) return NOT_CONNECTED;

  const user = await getCurrentUser();
  if (!user) return { ok: false, error: 'Please sign in to submit a payment.' };

  const parsed = submitSchema.safeParse({ orderId, utr });
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    return {
      ok: false,
      error: issue?.message ?? 'Enter the UPI reference / UTR number.',
      fieldErrors: { utr: issue?.message ?? 'Check the reference number.' },
    };
  }

  const cleanUtr = normalizeUtr(parsed.data.utr);
  if (!isValidUtr(cleanUtr)) {
    return {
      ok: false,
      error: 'The UPI reference should use letters and numbers only (6–64 characters).',
      fieldErrors: { utr: 'Letters and numbers only.' },
    };
  }

  const db = await createSupabaseServerClient();
  const { data: current, error: readError } = await db
    .from('orders')
    .select('id, buyer_id, payment_method, payment_status')
    .eq('id', parsed.data.orderId)
    .eq('buyer_id', user.id)
    .maybeSingle();

  if (readError) {
    if (readError.code === '42703') return { ok: false, error: PAYMENTS_MIGRATION };
    console.error('[payments.submitUpiPayment] read failed:', readError.message);
    return { ok: false, error: 'We could not load that order. Please try again.' };
  }

  if (!current) {
    return { ok: false, error: 'That order was not found in your account.' };
  }

  const order = current as { payment_method: string; payment_status: string };

  if (order.payment_method !== 'upi') {
    return {
      ok: false,
      error: 'This order is paid by Cash on Delivery — no UPI payment is needed.',
    };
  }

  if (order.payment_status === 'paid') {
    return { ok: false, error: 'This payment is already marked received.' };
  }

  // Double-click / refresh after submitting: treat as already done.
  if (order.payment_status === 'submitted') {
    return { ok: true, data: { status: 'submitted' } };
  }

  const { error } = await db
    .from('orders')
    .update({
      payment_status: 'submitted',
      payment_utr: cleanUtr,
      payment_submitted_at: new Date().toISOString(),
      payment_verified_at: null,
      payment_note: null,
    })
    .eq('id', parsed.data.orderId)
    .eq('buyer_id', user.id);

  if (error) {
    if (error.code === '42703') return { ok: false, error: PAYMENTS_MIGRATION };
    console.error('[payments.submitUpiPayment] update failed:', error.message);
    return { ok: false, error: 'We could not save your payment reference. Please try again.' };
  }

  revalidatePath('/orders');
  revalidatePath(`/orders/${parsed.data.orderId}`);
  revalidatePath('/checkout/success');
  return { ok: true, data: { status: 'submitted' } };
}

const draftSchema = z.object({
  draftId: z.string().uuid('That payment is not valid.'),
  utr: z
    .string()
    .trim()
    .min(6, 'Enter the UPI reference / UTR number from your payment app.')
    .max(64, 'That reference number is too long.'),
});

interface PaymentDraftRow {
  id: string;
  buyer_id: string;
  seller_id: string;
  store_name: string;
  upi_id: string;
  upi_name: string;
  amount: number | string;
  payload: UpiDraftPayload | null;
  status: string;
  order_id: string | null;
}

/**
 * Payment-first UPI checkout: the buyer has paid one store's draft and submits
 * the UTR. ONLY NOW is the real order row created (with the payment reference)
 * and the "order placed" emails sent. Multi-seller carts have one draft per
 * store; each store's order is born as soon as that store's payment is
 * submitted.
 *
 * Idempotent: the order id is the draft id, so a double click/retry cannot
 * create two orders.
 */
export async function submitDraftUpiPayment(
  draftId: string,
  utr: string,
): Promise<ActionResult<{ orderId: string; status: 'submitted' }>> {
  if (!isSupabaseConfigured) return NOT_CONNECTED;

  const user = await getCurrentUser();
  if (!user) return { ok: false, error: 'Please sign in to submit a payment.' };

  const parsed = draftSchema.safeParse({ draftId, utr });
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    return {
      ok: false,
      error: issue?.message ?? 'Enter the UPI reference / UTR number.',
      fieldErrors: { utr: issue?.message ?? 'Check the reference number.' },
    };
  }

  const cleanUtr = normalizeUtr(parsed.data.utr);
  if (!isValidUtr(cleanUtr)) {
    return {
      ok: false,
      error: 'The UPI reference should use letters and numbers only (6–64 characters).',
      fieldErrors: { utr: 'Letters and numbers only.' },
    };
  }

  let admin;
  try {
    admin = createSupabaseAdminClient();
  } catch {
    return {
      ok: false,
      error: 'Direct UPI payments are not configured on this server. Please contact support.',
    };
  }

  const { data: draftData, error: draftError } = await admin
    .from('payment_drafts')
    .select('id, buyer_id, seller_id, store_name, upi_id, upi_name, amount, payload, status, order_id')
    .eq('id', parsed.data.draftId)
    .eq('buyer_id', user.id)
    .maybeSingle();

  if (draftError) {
    if (
      draftError.code === '42P01' ||
      draftError.code === '42703' ||
      draftError.code === 'PGRST205' ||
      /payment_drafts/i.test(draftError.message) ||
      /schema cache/i.test(draftError.message)
    ) {
      return { ok: false, error: PAYMENTS_MIGRATION };
    }
    console.error('[payments.submitDraftUpiPayment] draft read failed:', draftError.message);
    return { ok: false, error: 'We could not load this payment. Please try again.' };
  }
  if (!draftData) {
    return { ok: false, error: 'That payment was not found in your account.' };
  }

  const draft = draftData as PaymentDraftRow;
  if (draft.order_id) {
    return { ok: true, data: { orderId: draft.order_id, status: 'submitted' } };
  }

  const payload = draft.payload;
  if (!payload || !Array.isArray(payload.lines) || payload.lines.length === 0) {
    return {
      ok: false,
      error: 'This payment is incomplete. Please return to checkout and try again.',
    };
  }

  const now = new Date().toISOString();
  const orderId = draft.id;

  const { error: orderError } = await admin.from('orders').insert({
    id: orderId,
    buyer_id: user.id,
    seller_id: draft.seller_id,
    total: draft.amount,
    status: 'pending',
    payment_method: 'upi',
    payment_status: 'submitted',
    seller_upi_id: draft.upi_id,
    seller_upi_name: draft.upi_name,
    payment_utr: cleanUtr,
    payment_submitted_at: now,
    payment_verified_at: null,
    payment_note: null,
    delivery_method: payload.delivery_method ?? null,
    delivery_charge: Number(payload.delivery_charge) || 0,
    pickup_address: payload.pickup_address ?? null,
    pickup_phone: payload.pickup_phone ?? null,
    address: payload.address ?? {},
  });

  // Duplicate key = a concurrent retry already created this order (same id).
  if (orderError && orderError.code !== '23505') {
    console.error('[payments.submitDraftUpiPayment] order insert failed:', orderError.message);
    return { ok: false, error: 'We could not place your order. Please try again.' };
  }

  if (!orderError) {
    const { error: itemsError } = await admin.from('order_items').insert(
      payload.lines.map((line) => ({
        order_id: orderId,
        product_id: line.product_id,
        qty: line.qty,
        price: line.price,
      })),
    );

    if (itemsError) {
      console.error('[payments.submitDraftUpiPayment] items insert failed:', itemsError.message);
      // Roll back the half-created order so the buyer can retry cleanly.
      await admin.from('order_items').delete().eq('order_id', orderId);
      await admin.from('orders').delete().eq('id', orderId);
      return {
        ok: false,
        error: 'We could not save the items in your order. Please try again.',
      };
    }
  }

  const { error: draftUpdateError } = await admin
    .from('payment_drafts')
    .update({
      status: 'submitted',
      payment_utr: cleanUtr,
      payment_submitted_at: now,
      order_id: orderId,
    })
    .eq('id', draft.id)
    .eq('buyer_id', user.id);

  if (draftUpdateError) {
    console.error('[payments.submitDraftUpiPayment] draft update failed:', draftUpdateError.message);
    if (!orderError) {
      await admin.from('order_items').delete().eq('order_id', orderId);
      await admin.from('orders').delete().eq('id', orderId);
    }
    return { ok: false, error: 'We could not confirm your payment. Please try again.' };
  }

  revalidatePath('/orders');
  revalidatePath(`/orders/${orderId}`);
  revalidatePath('/seller/dashboard/orders');
  revalidatePath('/checkout/pay');
  revalidatePath('/checkout/success');

  // Order placed emails are sent NOW — after payment was submitted, never
  // before the buyer paid.
  if (!orderError) {
    after(async () => {
      await Promise.allSettled([emailOrderPlaced(orderId)]);
    });
  }

  return { ok: true, data: { orderId, status: 'submitted' } };
}
