'use client';

/**
 * Product SEO controls: focus keyword, Google title/description preview, tags
 * and the editable URL slug.
 *
 * Suggestions are generated deterministically from the product name, category
 * and weight — no external/AI service involved.
 */

import { useState } from 'react';
import { buildFocusKeyword, buildSeoTitle } from '@/lib/seo-autofill';

interface ProductSeoSectionProps {
  name: string;
  categoryName: string;
  storeName: string;
  /** e.g. "12ml" from the category attributes, when known. */
  weight: string;
  slug: string;
  onSlugChange: (slug: string) => void;
  slugError?: string;
  /** True while the duplicate-slug check is in flight. */
  slugChecking?: boolean;
  /** Second-hand listings suggest different search phrasing. */
  isUsed?: boolean;
  /** Rebuild keyword, title, description and tags from the current title. */
  onAutofillFromTitle?: () => void;
  focusKeyword: string;
  onFocusKeywordChange: (value: string) => void;
  seoTitle: string;
  onSeoTitleChange: (value: string) => void;
  seoDescription: string;
  onSeoDescriptionChange: (value: string) => void;
  tags: string[];
  onTagsChange: (tags: string[]) => void;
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

export function buildKeywordSuggestions(
  name: string,
  categoryName: string,
  weight: string,
  used = false,
): string[] {
  const base = buildFocusKeyword({ name, weight });
  if (!base) return [];

  const category = categoryName.trim().toLowerCase();

  return uniqueList([
    base,
    category && !base.includes(category) ? `${base} ${category}` : '',
    used ? `${base} second hand` : `buy ${base}`,
    used ? `used ${base}` : `${base} online`,
    `${base} price`,
  ]).slice(0, 5);
}

export function ProductSeoSection({
  name,
  categoryName,
  storeName,
  weight,
  slug,
  onSlugChange,
  slugError,
  slugChecking = false,
  isUsed = false,
  onAutofillFromTitle,
  focusKeyword,
  onFocusKeywordChange,
  seoTitle,
  onSeoTitleChange,
  seoDescription,
  onSeoDescriptionChange,
  tags,
  onTagsChange,
}: ProductSeoSectionProps) {
  const [tagDraft, setTagDraft] = useState('');
  const [suggestions, setSuggestions] = useState<string[]>([]);

  const titleLength = seoTitle.length;
  const descriptionLength = seoDescription.length;
  const domainPath = `tijaaret.com › product › ${slug || 'your-product'}`;
  const previewTitle =
    seoTitle.trim() ||
    buildSeoTitle({ name, weight, storeName }) ||
    'Product title';
  const previewDescription =
    seoDescription.trim() ||
    'Your Google snippet will appear here as you write the SEO description.';

  function addTag(raw: string) {
    const value = raw.replace(/\s+/g, ' ').replace(/,$/, '').trim();
    if (!value) return;
    if (tags.length >= 5) return;
    if (tags.some((tag) => tag.toLowerCase() === value.toLowerCase())) {
      setTagDraft('');
      return;
    }
    onTagsChange([...tags, value.slice(0, 40)]);
    setTagDraft('');
  }

  function removeTag(index: number) {
    onTagsChange(tags.filter((_, i) => i !== index));
  }

  return (
    <section className="card border-2 border-brand-500 p-6">
      <div className="flex flex-wrap items-center gap-2">
        <h2 className="text-base font-bold text-ink">SEO – Google Mein Kaise Dikhega</h2>
        <span className="badge bg-brand-50 text-brand-800">Search visibility</span>
        {onAutofillFromTitle && (
          <button
            type="button"
            onClick={onAutofillFromTitle}
            disabled={!name.trim()}
            className="btn-secondary ml-auto !py-1.5 !text-xs"
            title="Rebuild the keyword, title, description and tags from the listing title"
          >
            ⚡ Auto-fill from title
          </button>
        )}
      </div>
      <p className="mt-1 text-xs text-ink-mute">
        {isUsed
          ? 'Used items rank on the item name plus the city. These fields fill themselves from the title — edit any field and it stops changing. One listing = one main keyword.'
          : 'Tell Google exactly what this product is. One product = one main keyword. Everything below auto-fills from the title until you edit it.'}
      </p>

      <div className="mt-5 space-y-5">
        {/* --------------------------- Focus keyword -------------------------- */}
        <div>
          <label htmlFor="focusKeyword" className="label">
            Focus keyword
          </label>
          <div className="flex flex-wrap gap-2">
            <input
              id="focusKeyword"
              value={focusKeyword}
              onChange={(event) => onFocusKeywordChange(event.target.value)}
              className="input flex-1"
              placeholder="e.g. oud attar 12ml, yellow chilli powder 100g"
              maxLength={80}
            />
            <button
              type="button"
              onClick={() => setSuggestions(buildKeywordSuggestions(name, categoryName, weight, isUsed))}
              className="btn-secondary !py-2 !text-xs"
            >
              Suggest Keywords
            </button>
          </div>
          <p className="mt-1 text-xs text-ink-mute">
            1 product = 1 main keyword. Jo buyer Google pe search karega.
          </p>

          {suggestions.length > 0 && (
            <div className="mt-2 flex flex-wrap gap-2">
              {suggestions.map((suggestion) => (
                <button
                  key={suggestion}
                  type="button"
                  onClick={() => {
                    onFocusKeywordChange(suggestion);
                    setSuggestions([]);
                  }}
                  className="rounded-full border border-brand-200 bg-brand-50 px-2.5 py-1 text-xs font-medium text-brand-800 hover:bg-brand-100"
                >
                  {suggestion}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* ----------------------------- SEO title --------------------------- */}
        <div>
          <div className="flex items-end justify-between gap-3">
            <label htmlFor="seoTitle" className="label">
              SEO title
            </label>
            <span
              className={`text-xs ${titleLength > 60 ? 'font-semibold text-red-600' : 'text-ink-mute'}`}
            >
              {titleLength}/60
            </span>
          </div>
          <input
            id="seoTitle"
            value={seoTitle}
            onChange={(event) => onSeoTitleChange(event.target.value)}
            className="input"
            maxLength={60}
            placeholder="Oud Attar 12ml - Long Lasting | Al Saba on Tijaaret"
          />
          <p className="mt-1 text-xs text-ink-mute">
            Auto-filled from the product name. Edit it if you want a sharper angle.
          </p>
        </div>

        {/* -------------------------- Google preview -------------------------- */}
        <div className="rounded-lg border border-stone-200 bg-stone-50 p-3">
          <p className="text-[11px] font-semibold uppercase tracking-wide text-ink-mute">
            Google preview
          </p>
          <div className="mt-2 rounded-md bg-white p-3">
            <p className="line-clamp-1 text-[17px] leading-snug text-[#1a0dab]">{previewTitle}</p>
            <p className="mt-0.5 line-clamp-1 text-xs text-[#006621]">{domainPath}</p>
            <p className="mt-1 line-clamp-2 text-sm leading-snug text-[#4d5156]">
              {previewDescription}
            </p>
          </div>
        </div>

        {/* ------------------------- SEO description ------------------------- */}
        <div>
          <div className="flex items-end justify-between gap-3">
            <label htmlFor="seoDescription" className="label">
              SEO description
            </label>
            <span
              className={`text-xs ${
                descriptionLength > 160 ? 'font-semibold text-red-600' : 'text-ink-mute'
              }`}
            >
              {descriptionLength}/160
            </span>
          </div>
          <textarea
            id="seoDescription"
            value={seoDescription}
            onChange={(event) => onSeoDescriptionChange(event.target.value)}
            rows={3}
            className="input resize-y"
            maxLength={160}
            placeholder="Buy Oud Attar 12ml from Al Saba on Tijaaret. Long lasting Arabic attar. COD Available. Niyat Saaf, Deal Laajawab."
          />
          <p className="mt-1 text-xs text-ink-mute">
            Aim for 120–160 characters. This is the grey text under your title in Google.
          </p>
        </div>

        {/* ------------------------------- Tags ------------------------------ */}
        <div>
          <div className="flex items-end justify-between gap-3">
            <label htmlFor="tags" className="label">
              Tags / other keywords
            </label>
            <span className="text-xs text-ink-mute">{tags.length}/5</span>
          </div>
          <input
            id="tags"
            value={tagDraft}
            onChange={(event) => setTagDraft(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter' || event.key === ',') {
                event.preventDefault();
                addTag(tagDraft);
              }
            }}
            onBlur={() => addTag(tagDraft)}
            className="input"
            placeholder="attar for men, arabic attar, long lasting attar"
            maxLength={40}
            disabled={tags.length >= 5}
          />
          <p className="mt-1 text-xs text-ink-mute">
            Press Enter or comma to add. Up to 5 tags, shown as “Related Searches”.
          </p>

          {tags.length > 0 && (
            <div className="mt-2 flex flex-wrap gap-2">
              {tags.map((tag, index) => (
                <span
                  key={tag}
                  className="inline-flex items-center gap-1 rounded-full bg-brand-50 px-2.5 py-1 text-xs font-medium text-brand-800"
                >
                  {tag}
                  <button
                    type="button"
                    onClick={() => removeTag(index)}
                    aria-label={`Remove tag ${tag}`}
                    className="grid h-4 w-4 place-items-center rounded-full text-brand-700 hover:bg-brand-100"
                  >
                    ✕
                  </button>
                </span>
              ))}
            </div>
          )}
        </div>

        {/* ------------------------------- Slug ------------------------------ */}
        <div>
          <label htmlFor="slug" className="label">
            Product URL slug
          </label>
          <div className="flex items-center gap-2">
            <span className="shrink-0 text-xs text-ink-mute">tijaaret.com/product/</span>
            <input
              id="slug"
              value={slug}
              onChange={(event) => {
                const next = event.target.value
                  .toLowerCase()
                  .replace(/\s+/g, '-')
                  .replace(/[^a-z0-9-]/g, '')
                  .replace(/-+/g, '-');
                onSlugChange(next);
              }}
              className={`input flex-1 ${slugError ? 'border-red-500' : ''}`}
              placeholder="oud-attar-12ml"
              maxLength={120}
            />
          </div>
          {slugError ? (
            <p className="mt-1 text-xs text-red-600" role="alert">
              {slugError}
            </p>
          ) : slugChecking ? (
            <p className="mt-1 text-xs text-ink-mute">Checking availability…</p>
          ) : (
            <p className="mt-1 text-xs text-ink-mute">
              Your URL will be: <span className="font-mono">tijaaret.com/product/{slug || 'your-product'}</span>
            </p>
          )}
          <p className="mt-1 text-xs text-ink-mute">
            Lowercase letters, numbers and hyphens only. Changing it on a live product creates a
            new URL.
          </p>
        </div>
      </div>
    </section>
  );
}
