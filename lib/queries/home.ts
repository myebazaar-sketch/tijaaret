/**
 * Homepage shelves.
 *
 * One pool query is sliced into the "curve" sections (under ₹199, deals,
 * recommended, new picks) so the homepage stays a handful of round-trips
 * instead of one query per row. Grocery and fashion are fetched by category so
 * those shelves are always full even when the newest 60 products are unrelated.
 */

import { discountPercent } from '@/lib/utils';
import { listCategoriesWithCounts, type CategoryWithCount } from '@/lib/queries/categories';
import { listProducts } from '@/lib/queries/products';
import type { ProductWithRelations } from '@/lib/types';

export interface HomeSections {
  under199: ProductWithRelations[];
  deals: ProductWithRelations[];
  recommended: ProductWithRelations[];
  bestSellers: ProductWithRelations[];
  under499: ProductWithRelations[];
  grocery: ProductWithRelations[];
  fashion: ProductWithRelations[];
  newPicks: ProductWithRelations[];
  /** All categories (for the circle rail). */
  categories: CategoryWithCount[];
  /** Four non-food shelves for the "Explore deals" tiles. */
  dealCategories: CategoryWithCount[];
  grocerySlug: string | null;
  fashionSlug: string | null;
}

const SECTION_SIZE = 4;

/**
 * Related shelves that still belong under the two named rows. Grocery pulls
 * from the food shelves, fashion from the apparel/accessory shelves, so those
 * four-card rows fill up even before a seller lists in the headline category.
 */
const GROCERY_SLUGS = ['grocery-staples', 'halal-foods', 'dates-dry-fruits', 'honey-wellness'];
const FASHION_SLUGS = [
  'fashion',
  'modest-wear',
  'footwear',
  'bags-luggage',
  'watches-accessories',
];

/** Shelves that already have their own product row — keep the tiles varied. */
const EXCLUDED_FROM_TILES = new Set(['grocery-staples', 'fashion', 'modest-wear']);

/** Merchandising order for the four category tiles. */
const TILE_ORDER = [
  'attars-fragrance',
  'electronics',
  'home-kitchen',
  'beauty-personal-care',
  'sports-fitness',
  'toys-games',
  'islamic-books-learning',
  'prayer-essentials',
  'footwear',
  'mobiles-accessories',
];

function discountOf(product: ProductWithRelations): number {
  return discountPercent(Number(product.price), product.mrp ? Number(product.mrp) : null);
}

/**
 * Four cards for a shelf.
 *
 * Products may appear in more than one shelf (a deal is also a new pick), but
 * never twice inside the same row. With a small catalogue this keeps every
 * section full; with a large one the primary list wins and the pool is only a
 * fallback.
 */
function pickFour(
  primary: ProductWithRelations[],
  pool: ProductWithRelations[],
): ProductWithRelations[] {
  const seen = new Set<string>();
  const out: ProductWithRelations[] = [];

  for (const product of [...primary, ...pool]) {
    if (seen.has(product.id)) continue;
    seen.add(product.id);
    out.push(product);
    if (out.length === SECTION_SIZE) break;
  }

  return out;
}

function pickDealCategories(categories: CategoryWithCount[]): CategoryWithCount[] {
  const bySlug = new Map(categories.map((category) => [category.slug, category]));

  const chosen: CategoryWithCount[] = [];
  for (const slug of TILE_ORDER) {
    const category = bySlug.get(slug);
    if (category && !EXCLUDED_FROM_TILES.has(slug)) chosen.push(category);
    if (chosen.length === SECTION_SIZE) break;
  }

  if (chosen.length < SECTION_SIZE) {
    const rest = [...categories]
      .filter((category) => !EXCLUDED_FROM_TILES.has(category.slug))
      .filter((category) => !chosen.some((item) => item.id === category.id))
      .sort((a, b) => b.product_count - a.product_count);
    for (const category of rest) {
      if (chosen.length === SECTION_SIZE) break;
      chosen.push(category);
    }
  }

  return chosen;
}

export async function getHomeSections(): Promise<HomeSections> {
  const categories = await listCategoriesWithCounts();
  const bySlug = new Map(categories.map((category) => [category.slug, category]));

  const groceryCategory = bySlug.get('grocery-staples') ?? null;
  const fashionCategory = bySlug.get('fashion') ?? bySlug.get('modest-wear') ?? null;

  const groceryCategoryIds = GROCERY_SLUGS.map((slug) => bySlug.get(slug)?.id).filter(
    (id): id is string => Boolean(id),
  );
  const fashionCategoryIds = FASHION_SLUGS.map((slug) => bySlug.get(slug)?.id).filter(
    (id): id is string => Boolean(id),
  );

  const [poolResult, groceryResult, fashionResult] = await Promise.all([
    listProducts({ limit: 60, sort: 'newest' }),
    groceryCategoryIds.length > 0
      ? listProducts({ categoryIds: groceryCategoryIds, limit: 8, sort: 'newest' })
      : Promise.resolve({ items: [] as ProductWithRelations[], total: 0 }),
    fashionCategoryIds.length > 0
      ? listProducts({ categoryIds: fashionCategoryIds, limit: 8, sort: 'newest' })
      : Promise.resolve({ items: [] as ProductWithRelations[], total: 0 }),
  ]);

  const pool = poolResult.items;

  const discounted = [...pool].filter((product) => discountOf(product) > 0);
  discounted.sort((a, b) => discountOf(b) - discountOf(a));

  const underBudget = [...pool]
    .filter((product) => Number(product.price) <= 199)
    .sort((a, b) => discountOf(b) - discountOf(a));

  const recommended = [...pool].sort(
    (a, b) =>
      (b.rating_average ?? 0) - (a.rating_average ?? 0) ||
      (b.rating_count ?? 0) - (a.rating_count ?? 0),
  );

  const bestSellers = [...pool].sort(
    (a, b) =>
      (b.rating_count ?? 0) - (a.rating_count ?? 0) ||
      (b.rating_average ?? 0) - (a.rating_average ?? 0),
  );

  const underFiveHundred = [...pool]
    .filter((product) => Number(product.price) <= 499)
    .sort((a, b) => Number(a.price) - Number(b.price));

  // `pool` is already newest-first, so it doubles as the "New picks" row.
  const newPicks = pickFour(pool, pool);
  const under199 = pickFour(underBudget, pool);
  const deals = pickFour(discounted, pool);
  const recommendedRow = pickFour(recommended, pool);
  const bestSellerRow = pickFour(bestSellers, pool);
  const under499Row = pickFour(underFiveHundred, pool);

  // Category rows stay strictly on-topic: no filler from other shelves.
  const grocery = groceryResult.items.slice(0, SECTION_SIZE);
  const fashion = fashionResult.items.slice(0, SECTION_SIZE);

  return {
    under199,
    deals,
    recommended: recommendedRow,
    bestSellers: bestSellerRow,
    under499: under499Row,
    grocery,
    fashion,
    newPicks,
    categories,
    dealCategories: pickDealCategories(categories),
    grocerySlug: groceryCategory?.slug ?? null,
    fashionSlug: fashionCategory?.slug ?? null,
  };
}
