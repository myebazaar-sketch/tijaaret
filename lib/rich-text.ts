/**
 * Rich-text helpers for product descriptions.
 *
 * SELLER INPUT IS HTML, SO IT MUST NEVER BE RENDERED RAW. Every HTML string is
 * passed through `sanitizeProductHtml()` before it is stored and again before
 * it is rendered on the public product page.
 *
 * Server-only (uses `sanitize-html`) — never import this from a Client
 * Component.
 */

import sanitizeHtml from 'sanitize-html';

const ALLOWED_TAGS = [
  'p',
  'br',
  'strong',
  'b',
  'em',
  'i',
  'u',
  's',
  'ul',
  'ol',
  'li',
  'h2',
  'h3',
  'a',
];

export function sanitizeProductHtml(html: string): string {
  return sanitizeHtml(html, {
    allowedTags: ALLOWED_TAGS,
    allowedAttributes: {
      a: ['href', 'title', 'target', 'rel'],
    },
    allowedSchemes: ['http', 'https', 'mailto'],
    transformTags: {
      // Seller links open in a new tab and never pass SEO equity.
      a: (tagName, attribs) => ({
        tagName,
        attribs: {
          ...attribs,
          target: '_blank',
          rel: 'noopener noreferrer nofollow',
        },
      }),
    },
  }).trim();
}

export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/** Plain text, used for word counts, meta fallbacks and JSON-LD. */
export function plainTextFromHtml(html: string | null | undefined): string {
  return (html ?? '')
    .replace(/<br\s*\/?>/gi, ' ')
    .replace(/<\/(p|li|h2|h3|ul|ol)>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Accepts either rich HTML from the editor or a legacy plain-text description
 * and returns safe HTML for rendering.
 */
export function descriptionToHtml(input: string | null | undefined): string {
  const value = (input ?? '').trim();
  if (!value) return '';

  const looksLikeHtml = /<\/?[a-z][^>]*>/i.test(value);
  if (looksLikeHtml) return sanitizeProductHtml(value);

  return value
    .split(/\n{2,}/)
    .map((block) => `<p>${escapeHtml(block).replace(/\n/g, '<br />')}</p>`)
    .join('');
}

/**
 * Bolds the first occurrence of the focus keyword inside the first paragraph so
 * the seller's target phrase is visually reinforced without rewriting content.
 */
export function boldFirstKeywordInHtml(html: string, keyword: string | null | undefined): string {
  const phrase = (keyword ?? '').trim();
  if (!phrase || !html) return html;

  const paragraph = html.match(/<p\b[^>]*>[\s\S]*?<\/p>/i);
  if (!paragraph) return html;

  const alreadyBold = new RegExp(
    `<strong>\\s*${phrase.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s*</strong>`,
    'i',
  );
  if (alreadyBold.test(paragraph[0])) return html;

  const phrasePattern = new RegExp(phrase.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
  const bolded = paragraph[0].replace(phrasePattern, (match) => `<strong>${match}</strong>`);

  return html.replace(paragraph[0], bolded);
}
