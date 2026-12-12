/**
 * Shopper-facing navigation shelves.
 *
 * Slugs match the categories seeded by `supabase/schema.sql`, so every link is
 * a real, crawlable `/category/[slug]` URL instead of a search query string.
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
