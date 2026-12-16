/**
 * Free WhatsApp click-to-chat helpers (no API keys, no paid messages).
 *
 * `wa.me` opens WhatsApp with the text pre-filled; the user taps Send.
 */

/** Normalises Indian numbers to 91XXXXXXXXXX. Returns null when invalid. */
export function normalizeWhatsAppPhone(value: string | null | undefined): string | null {
  const digits = (value ?? '').replace(/\D/g, '');
  if (/^[6-9]\d{9}$/.test(digits)) return `91${digits}`;
  if (/^91[6-9]\d{9}$/.test(digits)) return digits;
  if (/^0[6-9]\d{9}$/.test(digits)) return `91${digits.slice(1)}`;
  return null;
}

export function buildWhatsAppUrl(
  phone: string | null | undefined,
  message: string,
): string | null {
  const normalized = normalizeWhatsAppPhone(phone);
  if (!normalized) return null;
  return `https://wa.me/${normalized}?text=${encodeURIComponent(message)}`;
}

/** Short readable order reference used in chat messages. */
export function orderReference(orderId: string): string {
  return `#${orderId.slice(0, 8).toUpperCase()}`;
}
