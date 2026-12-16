/**
 * Direct seller UPI helpers (framework-free, safe on client and server).
 *
 * Money never passes through Tijaaret: every seller order has its own amount
 * and the buyer pays that amount straight to the seller's UPI ID. A dynamic
 * QR is built from the UPI ID + exact order total so the buyer cannot mistype
 * the amount.
 */

import type { DeliveryMethod } from '@/lib/types';

/** One prospective order line, snapshotted before payment. */
export interface UpiDraftLine {
  product_id: string;
  qty: number;
  price: number;
}

/** Everything needed to create the real order after the buyer pays. */
export interface UpiDraftPayload {
  lines: UpiDraftLine[];
  delivery_method: DeliveryMethod;
  delivery_charge: number;
  pickup_address: string | null;
  pickup_phone: string | null;
  address: Record<string, string>;
}

/** A UPI VPA looks like `name@bank` (letters, digits, dot, dash, underscore). */
export const UPI_ID_PATTERN = /^[a-zA-Z0-9._-]{2,256}@[a-zA-Z][a-zA-Z0-9.-]{1,63}$/;

/** UTR / UPI reference numbers are alphanumeric; banks use 12–22 characters. */
export const UTR_PATTERN = /^[A-Za-z0-9]{6,64}$/;

export function isValidUpiId(value: string): boolean {
  return UPI_ID_PATTERN.test(value.trim());
}

export function isValidUtr(value: string): boolean {
  return UTR_PATTERN.test(value.trim());
}

export function normalizeUpiId(value: string): string {
  return value.trim().toLowerCase();
}

export function normalizeUtr(value: string): string {
  return value.trim().toUpperCase();
}

/**
 * Builds the standard UPI deep link (works in GPay, PhonePe, Paytm, BHIM …).
 * `am` is the exact order total; `tn` is the note shown in the payer's app.
 */
export function buildUpiUri(input: {
  upiId: string;
  payeeName: string;
  amount: number;
  reference?: string;
}): string {
  const amount = Math.max(0, Math.round((Number(input.amount) || 0) * 100) / 100).toFixed(2);
  const parts = [
    `pa=${encodeURIComponent(input.upiId.trim())}`,
    `pn=${encodeURIComponent(input.payeeName.trim().slice(0, 60) || 'Tijaaret seller')}`,
    `am=${amount}`,
    'cu=INR',
  ];

  if (input.reference?.trim()) {
    parts.push(`tn=${encodeURIComponent(input.reference.trim().slice(0, 50))}`);
  }

  return `upi://pay?${parts.join('&')}`;
}
