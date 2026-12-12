import Image from 'next/image';
import Link from 'next/link';
import { categoryIcon } from '@/lib/navigation';
import type { CategoryWithCount } from '@/lib/queries/categories';

/**
 * Category rail styled like story circles: 72 px image, 12 px label, one row.
 *
 * Order and labels are fixed here (not alphabetical from the DB) because this
 * rail is merchandising, not a full category index — the last circle opens
 * `/categories` for the complete taxonomy. A category image uploaded by an
 * admin is used when present; otherwise a brand-tinted emoji keeps the row
 * light, with zero extra image requests.
 */
const CIRCLES: { slug: string; label: string }[] = [
  { slug: 'attars-fragrance', label: 'Attars' },
  { slug: 'dates-dry-fruits', label: 'Dates & Dry Fruits' },
  { slug: 'halal-foods', label: 'Halal Foods' },
  { slug: 'modest-wear', label: 'Modest Wear' },
  { slug: 'grocery-staples', label: 'Grocery' },
  { slug: 'beauty-personal-care', label: 'Beauty' },
  { slug: 'home-kitchen', label: 'Home & Kitchen' },
  { slug: 'islamic-books-learning', label: 'Books & Learning' },
  { slug: 'prayer-essentials', label: 'Prayer Essentials' },
];

/** Only absolute URLs or /public paths can be handed to next/image. */
function usableImage(src: string | null | undefined): string | null {
  if (!src) return null;
  return src.startsWith('http://') || src.startsWith('https://') || src.startsWith('/') ? src : null;
}

export function CategoryCircles({ categories }: { categories: CategoryWithCount[] }) {
  const images = new Map(categories.map((category) => [category.slug, category.image] as const));

  return (
    <section aria-labelledby="categories-heading" className="bg-white py-2.5 sm:py-3">
      <div className="container-page">
        <h2 id="categories-heading" className="sr-only">
          Shop by category
        </h2>
        <ul className="no-scrollbar flex gap-4 overflow-x-auto pb-1 sm:justify-between sm:gap-2">
          {CIRCLES.map((circle) => {
            const image = usableImage(images.get(circle.slug));
            return (
              <li key={circle.slug} className="w-[76px] shrink-0 text-center">
                <Link href={`/category/${circle.slug}`} className="group block">
                  <span className="relative mx-auto grid h-[72px] w-[72px] place-items-center overflow-hidden rounded-full bg-brand-50 ring-1 ring-brand-100 transition group-hover:ring-brand-300">
                    {image ? (
                      <Image
                        src={image}
                        alt=""
                        fill
                        sizes="72px"
                        className="object-cover"
                      />
                    ) : (
                      <span aria-hidden className="text-[26px] leading-none">
                        {categoryIcon(circle.slug)}
                      </span>
                    )}
                  </span>
                  <span className="mt-1 line-clamp-2 block text-[12px] font-medium leading-[1.25] text-ink-soft group-hover:text-brand-700">
                    {circle.label}
                  </span>
                </Link>
              </li>
            );
          })}

          {/* Opens the full taxonomy — 23 shelves, grouped, on one page. */}
          <li className="w-[76px] shrink-0 text-center">
            <Link href="/categories" className="group block">
              <span className="mx-auto grid h-[72px] w-[72px] place-items-center rounded-full border border-dashed border-brand-300 bg-white text-brand-700 transition group-hover:border-brand-500 group-hover:bg-brand-50">
                <svg
                  aria-hidden
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.8"
                  className="h-5 w-5"
                >
                  <rect x="3.5" y="3.5" width="7" height="7" rx="1.5" />
                  <rect x="13.5" y="3.5" width="7" height="7" rx="1.5" />
                  <rect x="3.5" y="13.5" width="7" height="7" rx="1.5" />
                  <rect x="13.5" y="13.5" width="7" height="7" rx="1.5" />
                </svg>
              </span>
              <span className="mt-1 line-clamp-2 block text-[12px] font-semibold leading-[1.25] text-brand-700">
                All Categories
              </span>
            </Link>
          </li>
        </ul>
      </div>
    </section>
  );
}
