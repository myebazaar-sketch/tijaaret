/**
 * Catalogue configuration.
 *
 * Pure data + helpers, safe to import from Client Components (the product form
 * needs it at runtime). Category *records* still come from Supabase — this file
 * only describes which extra attribute fields a category exposes and which
 * categories are food (so the Halal / Veg markers are relevant).
 */

import type { VegStatus } from './types';

export interface AttributeField {
  key: string;
  label: string;
  placeholder?: string;
  options?: string[];
}

const DEFAULT_FIELDS: AttributeField[] = [
  { key: 'size', label: 'Size / Weight', placeholder: 'e.g. 500 g, 12 ml, Medium' },
  { key: 'colour', label: 'Colour', placeholder: 'e.g. Ivory, Black' },
];

/**
 * Keyed by `categories.slug`. Keep the keys stable — they are stored inside
 * `products.attributes` as JSON.
 */
export const ATTRIBUTE_FIELDS: Record<string, AttributeField[]> = {
  fashion: [
    { key: 'size', label: 'Size', options: ['XS', 'S', 'M', 'L', 'XL', 'XXL', '3XL'] },
    { key: 'colour', label: 'Colour' },
    { key: 'fabric', label: 'Fabric', placeholder: 'e.g. Cotton, Rayon' },
    { key: 'fit', label: 'Fit', placeholder: 'e.g. Regular, Relaxed' },
  ],
  'modest-wear': [
    { key: 'size', label: 'Size', options: ['XS', 'S', 'M', 'L', 'XL', 'XXL', '3XL'] },
    { key: 'colour', label: 'Colour' },
    { key: 'fabric', label: 'Fabric', placeholder: 'e.g. Georgette, Linen' },
    { key: 'length', label: 'Length', placeholder: 'e.g. 56 inch' },
  ],
  'grocery-staples': [
    { key: 'net_weight', label: 'Net Weight', placeholder: 'e.g. 1 kg' },
    { key: 'pack_type', label: 'Pack Type', placeholder: 'e.g. Pouch, Jar' },
    { key: 'shelf_life', label: 'Shelf Life', placeholder: 'e.g. 9 months' },
  ],
  'halal-foods': [
    { key: 'net_weight', label: 'Net Weight', placeholder: 'e.g. 500 g' },
    { key: 'pack_type', label: 'Pack Type', placeholder: 'e.g. Vacuum pack' },
    { key: 'shelf_life', label: 'Shelf Life', placeholder: 'e.g. 6 months' },
  ],
  'dates-dry-fruits': [
    { key: 'net_weight', label: 'Net Weight', placeholder: 'e.g. 500 g' },
    { key: 'origin', label: 'Origin', placeholder: 'e.g. Madinah, Iran' },
    { key: 'grade', label: 'Grade', placeholder: 'e.g. Premium, A Grade' },
  ],
  'attars-fragrance': [
    { key: 'volume', label: 'Volume', placeholder: 'e.g. 12 ml' },
    { key: 'notes', label: 'Fragrance Notes', placeholder: 'e.g. Oud, Rose' },
    { key: 'concentration', label: 'Type', options: ['Attar oil', 'Eau de parfum', 'Body mist'] },
  ],
  'beauty-personal-care': [
    { key: 'volume', label: 'Volume / Weight', placeholder: 'e.g. 100 ml' },
    { key: 'skin_type', label: 'Suitable For', placeholder: 'e.g. All skin types' },
    { key: 'form', label: 'Form', options: ['Cream', 'Oil', 'Serum', 'Soap', 'Powder'] },
  ],
  'home-kitchen': [
    { key: 'size', label: 'Size / Capacity', placeholder: 'e.g. 2 L, 24 cm' },
    { key: 'material', label: 'Material', placeholder: 'e.g. Stainless steel' },
    { key: 'colour', label: 'Colour' },
  ],
  'islamic-books-learning': [
    { key: 'language', label: 'Language', placeholder: 'e.g. English, Arabic' },
    { key: 'pages', label: 'Pages', placeholder: 'e.g. 240' },
    { key: 'binding', label: 'Binding', options: ['Paperback', 'Hardcover'] },
  ],
  'prayer-essentials': [
    { key: 'size', label: 'Size', placeholder: 'e.g. 110 x 70 cm' },
    { key: 'material', label: 'Material', placeholder: 'e.g. Velvet, Cotton' },
    { key: 'colour', label: 'Colour' },
  ],
  electronics: [
    { key: 'model', label: 'Model', placeholder: 'e.g. TWS-A2' },
    { key: 'warranty', label: 'Warranty', placeholder: 'e.g. 6 months' },
    { key: 'colour', label: 'Colour' },
  ],
  'toys-baby': [
    { key: 'age_group', label: 'Age Group', placeholder: 'e.g. 3-5 years' },
    { key: 'material', label: 'Material', placeholder: 'e.g. BPA-free plastic' },
  ],
  'honey-wellness': [
    { key: 'net_weight', label: 'Net Weight', placeholder: 'e.g. 500 g' },
    { key: 'source', label: 'Source', placeholder: 'e.g. Wild forest' },
    { key: 'form', label: 'Form', options: ['Raw honey', 'Capsules', 'Powder', 'Syrup'] },
  ],
};

/** Attribute fields for a category slug (falls back to a generic pair). */
export function getAttributeFields(categorySlug: string | null | undefined): AttributeField[] {
  if (!categorySlug) return DEFAULT_FIELDS;
  return ATTRIBUTE_FIELDS[categorySlug] ?? DEFAULT_FIELDS;
}

/**
 * Categories where dietary/trust markers (Halal, Veg, Alcohol-free) make sense.
 * The product form only shows those controls for these categories.
 */
export const FOOD_CATEGORY_SLUGS = [
  'grocery-staples',
  'halal-foods',
  'dates-dry-fruits',
  'honey-wellness',
  'beauty-personal-care',
] as const;

export function isFoodCategory(slug: string | null | undefined): boolean {
  if (!slug) return false;
  return (FOOD_CATEGORY_SLUGS as readonly string[]).includes(slug);
}

export const VEG_LABELS: Record<VegStatus, string> = {
  veg: 'Veg',
  non_veg: 'Non-Veg',
  na: '',
};

/** Live discount percentage for the product form (MRP -> price). */
export function discountFromPrices(price: number, mrp: number | null): number {
  if (!mrp || mrp <= 0 || mrp <= price) return 0;
  return Math.round(((mrp - price) / mrp) * 100);
}
