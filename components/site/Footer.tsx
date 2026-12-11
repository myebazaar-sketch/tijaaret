import Link from 'next/link';
import { env } from '@/lib/env';
import { BrandLogo } from '@/components/site/BrandLogo';

const CURRENT_YEAR = new Date().getFullYear();

/**
 * Static site footer.
 * Category links point at the slugs seeded by `supabase/schema.sql`, so they are
 * real, indexable URLs rather than search query strings.
 */
const FOOTER_CATEGORIES = [
  { label: 'Fashion', slug: 'fashion' },
  { label: 'Grocery & Staples', slug: 'grocery-staples' },
  { label: 'Beauty & Personal Care', slug: 'beauty-personal-care' },
  { label: 'Home & Kitchen', slug: 'home-kitchen' },
  { label: 'Electronics', slug: 'electronics' },
];

export function Footer() {
  return (
    <footer className="mt-16 border-t border-stone-200 bg-stone-50">
      <div className="container-page grid gap-8 py-12 sm:grid-cols-2 lg:grid-cols-4">
        <div>
          <Link href="/" aria-label={`${env.siteName} home`} className="inline-flex">
            <BrandLogo className="h-9" />
          </Link>
          <p className="mt-3 text-base font-bold text-ink">
            {`${env.siteName} - ${env.siteTagline}`}
          </p>
          <p className="mt-2 max-w-xs text-sm leading-relaxed text-ink-mute">
            A marketplace where verified stores sell to buyers across India.
          </p>
        </div>

        <nav aria-label="Shop">
          <p className="text-sm font-semibold text-ink">Shop</p>
          <ul className="mt-3 space-y-2 text-sm text-ink-mute">
            <li>
              <Link href="/search" className="hover:text-brand-700">
                All products
              </Link>
            </li>
            {FOOTER_CATEGORIES.map((category) => (
              <li key={category.slug}>
                <Link href={`/category/${category.slug}`} className="hover:text-brand-700">
                  {category.label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>

        <nav aria-label="Sellers">
          <p className="text-sm font-semibold text-ink">Sell with us</p>
          <ul className="mt-3 space-y-2 text-sm text-ink-mute">
            <li>
              <Link href="/seller/register" className="hover:text-brand-700">
                Open a store
              </Link>
            </li>
            <li>
              <Link href="/seller/dashboard" className="hover:text-brand-700">
                Seller dashboard
              </Link>
            </li>
            <li>
              <Link href="/become-a-seller" className="hover:text-brand-700">
                How selling works
              </Link>
            </li>
          </ul>
        </nav>

        <nav aria-label="Account">
          <p className="text-sm font-semibold text-ink">Account</p>
          <ul className="mt-3 space-y-2 text-sm text-ink-mute">
            <li>
              <Link href="/login" className="hover:text-brand-700">
                Sign in
              </Link>
            </li>
            <li>
              <Link href="/account" className="hover:text-brand-700">
                My account
              </Link>
            </li>
            <li>
              <Link href="/blog" className="hover:text-brand-700">
                Blog
              </Link>
            </li>
            <li>
              <Link href="/sitemap.xml" className="hover:text-brand-700">
                Sitemap
              </Link>
            </li>
          </ul>
        </nav>
      </div>

      <div className="border-t border-stone-200">
        <div className="container-page flex flex-col gap-2 py-6 text-xs text-ink-mute sm:flex-row sm:items-center sm:justify-between">
          <p>
            © {CURRENT_YEAR} {env.siteName}. All rights reserved.
          </p>
          <p>All prices in INR (₹). Shipped across India.</p>
        </div>
      </div>
    </footer>
  );
}
