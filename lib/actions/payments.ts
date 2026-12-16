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
import { z } from 'zod';
import { createSupabaseServerClient } from '@/lib/supabaseServer';
import { getCurrentUser } from '@/lib/auth/session';
import { isSupabaseConfigured } from '@/lib/env';
import { isValidUtr, normalizeUtr } from '@/lib/payments';
import type { ActionResult } from '@/lib/types';

const NOT_CONNECTED = {
  ok: false as const,
  error: 'The marketplace database is not connected yet. Add your Supabase keys and retry.',
};

const PAYMENTS_MIGRATION =
  'Direct UPI payments are not enabled on this database yet. Apply supabase/seller-payments.sql and try again.';

const idsSchema = z.array(z.string().uuid()).min(1).max(50);

const submitSchema = z.object({
  orderId: z.string().uuid('That order is not valid.'),
  utr: z
    .string()
    .trim()
    .min(6, 'Enter the UPI reference / UTR number from your payment app.')
    .max(64, 'That reference number is too long.'),
});

/**
 * Which stores in the cart accept direct UPI. Only a boolean is returned —
 * the seller's actual UPI ID is snapshotted onto the order at checkout.
 */
export async function getSellerPaymentOptions(
  sellerIds: string[],
): Promise<ActionResult<Record<string, boolean>>> {
  if (!isSupabaseConfigured) return { ok: true, data: {} };

  // Signed-out buyers cannot reach the payment step anyway.
  const user = await getCurrentUser();
  if (!user) return { ok: true, data: {} };

  const parsed = idsSchema.safeParse(sellerIds);
  if (!parsed.success) return { ok: true, data: {} };

  const db = await createSupabaseServerClient();
  const { data, error } = await db
    .from('sellers')
    .select('id, accept_upi')
    .in('id', parsed.data);

  if (error) {
    // Before supabase/seller-payments.sql is applied, every store is COD-only.
    if (error.code !== '42703') {
      console.error('[payments.getSellerPaymentOptions]', error.message);
    }
    return { ok: true, data: {} };
  }

  const options: Record<string, boolean> = {};
  for (const row of (data ?? []) as { id: string; accept_upi: boolean | null }[]) {
    options[row.id] = Boolean(row.accept_upi);
  }
  return { ok: true, data: options };
}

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
