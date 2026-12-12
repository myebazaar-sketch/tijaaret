import { env, getSiteUrl } from '@/lib/env';
import { emailLogoUrl } from '@/lib/email/client';
import { formatPrice } from '@/lib/utils';

/**
 * Email templates — plain HTML strings, inline CSS only, table layout.
 *
 * Why so old-fashioned? Gmail, Outlook and Apple Mail strip <style> blocks and
 * flexbox/grid support is patchy. Tables + inline styles are the only thing
 * that renders the same everywhere.
 *
 * The logo is the same `public/logo.png` used by the header, served from the
 * site origin (an absolute URL is mandatory in email).
 */

const BRAND = '#0F7A4D';
const INK = '#1c1917';
const MUTED = '#78716c';
const BORDER = '#e7e5e4';
const PAGE_BG = '#f5f5f4';

const LOGO_WIDTH = 147;

export interface EmailItem {
  name: string;
  qty: number;
  price: number;
}

export interface OrderEmailData {
  orderId: string;
  orderNumber: string;
  storeName: string;
  buyerName: string;
  items: EmailItem[];
  total: number;
  deliveryLabel: string;
  buyerUrl: string;
  sellerUrl: string;
  tracking?: {
    courier?: string | null;
    number?: string | null;
    url?: string | null;
  };
}

export interface EmailContent {
  subject: string;
  html: string;
}

/* -------------------------------------------------------------------------- */
/*  Helpers                                                                   */
/* -------------------------------------------------------------------------- */

const HTML_ESCAPES: Record<string, string> = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
};

