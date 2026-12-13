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
  /** Must be filled before a listing can be saved (lib/actions/seller.ts). */
  required?: boolean;
}

const DEFAULT_FIELDS: AttributeField[] = [
  { key: 'size', label: 'Size / Weight', placeholder: 'e.g. 500 g, 12 ml, Medium' },
  { key: 'colour', label: 'Colour', placeholder: 'e.g. Ivory, Black' },
];

/**
 * The sub-category picker. Every shelf in the buyer-facing taxonomy has one,
 * so a listing is filed under the right type instead of a free-text guess.
 */
function typeField(options: string[]): AttributeField {
  return { key: 'type', label: 'Product Type', options, required: true };
}

/**
 * Keyed by `categories.slug`. Keep the keys stable — they are stored inside
 * `products.attributes` as JSON.
 */
export const ATTRIBUTE_FIELDS: Record<string, AttributeField[]> = {
  fashion: [
    typeField([
      "Men's T-Shirts",
      "Men's Shirts",
      "Men's Jeans",
      "Men's Kurtas",
      "Men's Suits",
      "Women's Kurtis",
      "Women's Sarees",
      "Women's Dresses",
      "Women's Suits",
      "Women's Tops",
      'Kids Fashion',
      'Winter Wear',
    ]),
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
    typeField([
      'Rice & Atta',
      'Dal & Pulses',
      'Spices & Masale',
      'Oil & Ghee',
      'Tea & Coffee',
      'Snacks & Biscuits',
      'Dry Fruits',
      'Sauces & Pickles',
      'Honey & Jams',
    ]),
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
    typeField([
      'Face Wash',
      'Moisturizers',
      'Shampoo',
      'Hair Oil',
      'Makeup',
      'Perfumes',
      'Deodorants',
      'Skin Care',
      "Men's Grooming",
    ]),
    { key: 'volume', label: 'Volume / Weight', placeholder: 'e.g. 100 ml' },
    { key: 'skin_type', label: 'Suitable For', placeholder: 'e.g. All skin types' },
    { key: 'form', label: 'Form', options: ['Cream', 'Oil', 'Serum', 'Soap', 'Powder'] },
  ],
  'home-kitchen': [
    typeField([
      'Cookware',
      'Dinner Sets',
      'Storage & Containers',
      'Bedsheets',
      'Curtains',
      'Home Decor',
      'Lighting',
      'Cleaning Supplies',
      'Kitchen Tools',
    ]),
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
    typeField([
      'Laptops',
      'Tablets',
      'Headphones',
      'Earphones',
      'Speakers',
      'Smart Watch',
      'Cameras',
      'Monitors',
      'Printers',
      'Home Appliances',
    ]),
    { key: 'brand', label: 'Brand', placeholder: 'e.g. boAt, HP, Samsung' },
    { key: 'model', label: 'Model', placeholder: 'e.g. TWS-A2' },
    { key: 'warranty', label: 'Warranty', placeholder: 'e.g. 6 months' },
    { key: 'colour', label: 'Colour' },
  ],
  'mobiles-accessories': [
    typeField([
      'Mobile Covers',
      'Chargers',
      'Power Banks',
      'Screen Guards',
      'Memory Cards',
      'Cables',
      'Holders',
    ]),
    { key: 'compatible_with', label: 'Compatible With', placeholder: 'e.g. iPhone 15, Redmi Note 13' },
    { key: 'colour', label: 'Colour' },
    { key: 'warranty', label: 'Warranty', placeholder: 'e.g. 6 months' },
  ],
  'health-wellness': [
    typeField([
      'Vitamins & Supplements',
      'Protein Powder',
      'Ayurvedic Products',
      'Health Drinks',
      'Medical Supplies',
      'Personal Care Devices',
    ]),
    { key: 'form', label: 'Form', options: ['Capsules', 'Tablets', 'Powder', 'Liquid', 'Syrup'] },
    { key: 'net_weight', label: 'Net Weight', placeholder: 'e.g. 500 g, 60 capsules' },
    { key: 'shelf_life', label: 'Shelf Life', placeholder: 'e.g. 18 months' },
  ],
  'toys-baby': [
    typeField([
      'Diapers',
      'Baby Food',
      'Baby Care',
      'Baby Clothing',
      'Feeding Bottles',
      'Strollers',
      'School Bags',
    ]),
    { key: 'age_group', label: 'Age Group', placeholder: 'e.g. 0-6 months, 3-5 years' },
    { key: 'material', label: 'Material', placeholder: 'e.g. BPA-free plastic' },
  ],
  'toys-games': [
    typeField([
      'Educational Toys',
      'Remote Cars',
      'Dolls',
      'Board Games',
      'Puzzles',
      'Outdoor Toys',
      'Soft Toys',
    ]),
    { key: 'age_group', label: 'Age Group', placeholder: 'e.g. 3-5 years' },
    { key: 'material', label: 'Material', placeholder: 'e.g. Wood, Plastic' },
  ],
  'sports-fitness': [
    typeField([
      'Gym Equipment',
      'Yoga Mats',
      'Dumbbells',
      'Cricket',
      'Football',
      'Badminton',
      'Cycling',
      'Water Bottles',
    ]),
    { key: 'material', label: 'Material', placeholder: 'e.g. Rubber, Steel' },
    { key: 'size', label: 'Size / Weight', placeholder: 'e.g. 5 kg, Size 5' },
    { key: 'colour', label: 'Colour' },
  ],
  'books-stationery': [
    typeField([
      'Fiction Books',
      'Non-Fiction',
      'School Books',
      'Notebooks',
      'Pens',
      'Art Supplies',
      'Office Supplies',
    ]),
    { key: 'language', label: 'Language', placeholder: 'e.g. English, Hindi' },
    { key: 'pages', label: 'Pages', placeholder: 'e.g. 240' },
    { key: 'binding', label: 'Binding', options: ['Paperback', 'Hardcover'] },
  ],
  footwear: [
    typeField([
      "Men's Shoes",
      "Men's Sandals",
      "Women's Heels",
      "Women's Sandals",
      'Sneakers',
      'Sports Shoes',
      'Kids Shoes',
      'Slippers',
    ]),
    {
      key: 'size',
      label: 'Shoe Size',
      placeholder: 'e.g. UK 8',
      required: true,
    },
    { key: 'colour', label: 'Colour' },
    { key: 'material', label: 'Material', placeholder: 'e.g. Leather, Mesh' },
  ],
  'watches-accessories': [
    typeField([
      "Men's Watches",
      "Women's Watches",
      'Sunglasses',
      'Belts',
      'Wallets',
      'Caps',
      'Jewellery',
    ]),
    { key: 'colour', label: 'Colour' },
    { key: 'material', label: 'Material', placeholder: 'e.g. Stainless steel, Leather' },
    { key: 'warranty', label: 'Warranty', placeholder: 'e.g. 12 months' },
  ],
  'bags-luggage': [
    typeField([
      'Backpacks',
      'Handbags',
      'Travel Bags',
      'Laptop Bags',
      'Suitcases',
      'Wallets & Purses',
    ]),
    { key: 'material', label: 'Material', placeholder: 'e.g. Polyester, Leather' },
    { key: 'size', label: 'Capacity / Size', placeholder: 'e.g. 30 L, 20 inch' },
    { key: 'colour', label: 'Colour' },
  ],
  'pets-and-accessories': [
    typeField([
      'Dog Food',
      'Cat Food',
      'Fish Food',
      'Bird Food',
      'Pet Toys',
      'Pet Accessories',
      'Pet Care',
    ]),
    { key: 'net_weight', label: 'Net Weight', placeholder: 'e.g. 1 kg' },
    { key: 'pack_type', label: 'Pack Type', placeholder: 'e.g. Pouch, Tub' },
  ],
  automotive: [
    typeField([
      'Car Accessories',
      'Bike Accessories',
      'Helmets',
      'Car Care',
      'Air Fresheners',
      'Tools',
    ]),
    {
      key: 'compatible_with',
      label: 'Compatible With',
      placeholder: 'e.g. Maruti Swift, Royal Enfield Classic',
    },
    { key: 'colour', label: 'Colour' },
    { key: 'warranty', label: 'Warranty', placeholder: 'e.g. 6 months' },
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

/* -------------------------------------------------------------------------- */
/*  Used items                                                                */
/* -------------------------------------------------------------------------- */

/**
 * Categories that can never hold a second-hand listing.
 *
 * Anything edible, drinkable, medical or health-care related is excluded for
 * safety — a used marketplace may not resell food, medicine or supplements.
 * The list is matched by slug first; a name check catches categories added
 * later without touching this file.
 */
export const USED_BLOCKED_CATEGORY_SLUGS = [
  'grocery-staples',
  'halal-foods',
  'dates-dry-fruits',
  'honey-wellness',
  'health-wellness',
  'beauty-personal-care', // opened/used cosmetics cannot be resold safely
  'pets-and-accessories', // pet food & medicine live here
] as const;

/** Name fragments that always mean "not allowed as a used item". */
const USED_BLOCKED_NAME_PATTERN =
  /(food|grocer|snack|spice|dry\s*fruit|honey|medicine|medical|pharma|supplement|ayurved|nutrition|health|cosmetic|skincare)/i;

/**
 * True when a category may hold a pre-owned listing.
 *
 * `name` is optional but recommended: a brand-new category called "Home
 * Remedies" would otherwise slip through as allowed.
 */
export function categoryAllowsUsedItems(
  slug: string | null | undefined,
  name?: string | null,
): boolean {
  if (!slug) return true;
  if ((USED_BLOCKED_CATEGORY_SLUGS as readonly string[]).includes(slug)) return false;
  if (name && USED_BLOCKED_NAME_PATTERN.test(name)) return false;
  return true;
}

/** Buyer-facing label for a used item's condition details field. */
export const CONDITION_NOTE_PLACEHOLDER =
  'e.g. 1 year old, light scratches on the back, all accessories included';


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
