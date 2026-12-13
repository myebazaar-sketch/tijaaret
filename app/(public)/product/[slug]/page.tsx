import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { absoluteUrl, buildMetadata } from '@/lib/seo';
import { env } from '@/lib/env';
import { getAttributeFields } from '@/lib/catalog';
import {
  getMoreFromSeller,
  getProductBySlug,
  getProductRating,
  getProductSlugs,
} from '@/lib/queries/products';
import { getSellerBySlug } from '@/lib/queries/sellers';
import { listProductReviews } from '@/lib/queries/reviews';
import { listProductComments } from '@/lib/queries/comments';
import { getCurrentUser } from '@/lib/auth/session';
import { discountPercent, certificationLabel, formatPrice, preparationTimeLabel } from '@/lib/utils';
import { boldFirstKeywordInHtml, descriptionToHtml, plainTextFromHtml } from '@/lib/rich-text';
import { usedItemsHref } from '@/lib/used';
import { youtubeThumbnailUrl } from '@/lib/youtube';
import { ProductCard } from '@/components/product/ProductCard';
import { ProductGallery } from '@/components/product/ProductGallery';
import { ProductBadges } from '@/components/product/ProductBadges';
import { ProductPurchaseActions } from '@/components/product/ProductPurchaseActions';
import { UsedItemCard } from '@/components/used/UsedItemCard';
import { StarRating } from '@/components/common/StarRating';
import { ReviewsSection } from '@/components/reviews/ReviewsSection';
import { ProductReviewPrompt } from '@/components/reviews/ProductReviewPrompt';
import { UsedItemContact } from '@/components/used/UsedItemContact';
import { UsedItemComments } from '@/components/used/UsedItemComments';
import { ShareButton } from '@/components/share/ShareButton';
import { ProductMeta } from '@/components/seo/ProductMeta';
import { BreadcrumbJsonLd, ProductJsonLd } from '@/components/JsonLd';

export const revalidate = 900;

interface PageProps {
  params: Promise<{ slug: string }>;
}

/** Pre-render the newest 100 products at build time; the rest are ISR on demand. */
export async function generateStaticParams() {
  const slugs = await getProductSlugs(100);
  return slugs.map(({ slug }) => ({ slug }));
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { slug } = await params;
  const product = await getProductBySlug(slug);

  if (!product) {
    return buildMetadata({
      title: 'Product not found',
      description: 'This product is unavailable or has not been approved.',
      path: `/product/${slug}`,
      noIndex: true,
    });
  }

  // Exact title format from the spec: "[Product Name] | [Store Name] on Tijaaret"
  const storeName = product.seller?.store_name ?? env.siteName;
  const seoTitle = product.seo_title?.trim();
  const fallbackTitle = `${product.name} | ${storeName} on ${env.siteName}`;
  const description =
    product.seo_description?.trim() ||
    product.short_description ||
    plainTextFromHtml(product.description) ||
    `Buy ${product.name} online from ${storeName} on ${env.siteName}.`;
  const keywords = [
    product.focus_keyword?.trim(),
    ...(product.tags ?? []).map((tag) => tag.trim()),
  ].filter(Boolean) as string[];

  return buildMetadata({
    title: fallbackTitle,
    absoluteTitle: seoTitle || fallbackTitle,
    description,
    path: `/product/${product.slug}`,
    image: product.images[0] ?? youtubeThumbnailUrl(product.video_url),
    type: 'website',
    keywords: keywords.length > 0 ? keywords : undefined,
    modifiedTime: product.updated_at,
  });
}