/** Every value that came from a human goes through this. */
function esc(value: string | number | null | undefined): string {
  return String(value ?? '').replace(/[&<>"']/g, (character) => HTML_ESCAPES[character] ?? character);
}

function firstName(fullName: string): string {
  const first = fullName.trim().split(/\s+/)[0];
  return first ? esc(first) : 'there';
}

function button(label: string, url: string): string {
  return `
    <table role="presentation" cellpadding="0" cellspacing="0" style="margin:24px 0 8px">
      <tr>
        <td style="border-radius:10px;background:${BRAND}">
          <a href="${esc(url)}"
             style="display:inline-block;padding:12px 22px;font-size:15px;font-weight:600;color:#ffffff;text-decoration:none;border-radius:10px">
            ${esc(label)}
          </a>
        </td>
      </tr>
    </table>`;
}

function itemsTable(items: EmailItem[]): string {
  const rows = items
    .map(
      (item) => `
      <tr>
        <td style="padding:6px 0;font-size:14px;color:${INK}">
          ${esc(item.name)}
          <span style="color:${MUTED}">× ${item.qty}</span>
        </td>
        <td align="right" style="padding:6px 0;font-size:14px;color:${INK};white-space:nowrap">
          ${esc(formatPrice(item.price * item.qty))}
        </td>
      </tr>`,
    )
    .join('');

  return `
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0"
           style="margin-top:16px;border-top:1px solid ${BORDER}">
      ${rows}
    </table>`;
}

function summaryRows(data: OrderEmailData): string {
  return `
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0"
           style="margin-top:8px;border-top:1px solid ${BORDER}">
      <tr>
        <td style="padding:10px 0 4px;font-size:13px;color:${MUTED}">Delivery</td>
        <td align="right" style="padding:10px 0 4px;font-size:13px;color:${INK}">
          ${esc(data.deliveryLabel)}
        </td>
      </tr>
      <tr>
        <td style="padding:4px 0 10px;font-size:16px;font-weight:700;color:${INK}">Total</td>
        <td align="right" style="padding:4px 0 10px;font-size:16px;font-weight:700;color:${INK}">
          ${esc(formatPrice(data.total))}
        </td>
      </tr>
    </table>`;
}

function trackingBox(tracking: NonNullable<OrderEmailData['tracking']>): string {
  const line = [tracking.courier, tracking.number].filter(Boolean).map(String).join(' · ');
  if (!line && !tracking.url) return '';

  return `
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0"
           style="margin-top:16px;background:#f0fdf4;border:1px solid #bbf7d0;border-radius:10px">
      <tr>
        <td style="padding:14px 16px">
          <p style="margin:0;font-size:12px;font-weight:600;letter-spacing:.04em;text-transform:uppercase;color:${BRAND}">
            Courier tracking
          </p>
          ${
            line
              ? `<p style="margin:6px 0 0;font-size:15px;color:${INK};font-family:ui-monospace,SFMono-Regular,Menlo,monospace">
                   ${esc(line)}
                 </p>`
              : ''
          }
          ${
            tracking.url
              ? `<p style="margin:10px 0 0">
                   <a href="${esc(tracking.url)}"
                      style="font-size:14px;font-weight:600;color:${BRAND};text-decoration:underline">
                     Track this parcel →
                   </a>
                 </p>`
              : ''
          }
        </td>
      </tr>
    </table>`;
}

function layout(options: {
  title: string;
  heading: string;
  intro: string;
  body?: string;
  footerNote?: string;
}): string {
  const siteUrl = getSiteUrl();
  const logoUrl = emailLogoUrl();

  return `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width,initial-scale=1">
    <title>${esc(options.title)}</title>
  </head>
  <body style="margin:0;padding:0;background:${PAGE_BG};color:${INK};
               font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${PAGE_BG}">
      <tr>
        <td align="center" style="padding:28px 12px">
          <table role="presentation" width="100%" cellpadding="0" cellspacing="0"
                 style="max-width:600px;background:#ffffff;border-radius:14px;border:1px solid ${BORDER};overflow:hidden">

            <tr>
              <td style="padding:20px 24px;border-bottom:1px solid ${BORDER}">
                <a href="${esc(siteUrl)}" style="text-decoration:none;display:inline-block">
                  <img src="${esc(logoUrl)}" alt="${esc(env.siteName)}"
                       width="${LOGO_WIDTH}" height="48"
                       style="display:block;border:0;outline:none;height:48px;width:auto">
                </a>
              </td>
            </tr>

            <tr>
              <td style="padding:24px 24px 8px">
                <h1 style="margin:0 0 12px;font-size:22px;line-height:1.3;color:${INK}">
                  ${esc(options.heading)}
                </h1>
                <p style="margin:0;font-size:15px;line-height:1.6;color:#44403c">
                  ${esc(options.intro)}
                </p>
                ${options.body ?? ''}
              </td>
            </tr>

            <tr>
              <td style="padding:0 24px 24px"></td>
            </tr>

            <tr>
              <td style="padding:16px 24px;background:#fafaf9;border-top:1px solid ${BORDER};
                         font-size:12px;line-height:1.6;color:${MUTED}">
                <p style="margin:0 0 4px">
                  ${esc(env.siteName)} — ${esc(env.siteTagline)}
                </p>
                <p style="margin:0">
                  ${esc(options.footerNote ?? `You are receiving this email because of an order on ${env.siteName}.`)}
                </p>
              </td>
            </tr>
          </table>
        </td>
      </tr>
    </table>
  </body>
</html>`;
}

/* -------------------------------------------------------------------------- */
/*  Templates                                                                 */
/* -------------------------------------------------------------------------- */

/** Buyer: "we got your order". Sent for every order the checkout creates. */
export function buyerOrderPlacedEmail(data: OrderEmailData): EmailContent {
  const count = data.items.reduce((sum, item) => sum + item.qty, 0);

  return {
    subject: `Order ${data.orderNumber} received — ${formatPrice(data.total)}`,
    html: layout({
      title: `Order ${data.orderNumber}`,
      heading: `Thanks, ${firstName(data.buyerName)}!`,
      intro:
        `We received your order ${data.orderNumber} (${count} item${count === 1 ? '' : 's'}, ` +
        `${formatPrice(data.total)}) from ${data.storeName}. ` +
        'The seller will confirm it shortly and you will get an email at every step.',
      body: `${itemsTable(data.items)}${summaryRows(data)}${button('View your order', data.buyerUrl)}`,
    }),
  };
}

/** Seller: a new order needs confirming. */
export function sellerNewOrderEmail(data: OrderEmailData): EmailContent {
  const count = data.items.reduce((sum, item) => sum + item.qty, 0);

  return {
    subject: `New order ${data.orderNumber} — ${formatPrice(data.total)}`,
    html: layout({
      title: `New order ${data.orderNumber}`,
      heading: 'You have a new order',
      intro:
        `${data.buyerName} just placed order ${data.orderNumber} — ` +
        `${count} item${count === 1 ? '' : 's'}, ${formatPrice(data.total)} to collect ` +
        `(${data.deliveryLabel}). Confirm it from your dashboard.`,
      body: `${itemsTable(data.items)}${summaryRows(data)}${button(
        'Open the order',
        data.sellerUrl,
      )}`,
      footerNote: 'You are receiving this email because you sell on the marketplace.',
    }),
  };
}

/**
 * Buyer: one of the fulfilment steps happened.
 * `shipped` includes the courier box when tracking has been saved.
 */
export function buyerOrderStatusEmail(
  data: OrderEmailData & { statusLabel: string; statusMessage: string },
): EmailContent {
  return {
    subject: `${data.statusLabel} — order ${data.orderNumber}`,
    html: layout({
      title: `${data.statusLabel} — ${data.orderNumber}`,
      heading: data.statusLabel,
      intro: data.statusMessage,
      body: `${data.tracking ? trackingBox(data.tracking) : ''}${button(
        'View your order',
        data.buyerUrl,
      )}`,
    }),
  };
}

/** Buyer: the seller added or corrected the AWB / tracking link. */
export function buyerTrackingEmail(data: OrderEmailData): EmailContent {
  return {
    subject: `Tracking details for order ${data.orderNumber}`,
    html: layout({
      title: `Tracking for ${data.orderNumber}`,
      heading: 'Your parcel has tracking details',
      intro: `${data.storeName} added courier details for order ${data.orderNumber}. You can follow the parcel from your order page.`,
      body: `${data.tracking ? trackingBox(data.tracking) : ''}${button(
        'View your order',
        data.buyerUrl,
      )}`,
    }),
  };
}
