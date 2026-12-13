import Link from 'next/link';
import { PRIMARY_CATEGORIES } from '@/lib/navigation';
import { env } from '@/lib/env';
import { UserMenu } from '@/components/auth/UserMenu';
import { CartLink } from '@/components/cart/CartLink';
import { BrandLogo, HAS_BRAND_LOGO } from '@/components/site/BrandLogo';

/**
 * Sticky site header.
 *
 * Layout: logo + search + account on one row (desktop), logo + icons with the
 * search field on its own row (mobile), then a thin text-only category rail
 * that scrolls horizontally on phones.
 *
 * The search field is a plain GET form, so it works without JavaScript and the
 * header stays a Server Component — cached pages are unaffected.
 */

function SearchForm({ id, className = '' }: { id: string; className?: string }) {
  return (
    <form action="/search" method="get" role="search" className={`relative ${className}`}>
      <label htmlFor={id} className="sr-only">
        Search products
      </label>
      <input
        id={id}
        name="q"
        type="search"
        autoComplete="off"
        placeholder="Search for attar, dates, halal foods..."
        className="h-10 w-full rounded-full border border-line bg-mist pl-4 pr-12 text-sm text-ink placeholder:text-ink-mute focus:border-brand-500 focus:bg-white focus:ring-1 focus:ring-brand-500"
      />
      <button
        type="submit"
        aria-label="Search"
        className="absolute right-1 top-1 grid h-8 w-8 place-items-center rounded-full bg-brand-600 text-white transition-colors hover:bg-brand-700"
      >
        <svg
          aria-hidden
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          className="h-4 w-4"
        >
          <circle cx="11" cy="11" r="7" />
          <path d="m20 20-3.5-3.5" />
        </svg>
      </button>
    </form>
  );
}

function AllCategoriesLink() {
  return (
    <Link
      href="/categories"
      className="inline-flex items-center gap-1.5 whitespace-nowrap text-[13px] font-semibold text-brand-700 hover:text-brand-800"
    >
      <svg
        aria-hidden
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        className="h-3.5 w-3.5"
      >
        <rect x="3.5" y="3.5" width="7" height="7" rx="1.5" />
        <rect x="13.5" y="3.5" width="7" height="7" rx="1.5" />
        <rect x="3.5" y="13.5" width="7" height="7" rx="1.5" />
        <rect x="13.5" y="13.5" width="7" height="7" rx="1.5" />
      </svg>
      All Categories
    </Link>
  );
}

export function Header() {
  return (
    <>
      <header className="sticky top-0 z-40 border-b border-line bg-white">
        <div className="container-page">
          <div className="flex h-14 items-center gap-3 sm:h-16 sm:gap-5 lg:grid lg:grid-cols-[1fr_minmax(0,40rem)_1fr] lg:items-center">
            <Link
              href="/"
              aria-label={`${env.siteName} home`}
              className="flex shrink-0 flex-col justify-center leading-none lg:justify-self-start"
            >
              <BrandLogo className="h-8 sm:h-9" />
              {/* The artwork is a wordmark, so only the promise goes underneath. */}
              <span
                className={`mt-1 text-[9px] font-medium tracking-wide text-brand-700 ${
                  HAS_BRAND_LOGO ? 'hidden sm:block' : 'block'
                }`}
              >
                {env.siteTagline}
              </span>
            </Link>

            <SearchForm id="header-search" className="hidden w-full lg:block" />

            <div className="ml-auto flex shrink-0 items-center gap-2 lg:ml-0 lg:justify-self-end">
              <CartLink />
              <UserMenu />
            </div>
          </div>

          {/* Phones and tablets: full-width search under the logo row. */}
          <SearchForm id="header-search-mobile" className="pb-2.5 lg:hidden" />
        </div>
      </header>

      {/* Category rails sit outside the sticky block so the header stays slim. */}
      <nav aria-label="Categories" className="border-b border-line bg-white lg:hidden">
        <ul className="container-page no-scrollbar flex h-10 items-center gap-5 overflow-x-auto">
          <li className="shrink-0">
            <AllCategoriesLink />
          </li>
          <li className="shrink-0">
            <Link
              href="/used"
              className="whitespace-nowrap text-[13px] font-semibold text-gold-700 hover:text-gold-800"
            >
              Used
            </Link>
          </li>
          {PRIMARY_CATEGORIES.map((category) => (
            <li key={category.slug} className="shrink-0">
              <Link
                href={`/category/${category.slug}`}
                className="whitespace-nowrap text-[13px] font-medium text-ink-soft hover:text-brand-700"
              >
                {category.label}
              </Link>
            </li>
          ))}
        </ul>
      </nav>

      <nav aria-label="Categories" className="hidden border-b border-line bg-white lg:block">
        <div className="container-page">
          <ul className="flex h-10 items-center justify-center gap-8">
            <li>
              <AllCategoriesLink />
            </li>
            <li>
              <Link
                href="/used"
                className="whitespace-nowrap text-[13px] font-semibold text-gold-700 transition-colors hover:text-gold-800"
              >
                Used items
              </Link>
            </li>
            {PRIMARY_CATEGORIES.map((category) => (
              <li key={category.slug}>
                <Link
                  href={`/category/${category.slug}`}
                  className="whitespace-nowrap text-[13px] font-medium text-ink-soft transition-colors hover:text-brand-700"
                >
                  {category.label}
                </Link>
              </li>
            ))}
          </ul>
        </div>
      </nav>
    </>
  );
}

