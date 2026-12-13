import Link from 'next/link';
import { env } from '@/lib/env';
import { PRIMARY_CATEGORIES } from '@/lib/navigation';
import { BrandLogo } from '@/components/site/BrandLogo';

const QUICK_LINKS = [
  { label: 'Used Items', href: '/used' },
  { label: 'Become a Seller', href: '/become-a-seller' },
  { label: 'Login', href: '/login' },
  { label: 'Cart', href: '/cart' },
  { label: 'Blogs', href: '/blog' },
];

export function Footer() {
  const year = new Date().getFullYear();
  const whatsapp = env.contactWhatsapp;

  return (
    <footer className="border-t border-line bg-white">
      <div className="container-page grid gap-8 py-9 sm:grid-cols-2 lg:grid-cols-4">
        <div>
          <Link href="/" aria-label={`${env.siteName} home`} className="inline-flex">
            <BrandLogo className="h-8" />
          </Link>
          <p className="mt-2 text-sm font-semibold text-ink">{env.siteTagline}</p>
          <p className="mt-1 max-w-xs text-xs leading-relaxed text-ink-mute">
            A marketplace where verified stores sell honestly — attars, halal foods, pantry
            staples and everyday essentials from sellers near you.
          </p>
        </div>

        <nav aria-label="Categories">
          <p className="text-sm font-semibold text-ink">Categories</p>
          <ul className="mt-3 space-y-2 text-xs text-ink-mute">
            {PRIMARY_CATEGORIES.map((category) => (
              <li key={category.slug}>
                <Link href={`/category/${category.slug}`} className="hover:text-brand-700">
                  {category.label}
                </Link>
              </li>
            ))}
            <li>
              <Link href="/categories" className="font-semibold text-brand-700 hover:underline">
                All Categories →
              </Link>
            </li>
          </ul>
        </nav>

        <nav aria-label="Quick links">
          <p className="text-sm font-semibold text-ink">Quick Links</p>
          <ul className="mt-3 space-y-2 text-xs text-ink-mute">
            {QUICK_LINKS.map((link) => (
              <li key={link.href}>
                <Link href={link.href} className="hover:text-brand-700">
                  {link.label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>

        <div>
          <p className="text-sm font-semibold text-ink">Contact</p>
          <ul className="mt-3 space-y-2 text-xs text-ink-mute">
            <li>
              <a href={`mailto:${env.contactEmail}`} className="hover:text-brand-700">
                {env.contactEmail}
              </a>
            </li>
            {whatsapp && (
              <li>
                <a
                  href={`https://wa.me/${whatsapp}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="hover:text-brand-700"
                >
                  WhatsApp us
                </a>
              </li>
            )}
            <li>
              <Link href="/sitemap.xml" className="hover:text-brand-700">
                Sitemap
              </Link>
            </li>
          </ul>
        </div>
      </div>

      <div className="border-t border-line bg-mist">
        <div className="container-page flex flex-col gap-1.5 py-4 text-[11px] text-ink-mute sm:flex-row sm:items-center sm:justify-between">
          <p>
            © {year} {env.siteName}.com - {env.siteTagline}
          </p>
          <p>All prices in INR (₹).</p>
        </div>
      </div>
    </footer>
  );
}

