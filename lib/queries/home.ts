/**
 * Homepage data.
 *
 * Two round-trips: category counts, then a single product query that fills the
 * left-hand browse list (products grouped per category) and the shuffled
 * "mixed categories" grid shown until the shopper picks a shelf.
 */

import { listCategoriesWithCounts, type CategoryWithCount } from '@/lib/queries/categories';
import { listProducts } from '@/lib/queries/products';
import type { ProductWithRelations } from '@/lib/types';

/** One row of the left-hand browse list. */
export interface BrowseShelf {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  image: string | null;
  products: ProductWithRelations[];
}

export interface HomeSections {
  /** All categories — the six-tile row picks from this list. */
  categories: CategoryWithCount[];
  /** Categories shown in the left-hand browse list, in merchandising order. */
  browseShelves: BrowseShelf[];
  /** Mixed (round-robin + shuffled) products for the default "All" view. */
  browsePool: ProductWithRelations[];
}

/** Left-hand browse list: the shelves shoppers look for first. */
const BROWSE_SLUGS = [
  'attars-fragrance',
  'dates-dry-fruits',
  'halal-foods',
  'modest-wear',
  'grocery-staples',
  'beauty-personal-care',
  'home-kitchen',
  'electronics',
  'prayer-essentials',
  'islamic-books-learning',
  'footwear',
  'mobiles-accessories',
];

const BROWSE_CATEGORY_LIMIT = 8;
const PRODUCTS_PER_CATEGORY = 8;
const POOL_SIZE = 8;
/** Upper bound for the single browse query; keeps the `.in()` payload sane. */
const BROWSE_FETCH_LIMIT = 600;

/**
 * Browse categories in merchandising order first, then everything else the
 * catalogue actually stocks (biggest shelf first) so the list is never short.
 */
function pickBrowseCategories(categories: CategoryWithCount[]): CategoryWithCount[] {
  const bySlug = new Map(categories.map((category) => [category.slug, category] as const));
  const chosen: CategoryWithCount[] = [];
  const chosenIds = new Set<string>();

  for (const slug of BROWSE_SLUGS) {
    const category = bySlug.get(slug);
    if (!category || category.product_count === 0 || chosenIds.has(category.id)) continue;
    chosen.push(category);
    chosenIds.add(category.id);
    if (chosen.length === BROWSE_CATEGORY_LIMIT) return chosen;
  }

  const rest = [...categories]
    .filter((category) => category.product_count > 0 && !chosenIds.has(category.id))
    .sort((a, b) => b.product_count - a.product_count);
  for (const category of rest) {
    if (chosen.length === BROWSE_CATEGORY_LIMIT) break;
    chosen.push(category);
  }

  return chosen;
}

/** Bucket the pooled products per category, newest first, eight per shelf. */
function groupByCategory(
  products: ProductWithRelations[],
  categories: CategoryWithCount[],
): BrowseShelf[] {
  const buckets = new Map<string, ProductWithRelations[]>();

  for (const product of products) {
    if (!product.category_id) continue;
    const bucket = buckets.get(product.category_id);
    if (!bucket) {
      buckets.set(product.category_id, [product]);
    } else if (bucket.length < PRODUCTS_PER_CATEGORY) {
      bucket.push(product);
    }
  }

  return categories
    .map((category) => ({
      id: category.id,
      name: category.name,
      slug: category.slug,
      description: category.description ?? null,
      image: category.image ?? null,
      products: buckets.get(category.id) ?? [],
    }))
    .filter((shelf) => shelf.products.length > 0);
}

function shuffle<T>(items: T[]): T[] {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    const current = out[i]!;
    out[i] = out[j]!;
    out[j] = current;
  }
  return out;
}

/**
 * Default grid: round-robin across shelves so every category is represented,
 * then shuffle so the mix looks different on each rebuild.
 */
function mixedPool(shelves: BrowseShelf[], size: number): ProductWithRelations[] {
  const pool: ProductWithRelations[] = [];
  const seen = new Set<string>();

  for (let round = 0; round < PRODUCTS_PER_CATEGORY; round += 1) {
    for (const shelf of shelves) {
      const product = shelf.products[round];
      if (!product || seen.has(product.id)) continue;
      seen.add(product.id);
      pool.push(product);
      if (pool.length === size) return shuffle(pool);
    }
  }

  return shuffle(pool);
}

export async function getHomeSections(): Promise<HomeSections> {
  const categories = await listCategoriesWithCounts();
  const browseCategories = pickBrowseCategories(categories);
  const categoryIds = browseCategories.map((category) => category.id);

  // One query feeds both the browse list and the mixed default grid. RLS keeps
  // it to approved + active listings, and `listProducts` adds review ratings.
  const result =
    categoryIds.length > 0
      ? await listProducts({ categoryIds, limit: BROWSE_FETCH_LIMIT, sort: 'newest' })
      : { items: [] as ProductWithRelations[], total: 0 };

  const browseShelves = groupByCategory(result.items, browseCategories);

  return {
    categories,
    browseShelves,
    browsePool: mixedPool(browseShelves, POOL_SIZE),
  };
}
