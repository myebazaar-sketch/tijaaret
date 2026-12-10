/**
 * Local-selling shared vocabulary.
 *
 * Imported by both Server Components and Client Components, so it must stay
 * free of `next/headers`, database clients and any other server-only import.
 */

import { slugify } from '@/lib/utils';
import type { LocalDeliveryType, LocalRadius, SellingType } from '@/lib/types';

/* -------------------------------------------------------------------------- */
/*  Cities                                                                    */
/* -------------------------------------------------------------------------- */

/** Cities offered in the seller and buyer dropdowns (real, served by the app). */
export const LOCAL_CITIES = [
  'Gurugram',
  'Delhi',
  'Noida',
  'Mumbai',
  'Hyderabad',
  'Lucknow',
  'Jaipur',
  'Bengaluru',
  'Pune',
  'Kolkata',
  'Ahmedabad',
  'Chennai',
  'Indore',
  'Bhopal',
  'Patna',
  'Kanpur',
  'Varanasi',
  'Chandigarh',
  'Surat',
  'Kochi',
] as const;

/** Canonical display spelling of a city ("Gurgaon" -> "Gurugram", "gurgaon" -> "Gurugram"). */
export function canonicalCity(city: string): string {
  const key = rawCity(city);
  if (!key) return '';

  const group = CITY_GROUPS.find((names) => names.some((name) => rawCity(name) === key));
  return group?.[0] ?? city.replace(/\s+/g, ' ').trim();
}

/** "Gurgaon" -> "gurugram" (canonical, clean URL segment for /city/[city]). */
export function citySlug(city: string): string {
  return slugify(canonicalCity(city));
}

/** Canonical display name for a URL segment: "gurugram" -> "Gurugram". */
export function cityFromSlug(slug: string): string {
  const decoded = decodeURIComponent(slug).replace(/-/g, ' ').trim();
  const known = LOCAL_CITIES.find((city) => citySlug(city) === citySlug(decoded));
  if (known) return known;

  return decoded
    .split(/\s+/)
    .filter(Boolean)
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1).toLowerCase())
    .join(' ');
}

/** Comparison key for city strings (" Gurugram " === "gurgaon"). */
function rawCity(city?: string | null): string {
  return (city ?? '').replace(/\s+/g, ' ').trim().toLowerCase();
}

/**
 * The same place is often spelled two ways (the store profile may say
 * "Gurgaon" while the buyer picks "Gurugram"). Each group lists alternative
 * spellings; the first entry is the canonical one used for comparison.
 */
const CITY_GROUPS: string[][] = [
  ['Gurugram', 'Gurgaon'],
  ['Bengaluru', 'Bangalore'],
  ['Mumbai', 'Bombay'],
  ['Kolkata', 'Calcutta'],
  ['Chennai', 'Madras'],
  ['Kochi', 'Cochin'],
  ['Pune', 'Poona'],
  ['Mysuru', 'Mysore'],
  ['Thiruvananthapuram', 'Trivandrum'],
  ['Vadodara', 'Baroda'],
];

/** All known spellings of a city (canonical first), for ILIKE queries. */
export function cityAliases(city: string): string[] {
  const key = rawCity(city);
  if (!key) return [];

  const group = CITY_GROUPS.find((names) => names.some((name) => rawCity(name) === key));
  return group ? [...group] : [city.replace(/\s+/g, ' ').trim()];
}

/** Canonical comparison key for city strings (" Gurugram " === "gurgaon"). */
export function normalizeCity(city?: string | null): string {
  return rawCity(canonicalCity(city ?? ''));
}

/** True when two city strings refer to the same place (spelling-tolerant). */
export function citiesMatch(a?: string | null, b?: string | null): boolean {
  const left = normalizeCity(a);
  const right = normalizeCity(b);
  return left !== '' && right !== '' && left === right;
}

/**
 * Value for a PostgREST `or(...)` filter that matches any spelling of a city.
 * Characters that would break the filter grammar are stripped.
 */
export function cityOrFilter(city: string, column = 'local_city'): string {
  return cityAliases(city)
    .map((name) => name.replace(/[%,()*\\:"]/g, ' ').replace(/\s+/g, ' ').trim())
    .filter(Boolean)
    .map((name) => `${column}.ilike.${name}`)
    .join(',');
}

/* -------------------------------------------------------------------------- */
/*  Selling type                                                              */
/* -------------------------------------------------------------------------- */

export const SELLING_TYPE_OPTIONS: {
  value: SellingType;
  label: string;
  description: string;
}[] = [
  {
    value: 'all_india',
    label: 'All India',
    description: 'Ship anywhere in India',
  },
  {
    value: 'local_only',
    label: 'Local Only',
    description: 'Only buyers in my city can buy',
  },
  {
    value: 'both',
    label: 'Both',
    description: 'All India + Local Pickup / Local Delivery also available',
  },
];

/** Sellers who choose local delivery must supply these fields. */
export function needsLocalDetails(sellingType: SellingType): boolean {
  return sellingType === 'local_only' || sellingType === 'both';
}

/* -------------------------------------------------------------------------- */
/*  Delivery + radius                                                         */
/* -------------------------------------------------------------------------- */

export const DELIVERY_TYPE_OPTIONS: {
  value: LocalDeliveryType;
  label: string;
  buyerLabel: string;
}[] = [
  {
    value: 'pickup_only',
    label: 'Pickup from Shop Only',
    buyerLabel: 'Pickup from Shop',
  },
  {
    value: 'seller_delivery',
    label: 'I Will Deliver Myself in City',
    buyerLabel: 'Seller will deliver in city',
  },
  {
    value: 'both',
    label: 'Both Pickup + Delivery',
    buyerLabel: 'Pickup from Shop or seller delivery in city',
  },
];

export const RADIUS_OPTIONS: { value: LocalRadius; label: string }[] = [
  { value: '5km', label: 'Within 5 km' },
  { value: '10km', label: 'Within 10 km' },
  { value: '25km', label: 'Within 25 km' },
  { value: 'city_only', label: 'Same city only' },
];

export function deliveryTypeLabel(value?: string | null): string | null {
  return DELIVERY_TYPE_OPTIONS.find((option) => option.value === value)?.buyerLabel ?? null;
}

export function radiusLabel(value?: string | null): string | null {
  return RADIUS_OPTIONS.find((option) => option.value === value)?.label ?? null;
}

/* -------------------------------------------------------------------------- */
/*  Privacy helpers                                                           */
/* -------------------------------------------------------------------------- */

/**
 * "9876543210" -> "98XXX X3210".
 * Shown to buyers so the pickup can be coordinated without publishing the
 * seller's full number in the page.
 */
export function maskPhone(phone?: string | null): string | null {
  const digits = (phone ?? '').replace(/\D/g, '');
  if (digits.length < 6) return null;
  if (digits.length >= 10) {
    return `${digits.slice(0, 2)}XXX X${digits.slice(-4)}`;
  }
  return `${digits.slice(0, 1)}XXX ${digits.slice(-2)}`;
}
