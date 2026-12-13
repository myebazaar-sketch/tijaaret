import Image from 'next/image';
import Link from 'next/link';
import { categoryIcon } from '@/lib/navigation';
import type { CategoryWithCount } from '@/lib/queries/categories';

function usableImage(src: string | null | undefined): string | null {
  if (!src) return null;
  return src.startsWith('http://') || src.startsWith('https://') || src.startsWith('/') ? src : null;
}

/**
 * "Explore deals in this category" — four category tiles.
 * Admin-uploaded category images are used when present; otherwise a brand tint
 * plus the shelf emoji keeps the row fast and consistent.
 */
export function CategoryDealCards({ categories }: { categories: CategoryWithCount[] }) {
  if (categories.length === 0) return null;

  return (
    <section aria-labelledby="explore-categories-heading" className="bg-white py-8 sm:py-10">
      <div className="container-page">
        <div className="flex items-end justify-between gap-4">
          <div>
            <h2
              id="explore-categories-heading"
              className="text-lg font-bold tracking-tight text-ink sm:text-xl"
            >
              Explore deals in this category
            </h2>
            <p className="mt-1 text-xs text-ink-mute sm:text-sm">
              Four shelves with the best offers right now.
            </p>
          </div>
          <Link
            href="/categories"
            className="shrink-0 text-xs font-semibold text-brand-700 hover:underline sm:text-sm"
          >
            All categories →
          </Link>
        </div>

        <ul className="mt-4 grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
          {categories.slice(0, 4).map((category) => {
            const image = usableImage(category.image);
            return (
              <li key={category.id}>
                <Link
                  href={`/category/${category.slug}`}
                  className="group relative flex aspect-square overflow-hidden rounded-2xl border border-line bg-brand-50 transition-all hover:-translate-y-0.5 hover:border-brand-300 hover:shadow-md"
                >
                  {image ? (
                    <Image
                      src={image}
                      alt=""
                      fill
                      sizes="(max-width: 640px) 50vw, 25vw"
                      className="object-cover transition-transform duration-300 group-hover:scale-[1.04]"
                    />
                  ) : (
                    <span
                      aria-hidden
                      className="absolute inset-0 grid place-items-center text-5xl opacity-80"
                    >
                      {categoryIcon(category.slug)}
                    </span>
                  )}

                  <span className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/10 to-transparent" />

                  <span className="relative mt-auto w-full p-3 text-white">
                    <span className="block text-sm font-bold leading-snug drop-shadow-sm">
                      {category.name}
                    </span>
                    <span className="mt-0.5 block text-[11px] font-medium text-white/85">
                      {category.product_count}{' '}
                      {category.product_count === 1 ? 'product' : 'products'} · Shop now →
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
