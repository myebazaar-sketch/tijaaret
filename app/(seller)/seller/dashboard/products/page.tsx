import type { Metadata } from 'next';
import Link from 'next/link';
import Image from 'next/image';
import { requireSeller } from '@/lib/auth/session';
import { createSupabaseServerClient } from '@/lib/supabaseServer';
import { listSellerProducts } from '@/lib/queries/products';
import { formatPrice, primaryImage } from '@/lib/utils';
import { youtubeThumbnailUrl } from '@/lib/youtube';
import { noIndexMetadata } from '@/lib/seo';
import { EmptyState } from '@/components/ui/EmptyState';
import { ProductRowActions } from '@/components/seller/ProductRowActions';

export const metadata: Metadata = noIndexMetadata(
  'My products',
  'Manage your product listings.',
  '/seller/dashboard/products',
);

export const dynamic = 'force-dynamic';

const STATUS_STYLES: Record<string, string> = {
  pending: 'bg-gold-50 text-gold-800',
  approved: 'bg-brand-50 text-brand-800',
  rejected: 'bg-red-50 text-red-700',
};

export default async function SellerProductsPage() {
  const { seller } = await requireSeller();
  const supabase = await createSupabaseServerClient();
  const { items, total } = await listSellerProducts(supabase, seller.id);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-ink">My products</h1>
          <p className="mt-1 text-sm text-ink-mute">
            {total} {total === 1 ? 'listing' : 'listings'} · new and edited products are reviewed
            before going live
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link href="/seller/dashboard/used" className="btn-secondary">
            Used items
          </Link>
          <Link href="/seller/dashboard/products/new" className="btn-primary">
            Add product
          </Link>
        </div>
      </div>

      {items.length === 0 ? (
        <EmptyState
          title="No products yet"
          description="Create your first listing — it takes about a minute."
          action={{ href: '/seller/dashboard/products/new', label: 'Add a product' }}
        />
      ) : (
        <div className="card overflow-x-auto">
          <table className="w-full min-w-[720px] text-left text-sm">
            <thead className="border-b border-stone-200 bg-stone-50 text-xs uppercase tracking-wide text-ink-mute">
              <tr>
                <th scope="col" className="px-4 py-3 font-medium">
                  Product
                </th>
                <th scope="col" className="px-4 py-3 font-medium">
                  Category
                </th>
                <th scope="col" className="px-4 py-3 font-medium">
                  Price
                </th>
                <th scope="col" className="px-4 py-3 font-medium">
                  Stock
                </th>
                <th scope="col" className="px-4 py-3 font-medium">
                  Status
                </th>
                <th scope="col" className="px-4 py-3 text-right font-medium">
                  Actions
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-100">
              {items.map((product) => {
                const videoThumbnail = youtubeThumbnailUrl(product.video_url);
                const image = primaryImage(product.images) ?? videoThumbnail;
                return (
                  <tr key={product.id}>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-3">
                        <span className="relative grid h-11 w-11 shrink-0 place-items-center overflow-hidden rounded-lg border border-stone-200 bg-stone-50">
                          {image ? (
                            <Image
                              src={image}
                              alt=""
                              fill
                              sizes="44px"
                              className="object-contain p-0.5"
                            />
                          ) : (
                            <span className="text-xs text-ink-mute">—</span>
                          )}
                          {videoThumbnail && (
                            <span className="absolute inset-x-0 bottom-0 bg-black/60 text-center text-[8px] font-bold text-white">
                              ▶
                            </span>
                          )}
                        </span>
                        <span className="min-w-0">
                          <Link
                            href={`/seller/dashboard/products/${product.id}/edit`}
                            className="block max-w-[220px] truncate font-medium text-ink hover:text-brand-700"
                          >
                            {product.name}
                          </Link>
                          <span className="block text-xs text-ink-mute">/{product.slug}</span>
                          {product.item_condition === 'used' && (
                            <span className="badge mt-1 bg-gold-500 text-ink">Used item</span>
                          )}
                          {product.selling_type === 'local_only' && (
                            <span className="badge mt-1 ml-1 bg-brand-50 text-brand-800">
                              Local{product.local_city ? ` · ${product.local_city}` : ''}
                            </span>
                          )}
                        </span>
                      </div>
                    </td>
                    <td className="px-4 py-3 text-ink-mute">{product.category?.name ?? '—'}</td>
                    <td className="px-4 py-3 text-ink-soft">{formatPrice(product.price)}</td>
                    <td className="px-4 py-3 text-ink-soft">{product.stock}</td>
                    <td className="px-4 py-3">
                      {!product.is_active ? (
                        <span className="badge bg-stone-100 text-stone-600">Inactive</span>
                      ) : (
                        <span
                          className={`badge capitalize ${
                            STATUS_STYLES[product.approval_status] ?? 'bg-stone-100 text-stone-600'
                          }`}
                        >
                          {product.approval_status}
                        </span>
                      )}
                      {product.rejection_note && (
                        <span className="mt-1 block max-w-[200px] text-xs text-red-600">
                          {product.rejection_note}
                        </span>
                      )}
                      {product.admin_note && (
                        <span className="mt-1 block max-w-[200px] text-xs text-gold-800">
                          <span className="font-semibold">Admin note:</span>{' '}
                          {product.admin_note}
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <ProductRowActions productId={product.id} isActive={product.is_active} />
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
