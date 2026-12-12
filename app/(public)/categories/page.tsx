import type { Metadata } from 'next';
import Link from 'next/link';
import { buildMetadata } from '@/lib/seo';
import { env } from '@/lib/env';
import { CATEGORY_GROUPS, categoryIcon } from '@/lib/navigation';
import { listCategoriesWithCounts } from '@/lib/queries/categories';
import { BreadcrumbJsonLd } from '@/components/JsonLd';

/**
 * The complete shelf index.
 *
 * 23 categories would be a wall of links, so they are clustered into six
 * short lists (fashion, electronics, home, grocery, kids, sports). Counts come
 * from the same public query as the homepage, so a shelf with nothing in it
 * yet still appears — it just says "Explore" instead of a number.
 *
 * Shelves created later in the admin dashboard are appended automatically, so
 * new categories can never be invisible on the storefront.
 */
export const revalidate = 600;

export async function generateMetadata(): Promise<Metadata> {
  return buildMetadata({
    title: 'All categories',
    description:
      'Every shelf on Tijaaret — fashion, electronics, mobiles, home and kitchen, grocery, ' +
      'health, baby and kids, toys, sports, books, footwear, bags, pets and automotive.',
    path: '/categories',
  });
}

export default async function CategoriesPage() {
  const categories = await listCategoriesWithCounts();
  const bySlug = new Map(categories.map((category) => [category.slug, category]));

  // Grouped shelves, with the database as the source of truth for names/counts.
  const groups = CATEGORY_GROUPS.map((group) => ({
    title: group.title,
    items: group.items.flatMap((item) => {
      const row = bySlug.get(item.slug);
      if (!row) return [];
      return [{ slug: item.slug, label: row.name, count: row.product_count }];
    }),
  })).filter((group) => group.items.length > 0);

  // Anything an admin added that this file does not know about yet.
  const listed = new Set(CATEGORY_GROUPS.flatMap((group) => group.items.map((item) => item.slug)));
  const extras = categories.filter((category) => !listed.has(category.slug));
  if (extras.length > 0) {
    groups.push({
      title: 'More shelves',
      items: extras.map((category) => ({
        slug: category.slug,
        label: category.name,
        count: category.product_count,
      })),
    });
  }

  return (
    <div className="container-page max-w-6xl py-7 sm:py-9">
      <BreadcrumbJsonLd items={[{ name: 'Home', path: '/' }, { name: 'All categories' }]} />

      <nav aria-label="Breadcrumb" className="text-xs text-ink-mute">
        <ol className="flex items-center gap-1.5">
          <li>
            <Link href="/" className="hover:text-brand-700">
              Home
            </Link>
          </li>
          <li aria-hidden>/</li>
          <li className="text-ink">All categories</li>
        </ol>
      </nav>

      <header className="mt-3 max-w-2xl">
        <h1 className="text-2xl font-bold tracking-tight text-ink sm:text-3xl">All Categories</h1>
        <p className="mt-1.5 text-sm leading-relaxed text-ink-soft">
          Every shelf on {env.siteName}, from attars and halal foods to laptops, footwear and pet
          supplies.
        </p>
      </header>

      <div className="mt-7 space-y-7">
        {groups.map((group) => (
          <section key={group.title}>
            <h2 className="text-[11px] font-semibold uppercase tracking-widest text-ink-mute">
              {group.title}
            </h2>
            <ul className="mt-2.5 grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-4">
              {group.items.map((item) => (
                <li key={item.slug}>
                  <Link
                    href={`/category/${item.slug}`}
                    className="group flex items-center gap-3 rounded-xl border border-line bg-white p-2.5 transition-colors hover:border-brand-200 hover:bg-brand-50/40"
                  >
                    <span
                      aria-hidden
                      className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-brand-50 text-base"
                    >
                      {categoryIcon(item.slug)}
                    </span>
                    <span className="min-w-0">
                      <span className="block truncate text-[13px] font-medium text-ink group-hover:text-brand-700">
                        {item.label}
                      </span>
                      <span className="block text-[11px] text-ink-mute">
                        {item.count > 0
                          ? `${item.count} ${item.count === 1 ? 'product' : 'products'}`
                          : 'Explore'}
                      </span>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
    </div>
  );
}
