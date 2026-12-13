import type { Metadata } from 'next';
import Link from 'next/link';
import { buildMetadata } from '@/lib/seo';
import { company } from '@/lib/company';
import { LegalList, LegalPage, LegalSection } from '@/components/legal/LegalPage';

export const metadata: Metadata = buildMetadata({
  title: 'Shipping Policy',
  description:
    'How Tijaaret delivers your order: seller-fulfilled shipping, dispatch times, delivery estimates, charges, COD and local pickup.',
  path: '/shipping',
});

export default function ShippingPage() {
  return (
    <LegalPage
      eyebrow="Policies"
      title="Shipping Policy"
      description="Every store ships its own orders. Here is what to expect for dispatch, delivery time, charges and local pickup."
    >
      <LegalSection title="1. Seller-fulfilled delivery">
        <p>
          Tijaaret is a marketplace: the seller who owns the product packs and dispatches it (or
          delivers it locally). A cart with items from more than one store becomes separate
          shipments, each with its own tracking.
        </p>
      </LegalSection>

      <LegalSection title="2. Dispatch time">
        <LegalList
          items={[
            'The product page shows the seller’s declared preparation time, for example “Ready in 3 days” or “Same-day dispatch”.',
            'When the seller has not declared a time, treat dispatch as within 1–2 working days.',
            'Orders placed on Sundays or public holidays are processed on the next working day.',
            'If a seller cannot dispatch on time, we will inform you and you may cancel for a full refund.',
          ]}
        />
      </LegalSection>

      <LegalSection title="3. Delivery estimates">
        <LegalList
          items={[
            'Standard courier delivery in India usually arrives 3–7 working days after dispatch.',
            'Remote pin codes and adverse weather may take longer.',
            'Local delivery inside the seller’s city is arranged by the seller, usually within 1–3 days.',
            'Tracking details appear on your order page once the seller adds them.',
            'We currently deliver only within India.',
          ]}
        />
      </LegalSection>

      <LegalSection title="4. Shipping charges">
        <p>
          The delivery charge is shown on every product page and again at checkout, before you
          pay. A charge of ₹0 means free delivery for that listing. Charges are set by the seller
          and are charged once per product line, not per unit. Cash on Delivery is available only
          for eligible pin codes and order values.
        </p>
      </LegalSection>

      <LegalSection title="5. Local pickup and used items">
        <p>
          Some listings are pickup-only or local-delivery only. For used items there is no online
          checkout at all: the buyer contacts the owner, inspects the item and pays in person. The
          seller’s exact pickup address and phone are shared through the listing after sign-in —
          never printed in public page HTML.
        </p>
      </LegalSection>

      <LegalSection title="6. Delivery problems">
        <LegalList
          items={[
            'Wrong or incomplete address: contact support immediately; once dispatched, a re-delivery charge may apply.',
            'Parcel marked delivered but not received: tell us within 48 hours so we can raise a courier investigation.',
            'Damaged parcel: take photos before and after opening, keep the packaging, and report within 48 hours.',
            'Two delivery attempts are usually made; an unclaimed parcel may be returned to the seller and refunded minus shipping.',
          ]}
        />
        <p>
          For damage or loss, see the{' '}
          <Link href="/returns" className="font-medium text-brand-700 hover:underline">
            Returns &amp; Refunds Policy
          </Link>
          .
        </p>
      </LegalSection>

      <LegalSection title="7. Contact">
        <p>
          {company.legalName}, {company.addressLine}. Email{' '}
          <a href={`mailto:${company.email}`} className="font-medium text-brand-700 hover:underline">
            {company.email}
          </a>{' '}
          or call {company.phoneDisplay} ({company.supportHours}).
        </p>
      </LegalSection>
    </LegalPage>
  );
}
