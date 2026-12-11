'use client';

/** SEO controls for blog posts: keyword, Google preview, tags and URL slug. */

import { useState } from 'react';

interface BlogSeoSectionProps {
  title: string;
  slug: string;
  onSlugChange: (slug: string) => void;
  slugError?: string;
  slugChecking?: boolean;
  focusKeyword: string;
  onFocusKeywordChange: (value: string) => void;
  seoTitle: string;
  onSeoTitleChange: (value: string) => void;
  seoDescription: string;
  onSeoDescriptionChange: (value: string) => void;
  tags: string[];
  onTagsChange: (tags: string[]) => void;
}

function suggestionsFor(title: string): string[] {
  const base = title.toLowerCase().replace(/\s+/g, ' ').trim();
  if (!base) return [];
  return [
    base,
    `${base} guide`,
    `${base} tips`,
    `how to ${base}`,
    `${base} india`,
  ].filter((value, index, array) => array.indexOf(value) === index).slice(0, 5);
}

export function BlogSeoSection({
  title,
  slug,
  onSlugChange,
  slugError,
  slugChecking = false,
  focusKeyword,
  onFocusKeywordChange,
  seoTitle,
  onSeoTitleChange,
  seoDescription,
  onSeoDescriptionChange,
  tags,
  onTagsChange,
}: BlogSeoSectionProps) {
  const [tagDraft, setTagDraft] = useState('');
  const [suggestions, setSuggestions] = useState<string[]>([]);

  const previewTitle =
    seoTitle.trim() || (title.trim() ? `${title.trim()} | Tijaaret.com` : 'Post title');
  const previewDescription =
    seoDescription.trim() ||
    'Your Google snippet will appear here as you write the SEO description.';

  function addTag(raw: string) {
    const value = raw.replace(/\s+/g, ' ').replace(/,$/, '').trim();
    if (!value || tags.length >= 5) {
      setTagDraft('');
      return;
    }
    if (tags.some((tag) => tag.toLowerCase() === value.toLowerCase())) {
      setTagDraft('');
      return;
    }
    onTagsChange([...tags, value.slice(0, 40)]);
    setTagDraft('');
  }

  return (
    <section className="card border-2 border-brand-500 p-6">
      <h2 className="text-base font-bold text-ink">SEO – Google Mein Kaise Dikhega</h2>
      <p className="mt-1 text-xs text-ink-mute">
        One post = one main keyword. These fields control your Google title and snippet.
      </p>

      <div className="mt-5 space-y-5">
        <div>
          <label htmlFor="blogFocusKeyword" className="label">
            Focus keyword
          </label>
          <div className="flex flex-wrap gap-2">
            <input
              id="blogFocusKeyword"
              value={focusKeyword}
              onChange={(event) => onFocusKeywordChange(event.target.value)}
              className="input flex-1"
              placeholder="e.g. how to choose oud attar"
              maxLength={80}
            />
            <button
              type="button"
              onClick={() => setSuggestions(suggestionsFor(title))}
              className="btn-secondary !py-2 !text-xs"
            >
              Suggest Keywords
            </button>
          </div>
          <p className="mt-1 text-xs text-ink-mute">
            Jo buyer Google pe search karega — use this phrase naturally in the post.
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

        <div>
          <div className="flex items-end justify-between gap-3">
            <label htmlFor="blogSeoTitle" className="label">
              SEO title
            </label>
            <span
              className={`text-xs ${
                seoTitle.length > 60 ? 'font-semibold text-red-600' : 'text-ink-mute'
              }`}
            >
              {seoTitle.length}/60
            </span>
          </div>
          <input
            id="blogSeoTitle"
            value={seoTitle}
            onChange={(event) => onSeoTitleChange(event.target.value)}
            className="input"
            maxLength={60}
            placeholder="How to Choose Oud Attar | Tijaaret Blog"
          />
        </div>

        <div className="rounded-lg border border-stone-200 bg-stone-50 p-3">
          <p className="text-[11px] font-semibold uppercase tracking-wide text-ink-mute">
            Google preview
          </p>
          <div className="mt-2 rounded-md bg-white p-3">
            <p className="line-clamp-1 text-[17px] leading-snug text-[#1a0dab]">{previewTitle}</p>
            <p className="mt-0.5 line-clamp-1 text-xs text-[#006621]">
              tijaaret.com › blog › {slug || 'your-post'}
            </p>
            <p className="mt-1 line-clamp-2 text-sm leading-snug text-[#4d5156]">
              {previewDescription}
            </p>
          </div>
        </div>

        <div>
          <div className="flex items-end justify-between gap-3">
            <label htmlFor="blogSeoDescription" className="label">
              SEO description
            </label>
            <span
              className={`text-xs ${
                seoDescription.length > 160 ? 'font-semibold text-red-600' : 'text-ink-mute'
              }`}
            >
              {seoDescription.length}/160
            </span>
          </div>
          <textarea
            id="blogSeoDescription"
            value={seoDescription}
            onChange={(event) => onSeoDescriptionChange(event.target.value)}
            rows={3}
            className="input resize-y"
            maxLength={160}
            placeholder="A clear, honest summary of what the reader will learn."
          />
        </div>

        <div>
          <div className="flex items-end justify-between gap-3">
            <label htmlFor="blogTags" className="label">
              Tags / other keywords
            </label>
            <span className="text-xs text-ink-mute">{tags.length}/5</span>
          </div>
          <input
            id="blogTags"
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
            placeholder="oud attar, buying guide, fragrance"
            maxLength={40}
            disabled={tags.length >= 5}
          />
          <p className="mt-1 text-xs text-ink-mute">
            Press Enter or comma to add. Up to 5 tags.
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
                    onClick={() => onTagsChange(tags.filter((_, i) => i !== index))}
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

        <div>
          <label htmlFor="blogSlug" className="label">
            Post URL slug
          </label>
          <div className="flex items-center gap-2">
            <span className="shrink-0 text-xs text-ink-mute">tijaaret.com/blog/</span>
            <input
              id="blogSlug"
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
              placeholder="how-to-choose-oud-attar"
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
              Your URL will be: <span className="font-mono">tijaaret.com/blog/{slug || 'your-post'}</span>
            </p>
          )}
        </div>
      </div>
    </section>
  );
}
