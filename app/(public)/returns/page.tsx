import type { Metadata } from 'next';
import Link from 'next/link';
import { buildMetadata } from '@/lib/seo';
import { company } from '@/lib/company';
import { LegalList, LegalPage, LegalSection } from '@/components/legal/LegalPage';

export const metadata: Metadata = buildMetadata({
  title: 'Returns & Refunds Policy',
  description:
    'Return an item within 3 days of delivery on Tijaaret. Eligibility, how to request a return, refund timelines, and rules for used items.',
  path: '/returns',
});

export default function ReturnsPage() {
  return (
    <LegalPage
      eyebrow="Policies"
      title="Returns & Refunds"
      description={`You can request a return within ${company.returnWindowDays} days of delivery if the item is eligible. Here is exactly how it works.`}
    >
      <LegalSection title={`1. The ${company.returnWindowDays}-day window`}>
        <p>
          Raise a return request within <strong>{company.returnWindowDays} days</strong> of delivery
          (or of the pickup, for local orders). Requests after that window may not be accepted.
          The item must be unused, in its original condition and packaging, with tags, manuals and
          accessories included.
        </p>
      </LegalSection>

      <LegalSection title="2. What can be returned">
        <LegalList
          items={[
            'The item is damaged, defective or not working as described.',
            'You received the wrong item, size or colour.',
            'The item is materially different from the listing description or photos.',
            'The item is unused and resalable, in its original packaging, and you changed your mind — subject to the exclusions below.',
          ]}
        />
      </LegalSection>

      <LegalSection title="3. What cannot be returned">
        <LegalList
          items={[
            'Used items sold through the Used Items page — these are inspected and paid for in person, directly between buyer and seller.',
            'Perishable or opened food, opened beauty/personal-care products and hygiene items.',
            'Customised, personalised or made-to-order products.',
            'Items damaged after delivery, or missing parts because of use.',
            'Products marked “non-returnable” on the listing page.',
          ]}
        />
      </LegalSection>

      <LegalSection title="4. How to request a return">
        <LegalList
          items={[
            `Email ${company.email} or WhatsApp ${company.phoneDisplay} within the ${company.returnWindowDays}-day window.`,
            'Include your order ID, the item name and clear photos or a short video showing the issue.',
            'We will confirm eligibility within 48 working hours and arrange a pickup or tell you where to send the item.',
            'Pack the item securely with everything that came with it, including free gifts and invoices.',
          ]}
        />
        <p>
          Keep the courier label and proof of hand-over until your refund is complete. Do not send
          cash-on-delivery parcels — they cannot be accepted.
        </p>
      </LegalSection>

      <LegalSection title="5. Refunds">
        <LegalList
          items={[
            'Once the returned item is received and inspected, we approve or reject the refund and tell you why.',
            'Approved refunds are issued within 5–7 working days to the original payment method.',
            'For Cash on Delivery orders, refunds are sent by UPI or bank transfer using the details you provide.',
            'Shipping charges are refunded when the return is due to our or the seller’s error (damaged, wrong or not-as-described item). For change-of-mind returns, the original shipping charge is not refunded.',
          ]}
        />
      </LegalSection>

      <LegalSection title="6. Replacements and exchanges">
        <p>
          Where stock allows, you can choose a replacement instead of a refund for a damaged,
          defective or wrong item. Exchanges for a different size or colour depend on the seller’s
          stock and are treated as a new order after the return is approved.
        </p>
      </LegalSection>

      <LegalSection title="7. Cancellations">
        <p>
          You can cancel an order before the seller marks it packed or shipped. After dispatch,
          please use the return process. If a seller cancels because an item is unavailable, any
          amount paid is refunded in full.
        </p>
      </LegalSection>

      <LegalSection title="8. Damaged in transit">
        <p>
          Report transit damage within 48 hours of delivery with photos of the parcel and item.
          Keep the packaging until the claim is closed. We will coordinate with the seller on a
          replacement or refund.
        </p>
      </LegalSection>

      <LegalSection title="9. Used items are different">
        <p>
          Listings on the{' '}
          <Link href="/used" className="font-medium text-brand-700 hover:underline">
            Used Items
          </Link>{' '}
          page have no online checkout and no platform return process. Inspect the item, test it
          and agree the price before paying the owner. Tijaaret can help mediate but is not the
          seller of those goods.
        </p>
      </LegalSection>

      <LegalSection title="10. Questions">
        <p>
          {company.legalName}, {company.addressLine}. Email{' '}
          <a href={`mailto:${company.email}`} className="font-medium text-brand-700 hover:underline">
            {company.email}
          </a>{' '}
          or call {company.phoneDisplay} ({company.supportHours}). See also{' '}
          <Link href="/shipping" className="font-medium text-brand-700 hover:underline">
            Shipping
          </Link>{' '}
          and{' '}
          <Link href="/terms" className="font-medium text-brand-700 hover:underline">
            Terms
          </Link>
          .
        </p>
      </LegalSection>
    </LegalPage>
  );
}
