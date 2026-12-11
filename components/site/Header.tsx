import Link from 'next/link';
import { env } from '@/lib/env';
import { UserMenu } from '@/components/auth/UserMenu';
import { CartLink } from '@/components/cart/CartLink';
import { BrandLogo, HAS_BRAND_LOGO } from '@/components/site/BrandLogo';

/** Static site header — safe to render on cached pages. */
export function Header() {
  return (
    <header className="sticky top-0 z-40 border-b border-stone-200 bg-white/95 backdrop-blur">
      <div className="container-page flex h-16 items-center gap-4">
        <Link href="/" className="flex items-center gap-2.5" aria-label={`${env.siteName} home`}>
          <BrandLogo className="h-11" />
          {/* With a logo the name is already in the artwork, so only the tagline
              remains. Without one, the letter badge needs the name beside it. */}
          <span
            className={`flex-col leading-tight ${HAS_BRAND_LOGO ? 'hidden sm:flex' : 'flex'}`}
          >
            {!HAS_BRAND_LOGO && (
              <span className="text-lg font-bold tracking-tight text-ink">{env.siteName}</span>
            )}
            <span
              className={`text-[10px] font-medium tracking-wide text-brand-700 ${
                HAS_BRAND_LOGO ? 'block' : 'hidden sm:block'
              }`}
            >
              {env.siteTagline}
            </span>
          </span>
        </Link>

        <nav aria-label="Main" className="hidden items-center gap-6 md:flex">
          <Link href="/search" className="text-sm font-medium text-ink-soft hover:text-brand-700">
            Browse
          </Link>
          <Link href="/blog" className="text-sm font-medium text-ink-soft hover:text-brand-700">
            Blog
          </Link>
          <Link
            href="/seller/register"
            className="text-sm font-medium text-ink-soft hover:text-brand-700"
          >
            Sell on {env.siteName}
          </Link>
        </nav>

        <div className="ml-auto flex items-center gap-2">
          <Link href="/search" className="btn-secondary !py-2 !text-xs sm:!text-sm">
            Search
          </Link>
          <CartLink />
          <UserMenu />
        </div>
      </div>
    </header>
  );
}
