import type { Metadata } from 'next';
import Link from 'next/link';
import { buildMetadata } from '@/lib/seo';
import { company } from '@/lib/company';
import { LegalList, LegalPage, LegalSection } from '@/components/legal/LegalPage';

export const metadata: Metadata = buildMetadata({
  title: 'Privacy Policy',
  description:
    'How Tijaaret (operated by Jumpo Ent.) collects, uses, shares and protects your personal data — accounts, orders, sellers, cookies and analytics.',
  path: '/privacy',
});

export default function PrivacyPage() {
  return (
    <LegalPage
      eyebrow="Legal"
      title="Privacy Policy"
      description="What data we collect, why we need it, who we share it with, and the choices you have."
    >
      <LegalSection title="1. Who is responsible">
        <p>
          {company.legalName} (“we”, “us”) operates {company.brandName}.com and is responsible for
          the personal data described here. Contact us at{' '}
          <a href={`mailto:${company.email}`} className="font-medium text-brand-700 hover:underline">
            {company.email}
          </a>{' '}
          or {company.phoneDisplay}.
        </p>
      </LegalSection>

      <LegalSection title="2. Data we collect">
        <LegalList
          items={[
            'Account data: name, email address, phone number, password (stored as a secure hash by our authentication provider), role (buyer, seller or admin).',
            'Store data for sellers: store name, description, branding, city/state, pickup address and contact number used for order fulfilment.',
            'Order data: items, quantities, prices, delivery address, phone number, order status and any courier/tracking details.',
            'Payment data: payment method and transaction reference. Card and UPI credentials are handled by our payment provider — we do not store them.',
            'Content you post: product listings, reviews, used-item comments, blog comments and support messages.',
            'Technical data: IP address, device/browser information, pages viewed, and cookie or analytics identifiers.',
          ]}
        />
      </LegalSection>

      <LegalSection title="3. Why we use it">
        <LegalList
          items={[
            'To create and secure your account and let you sign in.',
            'To process orders, pass the delivery details to the seller who fulfils the order, and send order/status emails.',
            'To provide support, handle returns and resolve disputes.',
            'To prevent fraud, abuse and misuse of the marketplace.',
            'To improve the catalogue and site experience.',
            'To measure traffic and, where enabled, run advertising campaigns (see section 5).',
            'To meet legal, tax and accounting obligations.',
          ]}
        />
      </LegalSection>

      <LegalSection title="4. Who we share it with">
        <LegalList
          items={[
            'The seller of the product you buy, so they can pack and deliver your order (name, delivery address, phone, order contents).',
            'Payment gateways and banks to process refunds and payments.',
            'Delivery partners and couriers where a seller uses them.',
            'Our hosting, database, email and analytics providers, who process data on our instructions.',
            'Authorities or other parties where required by law or to protect rights and safety. A buyer who asks for local pickup details of a listing has their request handled by our servers; the seller’s private address is never included in public page HTML.',
          ]}
        />
        <p>We do not sell your personal data.</p>
      </LegalSection>

      <LegalSection title="5. Cookies, analytics and advertising">
        <p>
          We use essential cookies to keep you signed in and to remember your cart. We also load
          measurement tags — Google Tag Manager and, where configured, Google Analytics 4 and the
          Meta Pixel — which set cookies/identifiers to count visits and measure campaigns.
        </p>
        <p>
          You can block or delete cookies in your browser settings; essential functions such as
          signing in may then stop working. You can also limit personalised ads from Google
          (&lt;https://adssettings.google.com&gt;) and Meta (&lt;https://www.facebook.com/adpreferences&gt;).
        </p>
      </LegalSection>

      <LegalSection title="6. How long we keep it">
        <p>
          Account and order records are kept while your account is active and afterwards for as
          long as tax, accounting and dispute-resolution rules require. Listings, reviews and
          comments remain until you delete them or we remove them under our content rules.
          Analytics data is retained according to the provider’s retention setting.
        </p>
      </LegalSection>

      <LegalSection title="7. Security">
        <p>
          Access to buyer data is restricted and enforced at the database level: sellers can only
          read orders addressed to their own store, and sensitive columns such as a seller’s
          pickup address are never exposed to logged-out visitors. No system is perfectly secure;
          please use a unique password and tell us immediately about suspected misuse.
        </p>
      </LegalSection>

      <LegalSection title="8. Your rights">
        <LegalList
          items={[
            'Ask for a copy of the personal data we hold about you.',
            'Correct inaccurate details from your account page, or ask us to fix them.',
            'Delete your account, subject to records we must keep for orders and tax.',
            'Object to or withdraw consent for non-essential analytics/advertising cookies.',
          ]}
        />
        <p>
          Write to{' '}
          <a href={`mailto:${company.email}`} className="font-medium text-brand-700 hover:underline">
            {company.email}
          </a>{' '}
          from your registered email so we can verify the request.
        </p>
      </LegalSection>

      <LegalSection title="9. Children">
        <p>
          Tijaaret is not intended for people under 18. We do not knowingly collect data from
          children; contact us if you believe a child has created an account.
        </p>
      </LegalSection>

      <LegalSection title="10. Changes and contact">
        <p>
          We may update this policy as the marketplace changes; the date above always shows the
          current version. Questions: {company.legalName}, {company.addressLine} —{' '}
          <a href={`mailto:${company.email}`} className="font-medium text-brand-700 hover:underline">
            {company.email}
          </a>
          , {company.phoneDisplay}. See also our{' '}
          <Link href="/terms" className="font-medium text-brand-700 hover:underline">
            Terms
          </Link>
          .
        </p>
      </LegalSection>
    </LegalPage>
  );
}
