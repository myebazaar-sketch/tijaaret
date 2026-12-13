/**
 * Deterministic SEO autofill for the seller product form.
 *
 * Everything is generated locally from the title (plus category, weight and
 * store context) — no external SEO plugin, AI service or keyword API is
 * needed, so it costs nothing, works offline and never leaks drafts.
 *
 * The output follows the same rules the SEO score card checks:
 *   - one focus keyword, also present in the URL and title;
 *   - a title within 60 characters;
 *   - a description within 120–160 characters;
 *   - 3–5 related search tags.
 */

export interface SeoAutofillInput {
  /** The listing title the seller typed. */
  name: string;
  /** e.g. "12 ml" / "500 g" from the category specifications. */
  weight?: string;
  /** First line of the seller's own copy, when they wrote one. */
  shortDescription?: string;
  categoryName?: string;
  storeName?: string;
  /** Local city — adds a location signal to the description. */
  city?: string;
  /** Used items use pre-owned wording instead of "Buy ... COD". */
  used?: boolean;
  siteName?: string;
}

/** Words that add no search value when picked from a title. */
const STOP_WORDS = new Set([
  'a',
  'an',
  'and',
  'the',
  'with',
  'for',
  'of',
  'in',
  'on',
  'to',
  'by',
  'from',
  'brand',
  'new',
  'original',
  'best',
  'premium',
  'quality',
  'heavy',
  'duty',
  'super',
  'pure',
  'fresh',
]);

/** Case/spacing-insensitive comparison key ("12 ml" === "12ml"). */
function compact(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9]/g, '');
}

/** Trim at a word boundary so nothing is cut mid-word. */
export function clampAtWord(input: string, max: number): string {
  const text = input.replace(/\s+/g, ' ').trim();
  if (text.length <= max) return text;
  const cut = text.slice(0, max);
  const lastSpace = cut.lastIndexOf(' ');
  return (lastSpace > max * 0.55 ? cut.slice(0, lastSpace) : cut).replace(/[\s,;:-]+$/, '');
}

/** Capitalise a fragment and end it with a full stop. */
function sentence(fragment: string): string {
  const text = fragment.replace(/\s+/g, ' ').trim().replace(/[.\s]+$/, '');
  if (!text) return '';
  return `${text.charAt(0).toUpperCase()}${text.slice(1)}.`;
}

function uniqueList(values: string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const value of values) {
    const clean = value.replace(/\s+/g, ' ').trim();
    const key = clean.toLowerCase();
    if (!clean || seen.has(key)) continue;
    seen.add(key);
    out.push(clean);
  }
  return out;
}

/**
 * The one phrase the listing should rank for: the title, plus the size when
 * the title does not already mention it. Lowercase, because that is how
 * buyers type and how the score compares it.
 */
export function buildFocusKeyword({ name, weight }: SeoAutofillInput): string {
  const title = name.replace(/\s+/g, ' ').trim();
  if (!title) return '';

  let keyword = title.toLowerCase();
  const size = (weight ?? '').trim().toLowerCase();
  if (size && !compact(keyword).includes(compact(size))) {
    keyword = `${keyword} ${size}`;
  }

  // Drop repeated spaces/punctuation but keep the natural word order.
  keyword = keyword.replace(/\s+/g, ' ').replace(/[,;:]+/g, ' ').trim();

  return clampAtWord(keyword, 80);
}

/**
 * Google title, ≤60 characters. Falls back step by step:
 *   "Name - Size | Store on Tijaaret" -> "Name - Size | Store" -> "Name - Size" -> "Name"
 */
export function buildSeoTitle({
  name,
  weight,
  storeName,
  siteName = 'Tijaaret',
}: SeoAutofillInput): string {
  const title = name.replace(/\s+/g, ' ').trim();
  if (!title) return '';

  const withSize = `${title}${weight?.trim() ? ` - ${weight.trim()}` : ''}`;
  const store = storeName?.trim();

  const candidates = [
    store ? `${withSize} | ${store} on ${siteName}` : '',
    store ? `${withSize} | ${store}` : '',
    withSize,
    title,
  ];

  for (const candidate of candidates) {
    if (candidate && candidate.length <= 60) return candidate;
  }

  return clampAtWord(title, 60);
}

/**
 * Meta description, 120–160 characters. The focus keyword opens the sentence,
 * then the seller's own line, then trust/CTA copy — padded only when needed.
 */
export function buildSeoDescription({
  name,
  shortDescription,
  categoryName,
  storeName,
  city,
  used = false,
  siteName = 'Tijaaret',
}: SeoAutofillInput): string {
  const title = name.replace(/\s+/g, ' ').trim();
  if (!title) return '';

  const place = city?.trim();
  const store = storeName?.trim() || siteName;
  const short = sentence(shortDescription ?? '');
  const category = categoryName?.trim();

  const intro = used
    ? `Pre-owned ${title}${place ? ` in ${place}` : ''} for sale on ${siteName}.`
    : `Buy ${title}${place ? ` in ${place}` : ''} online at ${store} on ${siteName}.`;

  const callToAction = used
    ? 'Inspect the item, meet the seller and pay in person.'
    : `COD available with secure checkout. ${category ? `${category} delivered to your door.` : 'Fast doorstep delivery.'}`;

  const parts = [intro, short, callToAction];
  let text = uniqueList(parts).filter(Boolean).join(' ');

  // Keep the snippet in the 120–160 band the SEO score rewards.
  if (text.length < 120) {
    text += used
      ? ' Message the owner through the listing comments if you have a question.'
      : ` Shop from verified independent sellers on ${siteName}. Niyat Saaf, Deal Laajawab.`;
  }

  return clampAtWord(text, 160);
}

/**
 * 3–5 related searches, each ≤40 characters, derived from the title.
 * These render as the "Related searches" chips on the product page.
 */
export function buildSeoTags({
  name,
  weight,
  categoryName,
  used = false,
}: SeoAutofillInput): string[] {
  const title = name.replace(/\s+/g, ' ').trim().toLowerCase();
  if (!title) return [];

  const size = (weight ?? '').trim().toLowerCase();
  const withSize = size && !compact(title).includes(compact(size)) ? `${title} ${size}` : '';
  const category = categoryName?.trim().toLowerCase() ?? '';

  const candidates = uniqueList([
    withSize,
    category,
    used ? `used ${category || title}` : `buy ${title}`,
    used ? 'second hand' : `${title} online`,
    used ? `second hand ${category}` : `${title} price`,
    `${title} ${used ? 'local pickup' : 'cod'}`,
  ]);

  return candidates.filter((tag) => tag.length <= 40).slice(0, 5);
}

/** True when the title still contains at least one meaningful word. */
export function hasMeaningfulTitle(name: string): boolean {
  return name
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .some((word) => word.length > 1 && !STOP_WORDS.has(word));
}
