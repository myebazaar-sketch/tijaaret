import Image from 'next/image';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import type { Metadata } from 'next';
import { requireAdmin } from '@/lib/auth/session';
import { createSupabaseServerClient } from '@/lib/supabaseServer';
import { getProductForReview } from '@/lib/queries/admin';
import { discountPercent, formatPrice, preparationTimeLabel } from '@/lib/utils';
import { youtubeThumbnailUrl } from '@/lib/youtube';
import { sanitizeProductHtml } from '@/lib/rich-text';
import { noIndexMetadata } from '@/lib/seo';
import { ProductReviewActions } from '@/components/admin/ProductReviewActions';
import { ProductBadges } from '@/components/product/ProductBadges';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = noIndexMetadata(
  'Review listing',
  'Inspect a listing before approving it.',
  '/admin/products',
);

const STATUS_STYLES: Record<string, string> = {
  pending: 'bg-gold-50 text-gold-800',
  approved: 'bg-brand-50 text-brand-800',
  rejected: 'bg-red-50 text-red-700',
};

function Row({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="flex justify-between gap-4 py-1.5">
      <dt className="text-ink-mute">{label}</dt>
      <dd className="text-right font-medium text-ink">{value}</dd>
    </div>
  );
}

export default async function AdminProductReviewPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  await requireAdmin();

  const { id } = await params;
  const db = await createSupabaseServerClient();
  const product = await getProductForReview(db, id);
  if (!product) notFound();

  const off = discountPercent(Number(product.price), product.mrp ? Number(product.mrp) : null);
  const price = Number(product.price);
  const deliveryCharge = Number(product.delivery_charge ?? 0);
  const preparationLabel = preparationTimeLabel(product.preparation_days ?? null);
  const videoThumbnail = youtubeThumbnailUrl(product.video_url);
  const descriptionHtml = sanitizeProductHtml(product.description ?? '');
  const attributes = Object.entries(product.attributes ?? {});

  return (
    <div className="space-y-6">
      <div>
        <Link href="/admin/products" className="text-xs font-medium text-ink-mute hover:text-brand-700">
          ← Back to approvals
        </Link>
        <div className="mt-2 flex flex-wrap items-center gap-3">
          <h1 className="text-2xl font-bold tracking-tight text-ink">{product.name}</h1>
          <span
            className={`badge capitalize ${
              STATUS_STYLES[product.approval_status] ?? 'bg-stone-100 text-stone-600'
            }`}
          >
            {product.approval_status}
          </span>
          {!product.is_active && <span className="badge bg-stone-100 text-stone-600">Inactive</span>}
        </div>
        <p className="mt-1 text-sm text-ink-mute">
          /product/{product.slug}
          {product.is_approved && product.is_active && (
            <>
              {' · '}
              <Link href={`/product/${product.slug}`} className="text-brand-700 hover:underline">
                open the live page
              </Link>
            </>
          )}
        </p>
      </div>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_360px]">
        {/* ---------------------------- Listing ---------------------------- */}
        <div className="space-y-6">
          <section className="card p-5">
            <h2 className="text-base font-bold text-ink">Images</h2>
            {product.images.length === 0 && !videoThumbnail ? (
              <p className="mt-2 text-sm text-ink-mute">No images uploaded.</p>
            ) : (
              <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3">
                {product.images.map((src, index) => (
                  <a
                    key={src}
                    href={src}
                    target="_blank"
                    rel="noreferrer"
                    className="relative block aspect-square overflow-hidden rounded-lg border border-stone-200 bg-stone-50"
                    title="Open full size"
                  >
                    <Image
                      src={src}
                      alt={`${product.name} image ${index + 1}`}
                      fill
                      sizes="(max-width: 640px) 50vw, 240px"
                      className="object-contain p-1"
                    />
                    {index === 0 && (
                      <span className="badge absolute left-1.5 top-1.5 bg-brand-600 text-white">
                        Main
                      </span>
                    )}
                  </a>
                ))}
                {videoThumbnail && (
                  <a
                    href={product.video_url ?? '#'}
                    target="_blank"
                    rel="noreferrer"
                    className="relative block aspect-square overflow-hidden rounded-lg border border-stone-200 bg-stone-50"
                  >
                    <Image
                      src={videoThumbnail}
                      alt="Video thumbnail"
                      fill
                      sizes="(max-width: 640px) 50vw, 240px"
                      className="object-cover"
                    />
                    <span className="badge absolute left-1.5 top-1.5 gap-1 bg-black/70 text-white">
                      <span aria-hidden>▶</span> Video
                    </span>
                  </a>
                )}
              </div>
            )}
          </section>

          <section className="card p-5">
            <h2 className="text-base font-bold text-ink">Pricing & availability</h2>
            <div className="mt-2 flex flex-wrap items-baseline gap-3">
              <span className="text-2xl font-bold text-ink">{formatPrice(price)}</span>
              {product.mrp && Number(product.mrp) > price && (
                <>
                  <span className="text-sm text-ink-mute line-through">
                    {formatPrice(Number(product.mrp))}
                  </span>
                  <span className="badge bg-gold-100 text-gold-800">{off}% off</span>
                </>
              )}
            </div>

            <dl className="mt-3 divide-y divide-stone-100 text-sm">
              <Row label="Stock" value={product.stock} />
              <Row
                label="Delivery"
                value={
                  deliveryCharge > 0 ? formatPrice(deliveryCharge) : 'Free'
                }
              />
              <Row
                label="Selling area"
                value={
                  product.selling_type === 'local_only'
                    ? `Local · ${product.local_city ?? 'city not set'}`
                    : 'All India'
                }
              />
              <Row label="Preparation time" value={preparationLabel ?? 'Not stated'} />
              <Row label="Category" value={product.category?.name ?? '—'} />
              <Row label="Store" value={product.seller?.store_name ?? '—'} />
            </dl>

            <div className="mt-3">
              <ProductBadges
                isVeg={product.is_veg}
                isHalal={product.is_halal}
                isAlcoholFree={product.is_alcohol_free}
                certificationNote={product.certification_note}
              />
            </div>
          </section>

          {attributes.length > 0 && (
            <section className="card p-5">
              <h2 className="text-base font-bold text-ink">Specifications</h2>
              <dl className="mt-2 divide-y divide-stone-100 text-sm">
                {attributes.map(([key, value]) => (
                  <Row key={key} label={key.replace(/_/g, ' ')} value={value} />
                ))}
              </dl>
            </section>
          )}

          <section className="card p-5">
            <h2 className="text-base font-bold text-ink">Description</h2>
            {descriptionHtml ? (
              <div
                className="rich-text mt-2"
                // Stored HTML was sanitised by the seller action; sanitised again here.
                dangerouslySetInnerHTML={{ __html: descriptionHtml }}
              />
            ) : (
              <p className="mt-2 text-sm text-ink-mute">No description provided.</p>
            )}
            {product.short_description && (
              <p className="mt-3 rounded-lg bg-stone-50 px-3 py-2 text-xs text-ink-soft">
                Card line: {product.short_description}
              </p>
            )}
          </section>

          <section className="card p-5">
            <h2 className="text-base font-bold text-ink">SEO</h2>
            <dl className="mt-2 divide-y divide-stone-100 text-sm">
              <Row label="Focus keyword" value={product.focus_keyword || '—'} />
              <Row
                label="Title"
                value={
                  <span className={product.seo_title ? '' : 'text-ink-mute'}>
                    {product.seo_title || 'auto-generated'}
                  </span>
                }
              />
              <Row
                label="Meta description"
                value={
                  <span className={product.seo_description ? '' : 'text-ink-mute'}>
                    {product.seo_description || 'auto-generated'}
                  </span>
                }
              />
              <Row label="Tags" value={(product.tags ?? []).join(', ') || '—'} />
            </dl>
          </section>
        </div>

        {/* ----------------------------- Decision --------------------------- */}
        <aside className="space-y-6">
          <section className="card p-5">
            <h2 className="text-base font-bold text-ink">Review</h2>
            <div className="mt-3">
              <ProductReviewActions
                productId={product.id}
                productName={product.name}
                status={product.approval_status}
                adminNote={product.admin_note ?? null}
                rejectionNote={product.rejection_note}
              />
            </div>
          </section>

          <section className="card p-5">
            <h2 className="text-base font-bold text-ink">Listing details</h2>
            <dl className="mt-2 divide-y divide-stone-100 text-sm">
              <Row
                label="Store"
                value={
                  product.seller ? (
                    <Link
                      href={`/seller/${product.seller.store_slug}`}
                      className="text-brand-700 hover:underline"
                    >
                      {product.seller.store_name}
                    </Link>
                  ) : (
                    '—'
                  )
                }
              />
              <Row
                label="Location"
                value={[product.seller?.city, product.seller?.state].filter(Boolean).join(', ') || '—'}
              />
              <Row label="Active" value={product.is_active ? 'Yes' : 'No'} />
              <Row label="Created" value={new Date(product.created_at).toLocaleString('en-IN')} />
              <Row label="Updated" value={new Date(product.updated_at).toLocaleString('en-IN')} />
            </dl>
            <Link
              href={`/seller/dashboard/products/${product.id}/edit`}
              className="mt-3 inline-block text-xs font-medium text-ink-mute hover:text-brand-700"
            >
              Open in seller editor →
            </Link>
          </section>
        </aside>
      </div>
    </div>
  );
}