export default async function ProductPage({ params }: PageProps) {
  const { slug } = await params;
  const product = await getProductBySlug(slug);
  if (!product) notFound();

  const isUsed = product.item_condition === 'used';

  // The seller row is needed for the JSON-LD Offer and the "visit store" link.
  const [seller, rating, moreFromSeller, reviews, comments, viewer] = await Promise.all([
    product.seller ? getSellerBySlug(product.seller.store_slug) : Promise.resolve(null),
    getProductRating(product.id),
    getMoreFromSeller(product.seller_id, product.id, 8),
    listProductReviews(product.id),
    isUsed ? listProductComments(product.id) : Promise.resolve([]),
    getCurrentUser(),
  ]);

  const off = discountPercent(Number(product.price), product.mrp ? Number(product.mrp) : null);
  const inStock = product.stock > 0;
  const preparationLabel = preparationTimeLabel(product.preparation_days);
  // A bare licence number in the note is labelled "FSSAI No. …" for buyers.
  const certification = certificationLabel(product.certification_note);
  const imageAlt = product.focus_keyword
    ? `${product.name} - ${product.focus_keyword}`
    : product.name;
  const descriptionHtml = descriptionToHtml(product.description);
  const highlightedDescription = boldFirstKeywordInHtml(
    descriptionHtml,
    product.focus_keyword,
  );
  const tags = product.tags ?? [];

  const attributeRows = Object.entries(product.attributes ?? {}).map(([key, value]) => ({
    label:
      getAttributeFields(product.category?.slug).find((field) => field.key === key)?.label ??
      key.replace(/_/g, ' '),
    value,
  }));

  const breadcrumb = [
    { name: 'Home', path: '/' },
    ...(isUsed ? [{ name: 'Used items', path: '/used' }] : []),
    ...(product.category
      ? [{ name: product.category.name, path: `/category/${product.category.slug}` }]
      : []),
    { name: product.name },
  ];

  // Used listings only suggest other used listings (and vice versa).
  const related = moreFromSeller
    .filter((item) => (isUsed ? item.item_condition === 'used' : item.item_condition !== 'used'))
    .slice(0, 4);

  const loginHref = `/login?next=${encodeURIComponent(`/product/${product.slug}`)}`;

  /*
   * Product structured data must never disappear just because the extra store
   * lookup failed — fall back to the seller fields already joined onto the row.
   */
  const structuredSeller = seller ?? (product.seller
    ? {
        ...product.seller,
        description: null,
        banner: null,
        rating: 0,
      }
    : null);

  return (
    <>
      <ProductMeta
        price={Number(product.price).toFixed(2)}
        availability={product.stock > 0 ? 'in stock' : 'out of stock'}
        condition={isUsed ? 'used' : 'new'}
        brand={product.seller?.store_name ?? env.siteName}
        retailerItemId={product.id}
      />
      <BreadcrumbJsonLd items={breadcrumb} />
      {structuredSeller && (
        <ProductJsonLd
          product={product}
          seller={structuredSeller}
          ratingAverage={rating.average}
          ratingCount={rating.count}
        />
      )}

      <div className="container-page py-8">
        {/* ---------------------------- Breadcrumbs --------------------------- */}
        <nav aria-label="Breadcrumb" className="mb-6 text-xs text-ink-mute">
          <ol className="flex flex-wrap items-center gap-2">
            <li>
              <Link href="/" className="hover:text-brand-700">
                Home
              </Link>
            </li>
            {isUsed && (
              <>
                <li aria-hidden>/</li>
                <li>
                  <Link href="/used" className="hover:text-brand-700">
                    Used items
                  </Link>
                </li>
              </>
            )}
            {product.category && (
              <>
                <li aria-hidden>/</li>
                <li>
                  <Link href={`/category/${product.category.slug}`} className="hover:text-brand-700">
                    {product.category.name}
                  </Link>
                </li>
              </>
            )}
            <li aria-hidden>/</li>
            <li className="max-w-[16rem] truncate font-medium text-ink">{product.name}</li>
          </ol>
        </nav>

        <div className="grid gap-10 lg:grid-cols-2">
          {/* ----------------------------- Gallery ---------------------------- */}
          <ProductGallery
            images={product.images}
            alt={imageAlt}
            videoUrl={product.video_url}
          />

          {/* ------------------------------ Details -------------------------- */}
          <div>
            <div className="flex flex-wrap items-center gap-2">
              {product.seller && (
                <Link
                  href={`/seller/${product.seller.store_slug}`}
                  className="text-sm font-semibold text-brand-700 hover:underline"
                >
                  {product.seller.store_name}
                </Link>
              )}
              <span className="badge gap-1 border border-brand-200 bg-brand-50 text-brand-800">
                <span aria-hidden>✓</span> Verified Seller
              </span>
              {isUsed && (
                <span className="badge bg-gold-500 text-ink">Used item</span>
              )}
              <ShareButton
                className="ml-auto !py-1.5 !text-xs"
                url={absoluteUrl(`/product/${product.slug}`)}
                title={product.name}
                text={
                  product.short_description ??
                  (isUsed
                    ? `Pre-owned ${product.name}${
                        product.local_city ? ` in ${product.local_city}` : ''
                      } — contact the owner on Tijaaret.`
                    : `${product.name} — buy online on Tijaaret.`)
                }
                image={product.images[0] ? absoluteUrl(product.images[0]) : null}
                tags={product.tags ?? []}
              />
            </div>

            <h1 className="mt-2 text-2xl font-bold leading-tight tracking-tight text-ink sm:text-3xl">
              {product.name}
            </h1>

            {rating.count > 0 && !isUsed && (
              <div className="mt-2">
                <StarRating value={rating.average} count={rating.count} size="md" />
              </div>
            )}

            <div className="mt-3">
              <ProductBadges
                isVeg={product.is_veg}
                isHalal={product.is_halal}
                isAlcoholFree={isUsed ? false : product.is_alcohol_free}
                certificationNote={isUsed ? null : product.certification_note}
              />
            </div>

            <div className="mt-5 flex flex-wrap items-baseline gap-3">
              <span className="text-3xl font-bold text-ink">{formatPrice(product.price)}</span>
              {product.mrp && Number(product.mrp) > Number(product.price) && (
                <>
                  <span className="text-base text-ink-mute line-through">
                    {formatPrice(product.mrp)}
                  </span>
                  <span className="badge bg-gold-100 text-gold-800">{off}% off</span>
                </>
              )}
            </div>
            <p className="mt-1 text-xs text-ink-mute">
              {isUsed ? 'Price set by the owner · sold in person' : 'Inclusive of all taxes'}
            </p>

            {isUsed ? (
              <div className="mt-4 space-y-2">
                <p className="inline-flex items-center gap-1.5 rounded-full border border-stone-200 bg-stone-50 px-3 py-1 text-sm font-semibold text-ink-soft">
                  <span aria-hidden>📍</span>
                  {product.local_city ?? product.seller?.city ?? 'India'}
                  <span className="font-normal text-ink-mute">· local pickup only</span>
                </p>
                {product.condition_note && (
                  <p className="rounded-xl border border-stone-200 bg-white p-3 text-sm leading-relaxed text-ink-soft">
                    <span className="font-semibold text-ink">Condition: </span>
                    {product.condition_note}
                  </p>
                )}
              </div>
            ) : (
              <>
                {preparationLabel && (
                  <p className="mt-3 inline-flex items-center gap-1.5 rounded-full border border-brand-200 bg-brand-50 px-3 py-1 text-sm font-semibold text-brand-800">
                    <span aria-hidden>⏱</span>
                    <span>
                      {preparationLabel}
                      <span className="ml-1 font-normal text-brand-700">
                        · dispatch time set by the seller
                      </span>
                    </span>
                  </p>
                )}

                <p className="mt-3 text-sm">
                  {inStock ? (
                    <span className="font-medium text-brand-700">
                      In stock{product.stock <= 10 ? ` — only ${product.stock} left` : ''}
                    </span>
                  ) : (
                    <span className="font-medium text-red-700">Out of stock</span>
                  )}
                </p>
              </>
            )}

            {isUsed ? (
              <UsedItemContact
                productId={product.id}
                city={product.local_city}
                loginHref={loginHref}
              />
            ) : (
              <ProductPurchaseActions
                stock={product.stock}
                sellingType={product.selling_type}
                localCity={product.local_city}
                showAddressPublicly={product.show_address_publicly}
                product={{
                  id: product.id,
                  name: product.name,
                  slug: product.slug,
                  price: Number(product.price),
                  mrp: product.mrp === null ? null : Number(product.mrp),
                  images: product.images,
                  seller_id: product.seller_id,
                  store_name: product.seller?.store_name ?? env.siteName,
                  stock: product.stock,
                  sellingType: product.selling_type,
                  localCity: product.local_city,
                  localDeliveryType: product.local_delivery_type,
                  deliveryCharge: Number(product.delivery_charge ?? 0),
                }}
              />
            )}

            {product.short_description && (
              <p className="mt-6 border-t border-stone-200 pt-6 text-sm leading-relaxed text-ink-soft">
                {product.short_description}
              </p>
            )}

            {attributeRows.length > 0 && (
              <dl className="mt-6 grid gap-x-6 gap-y-3 border-t border-stone-200 pt-6 text-sm sm:grid-cols-2">
                {attributeRows.map((row) => (
                  <div key={row.label} className="flex justify-between gap-4">
                    <dt className="capitalize text-ink-mute">{row.label}</dt>
                    <dd className="text-right font-medium text-ink">{row.value}</dd>
                  </div>
                ))}
              </dl>
            )}

            {product.description && (
              <div className="mt-6 border-t border-stone-200 pt-6">
                <h2 className="text-sm font-semibold text-ink">Product details</h2>
                <div
                  className="rich-text mt-2"
                  // Stored HTML is sanitised in the seller action and again here.
                  dangerouslySetInnerHTML={{ __html: highlightedDescription }}
                />
              </div>
            )}

            {tags.length > 0 && (
              <div className="mt-4 border-t border-stone-200 pt-4">
                <p className="text-xs font-semibold uppercase tracking-wide text-ink-mute">
                  Related searches
                </p>
                <div className="mt-2 flex flex-wrap gap-2">
                  {tags.map((tag) => (
                    <Link
                      key={tag}
                      href={`/search?q=${encodeURIComponent(tag)}`}
                      className="rounded-full border border-stone-200 bg-stone-50 px-3 py-1 text-xs font-medium text-ink-soft hover:border-brand-300 hover:text-brand-700"
                    >
                      {tag}
                    </Link>
                  ))}
                </div>
              </div>
            )}

            {certification && (
              <p className="mt-4 text-xs text-ink-mute">
                Certification declared by the seller: {certification}
              </p>
            )}
          </div>
        </div>

        {isUsed ? (
          <UsedItemComments
            productId={product.id}
            comments={comments}
            signedIn={Boolean(viewer)}
            loginHref={loginHref}
          />
        ) : (
          <>
            <ProductReviewPrompt productId={product.id} productName={product.name} />

            <ReviewsSection reviews={reviews} average={rating.average} count={rating.count} />
          </>
        )}

        {/* ------------------------ More from this seller -------------------- */}
        {related.length > 0 && product.seller && (
          <section className="mt-16">
            <div className="flex items-baseline justify-between gap-4">
              <h2 className="text-lg font-bold text-ink">
                {isUsed
                  ? `More used items from ${product.seller.store_name}`
                  : `More from ${product.seller.store_name}`}
              </h2>
              <Link
                href={
                  isUsed
                    ? usedItemsHref({ city: product.local_city ?? '' })
                    : `/seller/${product.seller.store_slug}`
                }
                className="text-sm font-medium text-brand-700 hover:underline"
              >
                {isUsed ? 'Browse used items' : 'Visit store'}
              </Link>
            </div>
            <ul className="mt-6 grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
              {related.map((item) => (
                <li key={item.id}>
                  {isUsed ? <UsedItemCard product={item} /> : <ProductCard product={item} />}
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>
    </>
  );
}
