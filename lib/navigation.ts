/**
 * Shopper-facing navigation shelves.
 *
 * Slugs match the categories seeded by `supabase/schema.sql` (and the
 * standalone `supabase/categories-expansion.sql`), so every link is a real,
 * crawlable `/category/[slug]` URL instead of a search query string.
 *
 * Three surfaces use this file:
 *   - the header rail       -> PRIMARY_CATEGORIES (the eight best-known shelves)
 *   - the homepage circles  -> CATEGORY_ICONS
 *   - /categories           -> CATEGORY_GROUPS (the full taxonomy, grouped)
 */

export interface NavCategory {
  label: string;
  slug: string;
}

/** The eight shelves advertised in the header rail and the footer. */
export const PRIMARY_CATEGORIES: readonly NavCategory[] = [
  { label: 'Attars', slug: 'attars-fragrance' },
  { label: 'Dates & Dry Fruits', slug: 'dates-dry-fruits' },
  { label: 'Halal Foods', slug: 'halal-foods' },
  { label: 'Modest Wear', slug: 'modest-wear' },
  { label: 'Grocery', slug: 'grocery-staples' },
  { label: 'Beauty', slug: 'beauty-personal-care' },
  { label: 'Home & Kitchen', slug: 'home-kitchen' },
  { label: 'Books', slug: 'islamic-books-learning' },
];

/**
 * One glyph per shelf. Emoji instead of illustrations keeps the rails light —
 * no extra image requests, and it reads well at 26 px inside a circle.
 */
export const CATEGORY_ICONS: Record<string, string> = {
  fashion: '👗',
  'modest-wear': '🧥',
  footwear: '👟',
  'watches-accessories': '⌚',
  'bags-luggage': '🎒',
  'beauty-personal-care': '💄',
  electronics: '🎧',
  'mobiles-accessories': '📱',
  'home-kitchen': '🍳',
  'prayer-essentials': '🕌',
  'attars-fragrance': '🌸',
  'grocery-staples': '🛒',
  'halal-foods': '🍲',
  'dates-dry-fruits': '🥜',
  'honey-wellness': '🍯',
  'health-wellness': '💊',
  'pets-and-accessories': '🐾',
  'toys-baby': '🧸',
  'toys-games': '🎲',
  'islamic-books-learning': '📖',
  'books-stationery': '📚',
  'sports-fitness': '🏏',
  automotive: '🚗',
};

/** Icon for a shelf, with a neutral fallback for categories added later. */
export function categoryIcon(slug: string): string {
  return CATEGORY_ICONS[slug] ?? '🛍️';
}

export interface CategoryGroup {
  title: string;
  items: readonly NavCategory[];
}

/**
 * The whole taxonomy, clustered so 23 shelves read as six short lists instead
 * of one long wall. Order inside a group is merchandising order.
 *
 * Shelves created in the dashboard but missing from this list are appended to
 * /categories automatically, so nothing can ever be invisible on the site.
 */
export const CATEGORY_GROUPS: readonly CategoryGroup[] = [
  {
    title: 'Fashion & Lifestyle',
    items: [
      { label: 'Fashion', slug: 'fashion' },
      { label: 'Modest Wear', slug: 'modest-wear' },
      { label: 'Footwear', slug: 'footwear' },
      { label: 'Watches & Accessories', slug: 'watches-accessories' },
      { label: 'Bags & Luggage', slug: 'bags-luggage' },
      { label: 'Beauty & Personal Care', slug: 'beauty-personal-care' },
    ],
  },
  {
    title: 'Electronics & Mobiles',
    items: [
      { label: 'Electronics', slug: 'electronics' },
      { label: 'Mobiles & Accessories', slug: 'mobiles-accessories' },
    ],
  },
  {
    title: 'Home & Living',
    items: [
      { label: 'Home & Kitchen', slug: 'home-kitchen' },
      { label: 'Attars & Fragrance', slug: 'attars-fragrance' },
      { label: 'Prayer Essentials', slug: 'prayer-essentials' },
    ],
  },
  {
    title: 'Grocery & Daily Needs',
    items: [
      { label: 'Grocery & Gourmet', slug: 'grocery-staples' },
      { label: 'Halal Foods', slug: 'halal-foods' },
      { label: 'Dates & Dry Fruits', slug: 'dates-dry-fruits' },
      { label: 'Honey & Wellness', slug: 'honey-wellness' },
      { label: 'Health & Wellness', slug: 'health-wellness' },
      { label: 'Pet Supplies', slug: 'pets-and-accessories' },
    ],
  },
  {
    title: 'Kids, Toys & Learning',
    items: [
      { label: 'Baby & Kids', slug: 'toys-baby' },
      { label: 'Toys & Games', slug: 'toys-games' },
      { label: 'Islamic Books & Learning', slug: 'islamic-books-learning' },
      { label: 'Books & Stationery', slug: 'books-stationery' },
    ],
  },
  {
    title: 'Sports & Automotive',
    items: [
      { label: 'Sports & Fitness', slug: 'sports-fitness' },
      { label: 'Automotive', slug: 'automotive' },
    ],
  },
];

