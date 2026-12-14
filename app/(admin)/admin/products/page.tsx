import Image from 'next/image';
import Link from 'next/link';
import type { Metadata } from 'next';
import { requireAdmin } from '@/lib/auth/session';
import { createSupabaseServerClient } from '@/lib/supabaseServer';
import { listPendingProducts } from '@/lib/queries/admin';
import { formatPrice, primaryImage } from '@/lib/utils';
import { noIndexMetadata } from '@/lib/seo';
import { ProductModerationActions } from '@/components/admin/ProductModerationActions';

export const metadata: Metadata = noIndexMetadata(
  'Product approvals',
  'Review new product listings.',
  '/admin/products',
);

export const dynamic = 'force-dynamic';

export default async function AdminProductsPage() {
  await requireAdmin();

  const db = await createSupabaseServerClient();
  const products = await listPendingProducts(db);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-ink">Product approvals</h1>
        <p className="mt-1 text-sm text-ink-mute">
          Open a listing to inspect it in full, leave a note for the seller, then approve or
          reject. Edited listings come back here automatically.
        </p>
      </div>

      {products.length === 0 ? (
        <p className="card px-4 py-10 text-center text-sm text-ink-mute">
          No products waiting for review.
        </p>
      ) : (
        <div className="card overflow-x-auto">
          <table className="w-full min-w-[820px] text-left text-sm">
            <thead className="border-b border-stone-200 bg-stone-50 text-xs uppercase tracking-wide text-ink-mute">
              <tr>
                <th scope="col" className="px-4 py-3 font-medium">
                  Product
                </th>
                <th scope="col" className="px-4 py-3 font-medium">
                  Store
                </th>
                <th scope="col" className="px-4 py-3 font-medium">
                  Category
                </th>
                <th scope="col" className="px-4 py-3 font-medium">
                  Price
                </th>
                <th scope="col" className="px-4 py-3 text-right font-medium">
                  Actions
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-100">
              {products.map((product) => {
                const image = primaryImage(product.images);
                return (
                  <tr key={product.id}>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-3">
                        <span className="relative grid h-11 w-11 shrink-0 place-items-center overflow-hidden rounded-lg border border-stone-200 bg-stone-50">
                          {image ? (
                            <Image src={image} alt="" fill sizes="44px" className="object-contain p-0.5" />
                          ) : (
                            <span className="text-xs text-ink-mute">—</span>
                          )}
                        </span>
                        <span className="min-w-0">
                          <Link
                            href={`/admin/products/${product.id}`}
                            className="block max-w-[220px] truncate font-medium text-ink hover:text-brand-700 hover:underline"
                          >
                            {product.name}
                          </Link>
                          <span className="block text-xs text-ink-mute">/{product.slug}</span>
                        </span>
                      </div>
                    </td>
                    <td className="px-4 py-3 text-ink-soft">
                      {product.seller?.store_name ?? '—'}
                    </td>
                    <td className="px-4 py-3 text-ink-mute">{product.category?.name ?? '—'}</td>
                    <td className="px-4 py-3 text-ink-soft">{formatPrice(product.price)}</td>
                    <td className="px-4 py-3">
                      <div className="mb-1 text-right">
                        <Link
                          href={`/admin/products/${product.id}`}
                          className="text-xs font-semibold text-brand-700 hover:underline"
                        >
                          Inspect
                        </Link>
                      </div>
                      <ProductModerationActions
                        productId={product.id}
                        productName={product.name}
                      />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
