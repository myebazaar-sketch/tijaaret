import type { Metadata } from 'next';
import Link from 'next/link';
import { buildMetadata } from '@/lib/seo';
import { company } from '@/lib/company';
import { LegalList, LegalPage, LegalSection } from '@/components/legal/LegalPage';

export const metadata: Metadata = buildMetadata({
  title: 'Terms & Conditions',
  description:
    'Terms of use for Tijaaret, the online marketplace operated by Jumpo Ent. — accounts, orders, payments, seller obligations and disputes.',
  path: '/terms',
});

export default function TermsPage() {
  return (
    <LegalPage
      eyebrow="Legal"
      title="Terms & Conditions"
      description="The rules for buying and selling on Tijaaret. Please read them before placing an order or opening a store."
    >
      <LegalSection title="1. Who we are">
        <p>
          Tijaaret is an online marketplace operated by {company.legalName} (“we”, “us”,
          “Tijaaret”), with its registered place of business at {company.addressLine}. By
          accessing or using {company.brandName}.com, you agree to these Terms.
        </p>
      </LegalSection>

      <LegalSection title="2. What the marketplace does">
        <p>
          Tijaaret connects independent sellers with buyers. Sellers list, price, pack and
          dispatch their own products; we provide the storefront, discovery, checkout and
          support. A contract of sale is formed directly between the buyer and the seller,
          with Tijaaret facilitating the transaction.
        </p>
        <p>
          Every new listing is reviewed before it goes live. Approval does not mean we
          manufacture, inspect or guarantee the product.
        </p>
      </LegalSection>

      <LegalSection title="3. Accounts">
        <LegalUser />
        <LegalList
          items={[
            'You must provide accurate details and keep your login secure.',
            'You are responsible for activity under your account.',
            'We may suspend an account that breaches these Terms, commits fraud or abuses other users.',
          ]}
        />
      </LegalSection>

      <LegalSection title="4. Orders and payments">
        <LegalList
          items={[
            'Prices are shown in Indian Rupees (INR) and include applicable taxes unless stated otherwise.',
            'A cart containing items from several stores becomes separate orders, one per seller.',
            'Available payment methods are Cash on Delivery (COD), UPI, cards and net banking where offered at checkout.',
            'Online payments are processed by third-party payment providers; we do not store full card or UPI credentials.',
            'We may cancel an order that is suspected of fraud, mispricing or stock errors, and refund any amount already paid.',
          ]}
        />
      </LegalSection>

      <LegalSection title="5. Shipping, returns and refunds">
        <p>
          Shipping is fulfilled by each seller. See the{' '}
          <Link href="/shipping" className="font-medium text-brand-700 hover:underline">
            Shipping Policy
          </Link>{' '}
          for dispatch times and charges, and the{' '}
          <Link href="/returns" className="font-medium text-brand-700 hover:underline">
            Returns &amp; Refunds Policy
          </Link>{' '}
          for the {company.returnWindowDays}-day return window.
        </p>
      </LegalSection>

      <LegalSection title="6. Used items">
        <p>
          Second-hand listings are shown on the{' '}
          <Link href="/used" className="font-medium text-brand-700 hover:underline">
            Used Items
          </Link>{' '}
          page. They are sold in person without an online cart, and are not covered by the
          platform return process; the buyer must inspect the item before paying the owner.
          Food, medicine and health-care products may never be listed as used.
        </p>
      </LegalSection>

      <LegalSection title="7. Seller obligations">
        <LegalList
          items={[
            'List only genuine, legal products you are entitled to sell, with accurate descriptions, images and prices.',
            'Hold the licences and registrations your products require (for example FSSAI, GST or brand authorisation).',
            'Pack, dispatch and communicate delays honestly; keep stock and dispatch times up to date.',
            'Never list prohibited items: illegal goods, stolen property, weapons, drugs, live animals, counterfeit products, or used food, medicine and health-care products.',
            'Respond to buyer questions and honour the platform return and refund rules.',
          ]}
        />
      </LegalSection>

      <LegalSection title="8. Fees and payouts">
        <p>
          A platform commission (currently 8% by default, shown in the seller dashboard) applies
          to delivered orders. Payouts are released after delivery, net of commission, refunds
          and adjustments. Tijaaret may change commission with notice to sellers.
        </p>
      </LegalSection>

      <LegalSection title="9. Content, reviews and comments">
        <p>
          You keep ownership of the content you post, but grant Tijaaret a licence to display it
          on the marketplace and in search/social previews. Reviews come from verified buyers and
          may be moderated. Comments on used listings must stay respectful and lawful; we may
          remove content that is abusive, misleading or unlawful.
        </p>
      </LegalSection>

      <LegalSection title="10. Limitation of liability">
        <p>
          To the extent permitted by law, Tijaaret is not liable for indirect losses, or for a
          seller’s product, packaging, delay or conduct. Our total liability for any claim is
          limited to the value of the affected order. Nothing in these Terms limits rights you
          have under Indian consumer law.
        </p>
      </LegalSection>

      <LegalSection title="11. Governing law and disputes">
        <p>
          These Terms are governed by the laws of India. Courts at {company.jurisdiction} have
          exclusive jurisdiction. Where possible, raise a dispute through our support team first
          so we can help the buyer and seller resolve it.
        </p>
      </LegalSection>

      <LegalSection title="12. Contact">
        <p>
          {company.legalName}, {company.addressLine}. Email{' '}
          <a href={`mailto:${company.email}`} className="font-medium text-brand-700 hover:underline">
            {company.email}
          </a>
          , phone{' '}
          <a href={company.phoneHref} className="font-medium text-brand-700 hover:underline">
            {company.phoneDisplay}
          </a>
          . See the{' '}
          <Link href="/contact" className="font-medium text-brand-700 hover:underline">
            Contact page
          </Link>
          .
        </p>
      </LegalSection>
    </LegalPage>
  );
}

/** Tiny helper so the account paragraph reads as prose above the list. */
function LegalUser() {
  return (
    <p>
      You need an account to place an order or open a store. Buyers can browse without
      signing in.
    </p>
  );
}
