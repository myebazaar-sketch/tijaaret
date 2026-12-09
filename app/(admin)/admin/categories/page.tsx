import Link from 'next/link';
import type { Metadata } from 'next';
import { requireAdmin } from '@/lib/auth/session';
import { listCategoriesWithCounts } from '@/lib/queries/categories';
import { noIndexMetadata } from '@/lib/seo';
import { CategoryForm } from '@/components/admin/CategoryForm';

export const metadata: Metadata = noIndexMetadata(
  'Categories',
  'Manage marketplace categories.',
  '/admin/categories',
);

export const dynamic = 'force-dynamic';

export default async function AdminCategoriesPage() {
  await requireAdmin();

  const categories = await listCategoriesWithCounts();

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-ink">Categories</h1>
        <p className="mt-1 text-sm text-ink-mute">
          Product attribute fields and the Halal / Veg options are derived from the category slug.
        </p>
      </div>

      <div className="card p-5">
        <h2 className="text-base font-bold text-ink">Add a category</h2>
        <div className="mt-3">
          <CategoryForm />
        </div>
      </div>

      <div className="card overflow-x-auto">
        <table className="w-full min-w-[560px] text-left text-sm">
          <thead className="border-b border-stone-200 bg-stone-50 text-xs uppercase tracking-wide text-ink-mute">
            <tr>
              <th scope="col" className="px-4 py-3 font-medium">
                Category
              </th>
              <th scope="col" className="px-4 py-3 font-medium">
                Slug
              </th>
              <th scope="col" className="px-4 py-3 font-medium">
                Live products
              </th>
              <th scope="col" className="px-4 py-3 text-right font-medium">
                View
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-stone-100">
            {categories.length === 0 ? (
              <tr>
                <td colSpan={4} className="px-4 py-8 text-center text-ink-mute">
                  No categories yet.
                </td>
              </tr>
            ) : (
              categories.map((category) => (
                <tr key={category.id}>
                  <td className="px-4 py-3 font-medium text-ink">{category.name}</td>
                  <td className="px-4 py-3 font-mono text-xs text-ink-mute">{category.slug}</td>
                  <td className="px-4 py-3 text-ink-soft">{category.product_count}</td>
                  <td className="px-4 py-3 text-right">
                    <Link
                      href={`/category/${category.slug}`}
                      className="text-xs font-semibold text-brand-700 hover:underline"
                    >
                      Open
                    </Link>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
