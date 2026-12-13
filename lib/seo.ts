import type { Metadata } from 'next';
import { env, getSiteUrl } from './env';
import type { BlogPostWithStore, ProductWithRelations, PublicSeller } from './types';

/**
 * SEO toolkit.
 *
 * Every page calls `buildMetadata()` inside its `generateMetadata()` so that
 * canonical URLs, Open Graph and Twitter cards are always consistent.
 * JSON-LD builders live here too (rendered by `components/JsonLd.tsx`).
 */

/** Absolute URL for a path. Always returns a fully qualified, slash-normalised URL. */
export function absoluteUrl(path = '/'): string {
  const base = getSiteUrl();
  if (/^https?:\/\//i.test(path)) return path;
  return `${base}${path.startsWith('/') ? path : `/${path}`}`;
}

/** Collapse whitespace + cut at a word boundary so descriptions never get truncated mid-word. */
export function truncate(input: string | null | undefined, max = 158): string {
  const text = (input ?? '').replace(/\s+/g, ' ').trim();
  if (text.length <= max) return text;

  const cut = text.slice(0, max);
  const lastSpace = cut.lastIndexOf(' ');
  return `${(lastSpace > max * 0.6 ? cut.slice(0, lastSpace) : cut).trimEnd()}…`;
}

/** Plain text for metadata/JSON-LD from an HTML description. */
function stripHtml(html: string | null | undefined): string {
  return (html ?? '')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export interface SeoInput {
  /** Page title. The root layout appends " | Tijaaret" via the title template. */
  title: string;
  /**
   * Full title that bypasses the root template. Use it where the spec requires
   * an exact string, e.g. "Store Name | Shop Online on Tijaaret.com".
   */
  absoluteTitle?: string;
  description: string;
  /** Site-relative path, e.g. `/product/kashmiri-saffron`. */
  path: string;
  /** Absolute URL or site-relative path of the social preview image. */
  image?: string | null;
  type?: 'website' | 'article' | 'profile';
  noIndex?: boolean;
  keywords?: string[];
  publishedTime?: string;
  modifiedTime?: string;
}

/**
 * The single metadata factory used by `generateMetadata()` across the app.
 */
export function buildMetadata({
  title,
  absoluteTitle,
  description,
  path,
  image,
  type = 'website',
  noIndex = false,
  keywords,
  publishedTime,
  modifiedTime,
}: SeoInput): Metadata {
  const url = absoluteUrl(path);
  const desc = truncate(description);
  const finalTitle = absoluteTitle ?? title;
  const imageUrl = image ? absoluteUrl(image) : undefined;
  const images = imageUrl
    ? [{ url: imageUrl, width: 1200, height: 630, alt: finalTitle }]
    : undefined;

  return {
    title: absoluteTitle ? { absolute: finalTitle } : title,
    description: desc,
    keywords,
    alternates: { canonical: url },
    openGraph: {
      type,
      url,
      siteName: env.siteName,
      title: finalTitle,
      description: desc,
      locale: 'en_IN',
      images,
      ...(publishedTime ? { publishedTime } : {}),
      ...(modifiedTime ? { modifiedTime } : {}),
    },
    twitter: {
      card: 'summary_large_image',
      title: finalTitle,
      description: desc,
      images: images?.map((img) => img.url),
    },
    robots: noIndex
      ? { index: false, follow: false }
      : {
          index: true,
          follow: true,
          googleBot: {
            index: true,
            follow: true,
            'max-image-preview': 'large',
            'max-snippet': -1,
            'max-video-preview': -1,
          },
        },
  };
}

/** Metadata for pages that must never be indexed (cart, account, auth). */
export function noIndexMetadata(title: string, description: string, path: string): Metadata {
  return buildMetadata({ title, description, path, noIndex: true });
}

/* -------------------------------------------------------------------------- */
/*  JSON-LD builders (schema.org)                                             */
/* -------------------------------------------------------------------------- */

export type JsonLdObject = Record<string, unknown>;

/** Organization + WebSite, emitted once from the root layout. */
export function organizationJsonLd(): JsonLdObject {
  const url = getSiteUrl();
  return {
    '@context': 'https://schema.org',
    '@type': 'Organization',
    '@id': `${url}/#organization`,
    name: env.siteName,
    url,
    slogan: env.siteTagline,
    description: `${env.siteName} is a multi-seller online marketplace where verified stores sell to buyers across India.`,
    // Must be a real file — /icon.png does not exist in this project.
    logo: `${url}/logo.png`,
    sameAs: [],
    contactPoint: [
      {
        '@type': 'ContactPoint',
        contactType: 'customer support',
        areaServed: 'IN',
        availableLanguage: ['en', 'hi'],
      },
    ],
  };
}

export function websiteJsonLd(): JsonLdObject {
  const url = getSiteUrl();
  return {
    '@context': 'https://schema.org',
    '@type': 'WebSite',
    '@id': `${url}/#website`,
    name: env.siteName,
    url,
    publisher: { '@id': `${url}/#organization` },
    potentialAction: {
      '@type': 'SearchAction',
      target: {
        '@type': 'EntryPoint',
        urlTemplate: `${url}/search?q={search_term_string}`,
      },
      'query-input': 'required name=search_term_string',
    },
  };
}

export interface BreadcrumbItem {
  name: string;
  /** Site-relative path. Omit on the last (current) item. */
  path?: string;
}

export function breadcrumbJsonLd(items: BreadcrumbItem[]): JsonLdObject {
  return {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: items.map((item, index) => ({
      '@type': 'ListItem',
      position: index + 1,
      name: item.name,
      ...(item.path ? { item: absoluteUrl(item.path) } : {}),
    })),
  };
}

export interface ProductJsonLdInput {
  product: ProductWithRelations;
  seller: PublicSeller;
  ratingAverage?: number;
  ratingCount?: number;
  currency?: string;
}

export function productJsonLd({
  product,
  seller,
  ratingAverage = 0,
  ratingCount = 0,
  currency = 'INR',
}: ProductJsonLdInput): JsonLdObject {
  const url = absoluteUrl(`/product/${product.slug}`);
  const images = product.images.map((src) => absoluteUrl(src));

  return {
    '@context': 'https://schema.org',
    '@type': 'Product',
    '@id': `${url}#product`,
    name: product.name,
    description: truncate(
      product.seo_description ??
        product.short_description ??
        stripHtml(product.description) ??
        product.name,
      300,
    ),
    keywords:
      [product.focus_keyword, ...(product.tags ?? [])].filter(Boolean).join(', ') || undefined,
    sku: product.id,
    url,
    image: images.length > 0 ? images : undefined,
    brand: { '@type': 'Brand', name: seller.store_name },
    category: product.category?.name,
    offers: {
      '@type': 'Offer',
      url,
      priceCurrency: currency,
      price: Number(product.price).toFixed(2),
      availability:
        product.stock > 0 ? 'https://schema.org/InStock' : 'https://schema.org/OutOfStock',
      // Used listings are marked as such so Google does not treat them as new stock.
      itemCondition:
        product.item_condition === 'used'
          ? 'https://schema.org/UsedCondition'
          : 'https://schema.org/NewCondition',
      seller: {
        '@type': 'Organization',
        name: seller.store_name,
        url: absoluteUrl(`/seller/${seller.store_slug}`),
     
      },
      // Optional seller-declared dispatch time (supabase/product-preparation-time.sql).
      ...(typeof product.preparation_days === 'number'
        ? {
            shippingDetails: {
              '@type': 'OfferShippingDetails',
              deliveryTime: {
                '@type': 'ShippingDeliveryTime',
                handlingTime: {
                  '@type': 'QuantitativeValue',
                  minValue: product.preparation_days,
                  maxValue: product.preparation_days,
                  unitCode: 'DAY',
                },
              },
            },
          }
        : {}),
    },
    ...(ratingCount > 0
      ? {
          aggregateRating: {
            '@type': 'AggregateRating',
            ratingValue: Number(ratingAverage).toFixed(1),
            reviewCount: ratingCount,
          },
        }
      : {}),
  };
}

export interface BlogPostJsonLdInput {
  post: BlogPostWithStore;
}

export function blogPostJsonLd({ post }: BlogPostJsonLdInput): JsonLdObject {
  const url = absoluteUrl(`/blog/${post.slug}`);

  return {
    '@context': 'https://schema.org',
    '@type': 'BlogPosting',
    '@id': `${url}#article`,
    headline: post.title,
    description: truncate(
      post.seo_description ?? post.excerpt ?? stripHtml(post.content) ?? post.title,
      300,
    ),
    image: post.cover_image ? absoluteUrl(post.cover_image) : undefined,
    url,
    mainEntityOfPage: { '@type': 'WebPage', '@id': url },
    datePublished: post.published_at ?? post.created_at,
    dateModified: post.updated_at,
    author: {
      '@type': 'Person',
      name: post.author_name,
      ...(post.seller
        ? { url: absoluteUrl(`/seller/${post.seller.store_slug}`) }
        : {}),
    },
    publisher: {
      '@type': 'Organization',
      name: env.siteName,
      url: getSiteUrl(),
    },
    keywords:
      [post.focus_keyword, ...(post.tags ?? [])].filter(Boolean).join(', ') || undefined,
  };
}

export function sellerJsonLd(seller: PublicSeller): JsonLdObject {
  return {
    '@context': 'https://schema.org',
    '@type': 'Store',
    name: seller.store_name,
    url: absoluteUrl(`/seller/${seller.store_slug}`),
    description: truncate(seller.description ?? `${seller.store_name} on ${env.siteName}`),
    image: seller.logo ? absoluteUrl(seller.logo) : undefined,
    address: {
      '@type': 'PostalAddress',
      addressLocality: seller.city ?? undefined,
      addressRegion: seller.state ?? undefined,
      addressCountry: 'IN',
    },
    ...(seller.rating > 0
      ? {
          aggregateRating: {
            '@type': 'AggregateRating',
            ratingValue: Number(seller.rating).toFixed(1),
            reviewCount: 1,
          },
        }
      : {}),
  };
}
