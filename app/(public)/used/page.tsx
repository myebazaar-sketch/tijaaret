import type { Metadata } from 'next';
import Link from 'next/link';
import { buildMetadata } from '@/lib/seo';
import { categoryAllowsUsedItems } from '@/lib/catalog';
import { getCategoryBySlug, listCategories } from '@/lib/queries/categories';
import { getUsedCategoryCounts, getUsedCities, listUsedItems } from '@/lib/queries/products';
import { readUsedFilters, usedItemsHref } from '@/lib/used';
import { UsedFilters, type UsedFilterCategory } from '@/components/used/UsedFilters';
import { UsedItemCard } from '@/components/used/UsedItemCard';
import { BreadcrumbJsonLd } from '@/components/JsonLd';
import { EmptyState, PageHeader } from '@/components/ui/EmptyState';

export const revalidate = 300;

interface PageProps {
  searchParams: Promise<{
    category?: string | string[];
    city?: string | string[];
    q?: string | string[];
  }>;
}

export async function generateMetadata({ searchParams }: PageProps): Promise<Metadata> {
  const filters = readUsedFilters(await searchParams);
  const title = filters.category
    ? `Used ${filters.category.replace(/-/g, ' ')} — second-hand marketplace`
    : 'Used items — buy and sell second-hand locally';

  return buildMetadata({
    title,
    description:
      'Browse pre-owned items listed by local sellers — furniture, electronics, fashion, books and more. No food, medicine or health-care products. Contact the owner directly.',
    path: usedItemsHref(filters.category || filters.city ? filters : {}),
    noIndex: Boolean(filters.q),
  });
}

export default async function UsedItemsPage({ searchParams }: PageProps) {
  const filters = readUsedFilters(await searchParams);

  const [categories, counts, cities, selectedCategory] = await Promise.all([
    listCategories(),
    getUsedCategoryCounts(),
    getUsedCities(),
    filters.category ? getCategoryBySlug(filters.category) : Promise.resolve(null),
  ]);

  // Category filter is only honoured when the slug is real.
  const categoryId = selectedCategory?.id ?? null;
  if (filters.category && !categoryId) {
    filters.category = '';
  }

  const { items, total } = await listUsedItems({
    categoryId,
    city: filters.city || null,
    q: filters.q || null,
    limit: 48,
  });

  // Sidebar: only shelves that allow used items and have live listings.
  const countByCategory = new Map(
    counts
      .filter((row) => row.category_id)
      .map((row) => [row.category_id as string, row.count]),
  );
  const sidebarCategories: UsedFilterCategory[] = categories
    .filter((category) => categoryAllowsUsedItems(category.slug, category.name))
    .map((category) => ({
      name: category.name,
      slug: category.slug,
      count: countByCategory.get(category.id) ?? 0,
    }))
    .filter((category) => category.count > 0)
    .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));

  const heading = selectedCategory
    ? `Used ${selectedCategory.name}`
    : filters.city
      ? `Used items in ${filters.city}`
      : 'Used items';

  return (
    <>
      <BreadcrumbJsonLd
        items={[
          { name: 'Home', path: '/' },
          { name: 'Used items', path: '/used' },
          ...(selectedCategory
            ? [{ name: selectedCategory.name, path: usedItemsHref({ category: selectedCategory.slug }) }]
            : []),
        ]}
      />

      <PageHeader
        eyebrow="Second-hand marketplace"
        title="Used items"
        description="Buy and sell pre-owned items with people near you. Inspect the item, agree the price and pay the owner directly — no cart, no shipping. Food, medicine and health-care products are not allowed."
      >
        <nav aria-label="Breadcrumb" className="mt-6 text-xs text-ink-mute">
          <ol className="flex flex-wrap items-center gap-2">
            <li>
              <Link href="/" className="hover:text-brand-700">
                Home
              </Link>
            </li>
            <li aria-hidden>/</li>
            <li className={selectedCategory ? undefined : 'font-medium text-ink'}>
              {selectedCategory ? (
                <Link href="/used" className="hover:text-brand-700">
                  Used items
                </Link>
              ) : (
                'Used items'
              )}
            </li>
            {selectedCategory && (
              <>
                <li aria-hidden>/</li>
                <li className="font-medium text-ink">{selectedCategory.name}</li>
              </>
            )}
          </ol>
        </nav>
      </PageHeader>

      <div className="container-page py-8">
        <div className="grid gap-6 lg:grid-cols-[260px_minmax(0,1fr)]">
          <aside className="lg:sticky lg:top-24 lg:self-start">
            <UsedFilters filters={filters} categories={sidebarCategories} cities={cities} />
          </aside>

          <section aria-label="Used item results">
            <div className="mb-5 flex flex-wrap items-baseline justify-between gap-2">
              <h2 className="text-lg font-bold text-ink">{heading}</h2>
              <p className="text-sm text-ink-mute">
                {total} {total === 1 ? 'item' : 'items'}
                {filters.q ? ` matching “${filters.q}”` : ''}
              </p>
            </div>

            {items.length === 0 ? (
              <EmptyState
                title={
                  filters.q || filters.city || filters.category
                    ? 'No used items match these filters'
                    : 'No used items yet'
                }
                description={
                  filters.q || filters.city || filters.category
                    ? 'Try another category or city, or clear the filters to see everything.'
                    : 'Be the first to list something you no longer need — sellers with a saved pickup address can add a used item from the dashboard.'
                }
                action={
                  filters.q || filters.city || filters.category
                    ? { href: usedItemsHref({}), label: 'Clear filters' }
                    : { href: '/seller/dashboard/used', label: 'Sell a used item' }
                }
              />
            ) : (
              <ul className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
                {items.map((product) => (
                  <li key={product.id}>
                    <UsedItemCard product={product} />
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      </div>
    </>
  );
}
