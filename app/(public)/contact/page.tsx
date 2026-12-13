import type { Metadata } from 'next';
import Link from 'next/link';
import { buildMetadata } from '@/lib/seo';
import { env } from '@/lib/env';
import { company } from '@/lib/company';
import { PageHeader } from '@/components/ui/EmptyState';

export const metadata: Metadata = buildMetadata({
  title: 'Contact Us',
  description: `Contact Tijaaret (${company.legalName}) — ${company.addressLine}. Phone ${company.phoneDisplay}, email ${company.email}.`,
  path: '/contact',
});

const POLICY_LINKS = [
  { href: '/terms', label: 'Terms & Conditions' },
  { href: '/privacy', label: 'Privacy Policy' },
  { href: '/returns', label: `${company.returnWindowDays}-day Returns & Refunds` },
  { href: '/shipping', label: 'Shipping Policy' },
];

export default function ContactPage() {
  const whatsapp = env.contactWhatsapp;

  return (
    <>
      <PageHeader
        eyebrow="Contact"
        title="Contact us"
        description="Questions about an order, a return or selling on Tijaaret? Reach the team — we usually reply within one working day."
      />

      <div className="container-page grid gap-6 py-10 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className="space-y-6">
          <section className="card p-6">
            <h2 className="text-base font-bold text-ink">Business details</h2>
            <dl className="mt-4 grid gap-x-6 gap-y-4 text-sm sm:grid-cols-2">
              <div>
                <dt className="text-xs font-semibold uppercase tracking-wide text-ink-mute">
                  Operated by
                </dt>
                <dd className="mt-1 font-medium text-ink">{company.legalName}</dd>
              </div>
              <div>
                <dt className="text-xs font-semibold uppercase tracking-wide text-ink-mute">
                  Marketplace
                </dt>
                <dd className="mt-1 font-medium text-ink">{company.brandName}.com</dd>
              </div>
              <div className="sm:col-span-2">
                <dt className="text-xs font-semibold uppercase tracking-wide text-ink-mute">
                  Registered address
                </dt>
                <dd className="mt-1 leading-relaxed text-ink-soft">
                  {company.address.line1}
                  <br />
                  {company.address.line2}, {company.address.city} {company.address.pincode}
                  <br />
                  {company.address.state}, {company.address.country}
                </dd>
              </div>
              <div>
                <dt className="text-xs font-semibold uppercase tracking-wide text-ink-mute">
                  Phone
                </dt>
                <dd className="mt-1">
                  <a
                    href={company.phoneHref}
                    className="font-medium text-brand-700 hover:underline"
                  >
                    {company.phoneDisplay}
                  </a>
                </dd>
              </div>
              <div>
                <dt className="text-xs font-semibold uppercase tracking-wide text-ink-mute">
                  Email
                </dt>
                <dd className="mt-1">
                  <a
                    href={`mailto:${company.email}`}
                    className="font-medium text-brand-700 hover:underline"
                  >
                    {company.email}
                  </a>
                </dd>
              </div>
              <div className="sm:col-span-2">
                <dt className="text-xs font-semibold uppercase tracking-wide text-ink-mute">
                  Support hours
                </dt>
                <dd className="mt-1 text-ink-soft">{company.supportHours}</dd>
              </div>
            </dl>

            <div className="mt-5 flex flex-wrap gap-2">
              <a href={`mailto:${company.email}`} className="btn-primary">
                Email us
              </a>
              <a href={company.phoneHref} className="btn-secondary">
                Call {company.phoneDisplay}
              </a>
              {whatsapp && (
                <a
                  href={`https://wa.me/${whatsapp}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="btn-secondary"
                >
                  WhatsApp
                </a>
              )}
            </div>
          </section>

          <section className="card p-6">
            <h2 className="text-base font-bold text-ink">What do you need help with?</h2>
            <ul className="mt-4 space-y-4 text-sm text-ink-soft">
              <li>
                <span className="font-semibold text-ink">An order:</span> include your order ID
                and the item name. Track status any time from{' '}
                <Link href="/orders" className="font-medium text-brand-700 hover:underline">
                  My orders
                </Link>
                .
              </li>
              <li>
                <span className="font-semibold text-ink">A return:</span> read the{' '}
                <Link href="/returns" className="font-medium text-brand-700 hover:underline">
                  {company.returnWindowDays}-day returns policy
                </Link>{' '}
                and email photos with the order ID.
              </li>
              <li>
                <span className="font-semibold text-ink">Selling on Tijaaret:</span> open a store
                from{' '}
                <Link href="/become-a-seller" className="font-medium text-brand-700 hover:underline">
                  Become a seller
                </Link>{' '}
                or write to us for seller support.
              </li>
              <li>
                <span className="font-semibold text-ink">Privacy or legal:</span> see the{' '}
                <Link href="/privacy" className="font-medium text-brand-700 hover:underline">
                  Privacy Policy
                </Link>{' '}
                and{' '}
                <Link href="/terms" className="font-medium text-brand-700 hover:underline">
                  Terms
                </Link>
                .
              </li>
            </ul>
          </section>
        </div>

        <aside className="space-y-6">
          <section className="card p-6">
            <h2 className="text-base font-bold text-ink">Follow us</h2>
            <p className="mt-1 text-xs text-ink-mute">
              New listings, offers and seller stories. Links are being updated.
            </p>
            <div className="mt-4 flex gap-3">
              <a
                href={company.social.instagram}
                target="_blank"
                rel="noopener noreferrer"
                aria-label="Tijaaret on Instagram"
                className="flex items-center gap-2 rounded-xl border border-stone-200 px-3 py-2 text-sm font-medium text-ink-soft hover:border-brand-300 hover:text-brand-700"
              >
                <span
                  className="grid h-7 w-7 place-items-center rounded-full text-white"
                  style={{
                    background:
                      'radial-gradient(circle at 30% 107%, #fdf497 0%, #fd5949 45%, #d6249f 60%, #285AEB 90%)',
                  }}
                  aria-hidden
                >
                  <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth={2}>
                    <rect x="3" y="3" width="18" height="18" rx="5" />
                    <circle cx="12" cy="12" r="4" />
                    <circle cx="17.2" cy="6.8" r="1.1" fill="currentColor" stroke="none" />
                  </svg>
                </span>
                Instagram
              </a>
              <a
                href={company.social.facebook}
                target="_blank"
                rel="noopener noreferrer"
                aria-label="Tijaaret on Facebook"
                className="flex items-center gap-2 rounded-xl border border-stone-200 px-3 py-2 text-sm font-medium text-ink-soft hover:border-brand-300 hover:text-brand-700"
              >
                <span className="grid h-7 w-7 place-items-center rounded-full bg-[#1877F2] text-white" aria-hidden>
                  <span className="font-serif text-base font-bold leading-none">f</span>
                </span>
                Facebook
              </a>
            </div>
          </section>

          <section className="card p-6">
            <h2 className="text-base font-bold text-ink">Policies</h2>
            <ul className="mt-3 space-y-2 text-sm text-ink-soft">
              {POLICY_LINKS.map((link) => (
                <li key={link.href}>
                  <Link href={link.href} className="hover:text-brand-700">
                    {link.label}
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        </aside>
      </div>
    </>
  );
}
