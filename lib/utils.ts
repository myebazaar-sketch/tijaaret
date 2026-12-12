import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

/** Tailwind-safe className combiner. */
export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

/** "Kashmiri Saffron 1g" -> "kashmiri-saffron-1g" */
export function slugify(input: string): string {
  return input
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '') // strip diacritics
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s-]/g, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '');
}

/** ₹1,299.00 — uses the en-IN locale for lakh grouping. */
export function formatPrice(value: number | string, currency = 'INR'): string {
  const amount = typeof value === 'string' ? Number(value) : value;
  if (!Number.isFinite(amount)) return '';

  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency,
    maximumFractionDigits: 2,
  }).format(amount);
}

/** Percentage discount vs MRP, or 0 when there is none. */
export function discountPercent(price: number, mrp: number | null): number {
  if (!mrp || mrp <= 0 || mrp <= price) return 0;
  return Math.round(((mrp - price) / mrp) * 100);
}

/**
 * Buyer-facing label for a seller's preparation time.
 *
 *   null/undefined -> null (nothing is rendered)
 *   0              -> "Same-day dispatch"
 *   1              -> "Ready in 1 day"
 *   3              -> "Ready in 3 days"
 */
export function preparationTimeLabel(days: number | null | undefined): string | null {
  if (days === null || days === undefined) return null;

  const value = Number(days);
  if (!Number.isFinite(value) || value < 0) return null;

  if (value === 0) return 'Same-day dispatch';
  if (value === 1) return 'Ready in 1 day';
  return `Ready in ${value} days`;
}

/** Deterministic initials for avatar fallbacks. */
export function initials(name?: string | null): string {
  if (!name) return '?';
  return name
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part.charAt(0).toUpperCase())
    .join('');
}

/** First image of a product, or null. */
export function primaryImage(images: string[] | null | undefined): string | null {
  return images && images.length > 0 ? (images[0] ?? null) : null;
}

/**
 * Buyer-facing label for a seller's certification note.
 *
 * Sellers often paste only their FSSAI licence number into the free-text note
 * (the field's placeholder is "e.g. FSSAI Certified, ISI Marked"). A bare
 * licence number is labelled so buyers know what the digits are; anything else
 * ("ISI Marked", "FSSAI Certified") is shown as typed.
 */
export function certificationLabel(note: string | null | undefined): string | null {
  const text = (note ?? '').trim();
  if (!text) return null;

  const compact = text.replace(/\s+/g, '');
  return /^\d{8,}$/.test(compact) ? `FSSAI No. ${text}` : text;
}

/** Build a Supabase Storage public URL from an object path. */
export function storagePublicUrl(bucket: string, path: string | null): string | null {
  if (!path) return null;
  if (path.startsWith('http://') || path.startsWith('https://')) return path;

  const base = process.env.NEXT_PUBLIC_SUPABASE_URL ?? '';
  if (!base) return null;
  return `${base.replace(/\/+$/, '')}/storage/v1/object/public/${bucket}/${path.replace(/^\/+/, '')}`;
}
