import Link from 'next/link';
import { env } from '@/lib/env';
import { company } from '@/lib/company';
import { PRIMARY_CATEGORIES } from '@/lib/navigation';
import { BrandLogo } from '@/components/site/BrandLogo';

const QUICK_LINKS = [
  { label: 'Used Items', href: '/used' },
  { label: 'Become a Seller', href: '/become-a-seller' },
  { label: 'Login', href: '/login' },
  { label: 'Cart', href: '/cart' },
  { label: 'Blogs', href: '/blog' },
];

const POLICY_LINKS = [
  { label: 'Terms & Conditions', href: '/terms' },
  { label: 'Privacy Policy', href: '/privacy' },
  { label: 'Returns & Refunds', href: '/returns' },
  { label: 'Shipping Policy', href: '/shipping' },
  { label: 'Contact Us', href: '/contact' },
];

export function Footer() {
  const year = new Date().getFullYear();
  const whatsapp = env.contactWhatsapp;

  return (
    <footer className="border-t border-line bg-white">
      <div className="container-page grid gap-8 py-9 sm:grid-cols-2 lg:grid-cols-5">
        <div>
          <Link href="/" aria-label={`${env.siteName} home`} className="inline-flex">
            <BrandLogo className="h-8" />
          </Link>
          <p className="mt-2 text-sm font-semibold text-ink">{env.siteTagline}</p>
          <p className="mt-1 max-w-xs text-xs leading-relaxed text-ink-mute">
            A marketplace where verified stores sell honestly — attars, halal foods, pantry
            staples and everyday essentials from sellers near you.
          </p>

          {/* Social handles live in NEXT_PUBLIC_INSTAGRAM_URL / FACEBOOK_URL. */}
          <div className="mt-3 flex items-center gap-2">
            <a
              href={company.social.instagram}
              target="_blank"
              rel="noopener noreferrer"
              aria-label="Tijaaret on Instagram"
              className="grid h-8 w-8 place-items-center rounded-full text-white"
              style={{
                background:
                  'radial-gradient(circle at 30% 107%, #fdf497 0%, #fd5949 45%, #d6249f 60%, #285AEB 90%)',
              }}
            >
              <svg
                viewBox="0 0 24 24"
                className="h-4 w-4"
                fill="none"
                stroke="currentColor"
                strokeWidth={2}
                aria-hidden
              >
                <rect x="3" y="3" width="18" height="18" rx="5" />
                <circle cx="12" cy="12" r="4" />
                <circle cx="17.2" cy="6.8" r="1.1" fill="currentColor" stroke="none" />
              </svg>
            </a>
            <a
              href={company.social.facebook}
              target="_blank"
              rel="noopener noreferrer"
              aria-label="Tijaaret on Facebook"
              className="grid h-8 w-8 place-items-center rounded-full bg-[#1877F2] text-white"
            >
              <span className="font-serif text-base font-bold leading-none" aria-hidden>
                f
              </span>
            </a>
          </div>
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

        <nav aria-label="Policies">
          <p className="text-sm font-semibold text-ink">Policies</p>
          <ul className="mt-3 space-y-2 text-xs text-ink-mute">
            {POLICY_LINKS.map((link) => (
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
              <a href={`mailto:${company.email}`} className="hover:text-brand-700">
                {company.email}
              </a>
            </li>
            <li>
              <a href={company.phoneHref} className="hover:text-brand-700">
                {company.phoneDisplay}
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
            <li className="leading-relaxed">
              {company.address.line1}, {company.address.line2},
              <br />
              {company.address.city} {company.address.pincode}, {company.address.state}
            </li>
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
          <p className="sm:text-right">
            {company.legalName} · {company.address.city}, {company.address.state} · All prices in
            INR (₹).
          </p>
        </div>
      </div>
    </footer>
  );
}

