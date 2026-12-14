import Image from 'next/image';
import Link from 'next/link';
import type { CategoryWithCount } from '@/lib/queries/categories';

/**
 * Six category tiles directly under the hero, with one "View all" link to the
 * complete taxonomy. Merchandising order is fixed, but the row always falls
 * back to the biggest shelves the database actually has, so it is never short.
 */
const SHOWCASE_SLUGS = [
  'attars-fragrance',
  'dates-dry-fruits',
  'halal-foods',
  'modest-wear',
  'grocery-staples',
  'beauty-personal-care',
];

const SHOWCASE_SIZE = 6;

/** Only absolute URLs or /public paths can be handed to next/image. */
function usableImage(src: string | null): string | null {
  if (!src) return null;
  return src.startsWith('http://') || src.startsWith('https://') || src.startsWith('/') ? src : null;
}

function pickShowcase(categories: CategoryWithCount[]): CategoryWithCount[] {
  const bySlug = new Map(categories.map((category) => [category.slug, category] as const));
  const chosen: CategoryWithCount[] = [];
  const chosenIds = new Set<string>();

  for (const slug of SHOWCASE_SLUGS) {
    const category = bySlug.get(slug);
    if (!category || chosenIds.has(category.id)) continue;
    chosen.push(category);
    chosenIds.add(category.id);
    if (chosen.length === SHOWCASE_SIZE) return chosen;
  }

  const rest = [...categories]
    .filter((category) => !chosenIds.has(category.id))
    .sort((a, b) => b.product_count - a.product_count);
  for (const category of rest) {
    if (chosen.length === SHOWCASE_SIZE) break;
    chosen.push(category);
  }

  return chosen;
}

export function CategoryShowcase({ categories }: { categories: CategoryWithCount[] }) {
  const picked = pickShowcase(categories);
  if (picked.length === 0) return null;

  return (
    <section aria-labelledby="category-showcase-heading" className="bg-white py-6 sm:py-8">
      <div className="container-page">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2
              id="category-showcase-heading"
              className="text-lg font-bold tracking-tight text-ink sm:text-xl"
            >
              Shop by category
            </h2>
            <p className="mt-1 text-xs text-ink-mute sm:text-sm">
              Chhe sabse pasandida shelves — seedha khareedari shuru kijiye.
            </p>
          </div>
          <Link
            href="/categories"
            className="shrink-0 text-xs font-semibold text-brand-700 hover:underline sm:text-sm"
          >
            View all categories →
          </Link>
        </div>

        <ul className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
          {picked.map((category) => {
            const image = usableImage(category.image);

            return (
              <li key={category.id}>
                <Link
                  href={`/category/${category.slug}`}
                  className="group flex h-full items-center gap-3 rounded-2xl border border-line bg-white p-3 transition hover:-translate-y-0.5 hover:border-brand-200 hover:shadow-sm"
                >
                  <span className="relative grid h-12 w-12 shrink-0 place-items-center overflow-hidden rounded-xl bg-brand-50 ring-1 ring-brand-100 sm:h-14 sm:w-14">
                    {image ? (
                      <Image src={image} alt="" fill sizes="56px" className="object-cover" />
                    ) : (
                      <span aria-hidden className="text-base font-bold uppercase text-brand-700">
                        {category.name.slice(0, 1)}
                      </span>
                    )}
                  </span>

                  <span className="min-w-0">
                    <span className="block truncate text-[13px] font-semibold text-ink group-hover:text-brand-700 sm:text-sm">
                      {category.name}
                    </span>
                    <span className="mt-0.5 block text-[11px] text-ink-mute">
                      {category.product_count > 0
                        ? `${category.product_count} ${category.product_count === 1 ? 'item' : 'items'}`
                        : 'Coming soon'}
                    </span>
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      </div>
    </section>
  );
}
