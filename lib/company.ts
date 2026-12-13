/**
 * Business / legal details shown on the contact page, policy pages and footer.
 *
 * These are public facts (not secrets). Override the contact email and social
 * URLs with NEXT_PUBLIC_* variables when they change, without touching code.
 */

import { env } from './env';

const rawPhone = (process.env.NEXT_PUBLIC_CONTACT_PHONE || '+918796509342').replace(/[^\d+]/g, '');

export const company = {
  /** Registered business that operates the marketplace. */
  legalName: 'Jumpo Ent.',
  brandName: 'Tijaaret',

  address: {
    line1: 'B 126, Sushant Lok Vyapar Kendra',
    line2: 'Sector 43',
    city: 'Gurgaon',
    state: 'Haryana',
    pincode: '122002',
    country: 'India',
  },
  addressLine:
    'B 126, Sushant Lok Vyapar Kendra, Sector 43, Gurgaon, Haryana 122002, India',

  phoneDisplay: '+91 87965 09342',
  phoneHref: `tel:${rawPhone}`,

  email: env.contactEmail,

  supportHours: 'Monday–Saturday, 10:00 am – 7:00 pm IST',

  /** Buyer-facing return window. Keep in sync with the Returns page. */
  returnWindowDays: 3,

  /** Courts that hear disputes. */
  jurisdiction: 'Gurugram, Haryana, India',

  /** Date printed at the top of every policy page. */
  legalUpdated: '13 December 2026',

  social: {
    instagram:
      process.env.NEXT_PUBLIC_INSTAGRAM_URL || 'https://www.instagram.com/',
    facebook: process.env.NEXT_PUBLIC_FACEBOOK_URL || 'https://www.facebook.com/',
  },
} as const;
