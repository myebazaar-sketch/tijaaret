/**
 * Seller-facing SEO score (0-100).
 *
 * Framework-free and client-safe so the product form can update it live while
 * the seller types. It is guidance, not a ranking guarantee.
 */

export interface SeoScoreInput {
  focusKeyword: string;
  seoTitle: string;
  seoDescription: string;
  slug: string;
  /** Description HTML from the rich-text editor. */
  descriptionHtml: string;
}

export interface SeoScoreCheck {
  label: string;
  earned: number;
  max: number;
}

export interface SeoScoreResult {
  score: number;
  label: 'Excellent' | 'Good' | 'Needs work';
  hint: string;
  checks: SeoScoreCheck[];
}

export function wordCountFromHtml(html: string): number {
  const text = (html ?? '')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/\s+/g, ' ')
    .trim();
  return text ? text.split(' ').length : 0;
}

function keywordSlug(keyword: string): string {
  return keyword
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s-]/g, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-');
}

/** "oud attar 12ml" and "Oud Attar - 12 ml" compare equal. */
function compact(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9]/g, '');
}

export function calculateSeoScore(input: SeoScoreInput): SeoScoreResult {
  const keyword = input.focusKeyword.trim();
  const title = input.seoTitle.trim();
  const description = input.seoDescription.trim();
  const slug = input.slug.trim();
  const words = wordCountFromHtml(input.descriptionHtml);

  const compactKeyword = compact(keyword);
  const slugKeyword = keywordSlug(keyword).replace(/-/g, '');

  const checks: SeoScoreCheck[] = [
    {
      label: 'Focus keyword added',
      earned: keyword ? 20 : 0,
      max: 20,
    },
    {
      label: 'SEO title contains the keyword',
      earned: compactKeyword && compact(title).includes(compactKeyword) ? 20 : 0,
      max: 20,
    },
    {
      label: 'SEO description is 120–160 characters',
      earned: description.length >= 120 && description.length <= 160 ? 20 : 0,
      max: 20,
    },
    {
      label: 'Product URL contains the keyword',
      earned: slugKeyword && slug.replace(/-/g, '').includes(slugKeyword) ? 20 : 0,
      max: 20,
    },
    {
      label: 'Description has 200+ words',
      earned: words > 200 ? 20 : 0,
      max: 20,
    },
  ];

  const score = checks.reduce((sum, check) => sum + check.earned, 0);

  let label: SeoScoreResult['label'] = 'Needs work';
  if (score >= 80) label = 'Excellent';
  else if (score >= 50) label = 'Good';

  let hint = 'Looks strong — ready for Google.';
  if (!keyword) hint = 'Add Focus Keyword to improve.';
  else if (score < 50) hint = 'Add your keyword to the title, description and URL.';
  else if (score < 80) hint = 'Write 200+ words of description to strengthen this page.';

  return { score, label, hint, checks };
}
