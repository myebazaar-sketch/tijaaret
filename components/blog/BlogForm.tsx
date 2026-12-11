'use client';

/**
 * Blog writer/editor.
 *
 * Any signed-in user can submit. The server sanitises the rich HTML, stores the
 * cover in Supabase Storage, and sends new/edited posts to admin moderation.
 */

import { useEffect, useRef, useState, useTransition, type ChangeEvent, type FormEvent } from 'react';
import Image from 'next/image';
import { useRouter } from 'next/navigation';
import { checkBlogSlug, saveBlogPost } from '@/lib/actions/blog';
import { RichTextEditor } from '@/components/seller/RichTextEditor';
import { BlogSeoSection } from '@/components/blog/BlogSeoSection';
import { BUCKETS, uploadImage, validateImageFile } from '@/lib/storage';
import { slugify } from '@/lib/utils';
import { parseYouTubeId, youtubeThumbnailUrl } from '@/lib/youtube';
import type { BlogPost } from '@/lib/types';

function clampText(input: string, max: number): string {
  if (input.length <= max) return input;
  const cut = input.slice(0, max);
  const lastSpace = cut.lastIndexOf(' ');
  return (lastSpace > max * 0.6 ? cut.slice(0, lastSpace) : cut).trimEnd();
}

export function BlogForm({
  userId,
  defaultAuthorName,
  post,
}: {
  userId: string;
  defaultAuthorName: string;
  post?: BlogPost | null;
}) {
  const router = useRouter();
  const isEdit = Boolean(post);
  const coverInput = useRef<HTMLInputElement>(null);

  const [title, setTitle] = useState(post?.title ?? '');
  const [slug, setSlug] = useState(post?.slug ?? '');
  const [slugTouched, setSlugTouched] = useState(Boolean(post));
  const [slugError, setSlugError] = useState<string | undefined>();
  const [slugChecking, setSlugChecking] = useState(false);

  const [authorName, setAuthorName] = useState(post?.author_name ?? '');
  const [excerpt, setExcerpt] = useState(post?.excerpt ?? '');
  const [content, setContent] = useState(post?.content ?? '');

  const [coverImage, setCoverImage] = useState(post?.cover_image ?? '');
  const [coverPreview, setCoverPreview] = useState(post?.cover_image ?? '');
  const [coverFile, setCoverFile] = useState<File | null>(null);

  const [videoUrl, setVideoUrl] = useState(post?.video_url ?? '');
  const [focusKeyword, setFocusKeyword] = useState(post?.focus_keyword ?? '');
  const [seoTitle, setSeoTitle] = useState(post?.seo_title ?? '');
  const [seoDescription, setSeoDescription] = useState(post?.seo_description ?? '');
  const [tags, setTags] = useState<string[]>(post?.tags ?? []);
  const [seoTitleTouched, setSeoTitleTouched] = useState(Boolean(post?.seo_title));
  const [seoDescTouched, setSeoDescTouched] = useState(Boolean(post?.seo_description));

  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [pending, startTransition] = useTransition();

  // Auto slug until the author edits it.
  useEffect(() => {
    if (!slugTouched) setSlug(slugify(title));
  }, [title, slugTouched]);

  // Auto SEO title.
  useEffect(() => {
    if (seoTitleTouched) return;
    setSeoTitle(title.trim() ? `${title.trim()} | Tijaaret.com` : '');
  }, [title, seoTitleTouched]);

  // Auto SEO description from the excerpt/title.
  useEffect(() => {
    if (seoDescTouched) return;
    const base = excerpt.trim() || (title.trim() ? `${title.trim()} — read on Tijaaret.com.` : '');
    setSeoDescription(clampText(base, 160));
  }, [excerpt, title, seoDescTouched]);

  // Debounced slug availability check.
  useEffect(() => {
    const value = slug.trim();
    if (!value) {
      setSlugError(undefined);
      setSlugChecking(false);
      return;
    }
    if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(value)) {
      setSlugError('Use lowercase letters, numbers and hyphens only.');
      setSlugChecking(false);
      return;
    }
    if (value === post?.slug) {
      setSlugError(undefined);
      setSlugChecking(false);
      return;
    }

    let cancelled = false;
    setSlugChecking(true);
    const timer = window.setTimeout(async () => {
      try {
        const result = await checkBlogSlug(value, post?.id);
        if (cancelled) return;
        setSlugError(result.available ? undefined : 'This blog URL is already in use.');
      } catch {
        if (!cancelled) setSlugError(undefined);
      } finally {
        if (!cancelled) setSlugChecking(false);
      }
    }, 450);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [slug, post?.id, post?.slug]);

  function onCoverChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    setError(null);
    if (!file) return;

    const invalid = validateImageFile(file);
    if (invalid) {
      setError(invalid);
      event.target.value = '';
      return;
    }

    setCoverFile(file);
    setCoverPreview(URL.createObjectURL(file));
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;

    setError(null);
    setFieldErrors({});

    if (slugError) {
      setError(slugError);
      return;
    }
    if (videoUrl.trim() && !parseYouTubeId(videoUrl)) {
      setError('Paste a valid YouTube video or Shorts link.');
      return;
    }
    if (seoTitle.trim().length > 60) {
      setError('SEO title must be 60 characters or less.');
      return;
    }
    if (seoDescription.trim().length > 160) {
      setError('SEO description must be 160 characters or less.');
      return;
    }

    startTransition(async () => {
      try {
        let cover = coverImage;
        if (coverFile) {
          cover = await uploadImage(BUCKETS.blogImages, coverFile, userId);
        }

        const result = await saveBlogPost({
          id: post?.id,
          title,
          slug,
          authorName,
          excerpt,
          content,
          coverImage: cover,
          videoUrl,
          focusKeyword,
          seoTitle,
          seoDescription,
          tags,
        });

        if (!result.ok) {
          setError(result.error);
          setFieldErrors(result.fieldErrors ?? {});
          return;
        }

        router.push('/account/blog');
        router.refresh();
      } catch (uploadError) {
        setError(uploadError instanceof Error ? uploadError.message : 'Could not save the post.');
      }
    });
  }

  const err = (key: string) =>
    fieldErrors[key] ? (
      <p className="mt-1 text-xs text-red-600" role="alert">
        {fieldErrors[key]}
      </p>
    ) : null;

  const videoThumbnail = youtubeThumbnailUrl(videoUrl);

  return (
    <form onSubmit={submit} className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_300px]" noValidate>
      <div className="space-y-6">
        <section className="card p-6">
          <h2 className="text-base font-bold text-ink">Post details</h2>

          <div className="mt-4 space-y-4">
            <div>
              <label htmlFor="blogTitle" className="label">
                Title
              </label>
              <input
                id="blogTitle"
                value={title}
                onChange={(event) => setTitle(event.target.value)}
                className="input"
                placeholder="e.g. How to choose a long-lasting oud attar"
                maxLength={140}
                required
              />
              {err('title')}
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="blogAuthor" className="label">
                  Author name (optional)
                </label>
                <input
                  id="blogAuthor"
                  value={authorName}
                  onChange={(event) => setAuthorName(event.target.value)}
                  className="input"
                  placeholder={defaultAuthorName || 'Your name'}
                  maxLength={80}
                />
                <p className="mt-1 text-xs text-ink-mute">
                  Leave blank to use your account name.
                </p>
              </div>

              <div>
                <label htmlFor="blogSlugPreview" className="label">
                  Post URL
                </label>
                <p className="rounded-lg bg-stone-50 px-3 py-2 font-mono text-xs text-ink-mute">
                  tijaaret.com/blog/{slug || 'your-post'}
                </p>
              </div>
            </div>

            <div>
              <label htmlFor="blogExcerpt" className="label">
                Short excerpt
              </label>
              <textarea
                id="blogExcerpt"
                value={excerpt}
                onChange={(event) => setExcerpt(event.target.value)}
                rows={3}
                className="input resize-y"
                maxLength={300}
                placeholder="One or two lines shown on the blog list and in search results."
              />
              <p className="mt-1 text-xs text-ink-mute">{excerpt.length}/300</p>
              {err('excerpt')}
            </div>
          </div>
        </section>

        <section className="card p-6">
          <h2 className="text-base font-bold text-ink">Cover image</h2>
          <p className="mt-1 text-xs text-ink-mute">
            Use a real photo or clear illustration. JPG, PNG, WebP or AVIF up to 5 MB.
          </p>

          <div className="mt-4 flex flex-wrap items-center gap-4">
            {coverPreview ? (
              <span className="relative h-32 w-52 overflow-hidden rounded-lg border border-stone-200 bg-stone-100">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={coverPreview} alt="" className="h-full w-full object-cover" />
              </span>
            ) : (
              <span className="grid h-32 w-52 place-items-center rounded-lg border border-dashed border-stone-300 bg-stone-50 text-xs text-ink-mute">
                No cover selected
              </span>
            )}

            <div className="flex flex-col gap-2">
              <label htmlFor="blogCover" className="btn-secondary cursor-pointer !py-2 !text-xs">
                {coverPreview ? 'Change cover' : 'Upload cover'}
              </label>
              <input
                id="blogCover"
                ref={coverInput}
                type="file"
                accept="image/jpeg,image/png,image/webp,image/avif"
                onChange={onCoverChange}
                className="sr-only"
              />
              {coverPreview && (
                <button
                  type="button"
                  onClick={() => {
                    setCoverFile(null);
                    setCoverImage('');
                    setCoverPreview('');
                    if (coverInput.current) coverInput.current.value = '';
                  }}
                  className="text-xs font-semibold text-red-600 hover:underline"
                >
                  Remove cover
                </button>
              )}
            </div>
          </div>
        </section>

        <section className="card p-6">
          <h2 className="text-base font-bold text-ink">Content</h2>
          <p className="mt-1 text-xs text-ink-mute">
            Use headings, lists and the Link button to add internal or external links.
          </p>
          <div className="mt-4">
            <RichTextEditor
              value={content}
              onChange={setContent}
              placeholder="Write the post… Add headings, tips, links and a clear conclusion."
            />
            {err('content')}
          </div>
        </section>

        <section className="card p-6">
          <h2 className="text-base font-bold text-ink">YouTube video (optional)</h2>
          <p className="mt-1 text-xs text-ink-mute">
            Paste a normal YouTube link or a Shorts link. It will be embedded in the post.
          </p>
          <input
            id="blogVideo"
            value={videoUrl}
            onChange={(event) => setVideoUrl(event.target.value)}
            className={`input mt-3 ${videoUrl.trim() && !parseYouTubeId(videoUrl) ? 'border-red-500' : ''}`}
            placeholder="https://www.youtube.com/watch?v=… or https://youtube.com/shorts/…"
            maxLength={300}
          />
          {videoUrl.trim() && !parseYouTubeId(videoUrl) && (
            <p className="mt-1 text-xs text-red-600" role="alert">
              Paste a valid YouTube video or Shorts link.
            </p>
          )}
          {videoThumbnail && (
            <div className="mt-3 flex items-center gap-3 rounded-lg border border-stone-200 bg-stone-50 p-2">
              <span className="relative h-16 w-28 shrink-0 overflow-hidden rounded bg-stone-100">
                <Image src={videoThumbnail} alt="Video thumbnail" fill sizes="112px" className="object-cover" />
                <span className="absolute inset-0 grid place-items-center bg-black/20 text-white" aria-hidden>
                  ▶
                </span>
              </span>
              <span className="text-xs text-ink-mute">Video ready to embed.</span>
            </div>
          )}
          {err('videoUrl')}
        </section>

        <BlogSeoSection
          title={title}
          slug={slug}
          onSlugChange={(value) => {
            setSlugTouched(true);
            setSlugError(undefined);
            setSlug(value);
          }}
          slugError={slugError}
          slugChecking={slugChecking}
          focusKeyword={focusKeyword}
          onFocusKeywordChange={setFocusKeyword}
          seoTitle={seoTitle}
          onSeoTitleChange={(value) => {
            setSeoTitleTouched(true);
            setSeoTitle(value);
          }}
          seoDescription={seoDescription}
          onSeoDescriptionChange={(value) => {
            setSeoDescTouched(true);
            setSeoDescription(value);
          }}
          tags={tags}
          onTagsChange={setTags}
        />
      </div>

      <aside className="space-y-6">
        <section className="card p-5">
          <h2 className="text-sm font-bold text-ink">Before you submit</h2>
          <ul className="mt-3 space-y-2 text-xs leading-relaxed text-ink-mute">
            <li>• Write the post yourself — no copied content.</li>
            <li>• Use real images you have the right to publish.</li>
            <li>• Add a cover image and clear excerpt.</li>
            <li>• Include your focus keyword naturally.</li>
            <li>• Posts are reviewed before going live.</li>
          </ul>
        </section>

        {isEdit && post && (
          <section className="card p-5">
            <h2 className="text-sm font-bold text-ink">Status</h2>
            <p className="mt-2 text-sm capitalize text-ink-soft">{post.status}</p>
            {post.rejection_note && (
              <p className="mt-2 rounded-lg bg-red-50 px-3 py-2 text-xs text-red-700">
                {post.rejection_note}
              </p>
            )}
            <p className="mt-2 text-xs text-ink-mute">
              Saving an approved post sends it back for review.
            </p>
          </section>
        )}

        {error && (
          <p role="alert" className="rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700">
            {error}
          </p>
        )}

        <div className="flex flex-col gap-2">
          <button type="submit" disabled={pending} className="btn-primary w-full">
            {pending ? 'Saving…' : isEdit ? 'Save & resubmit' : 'Submit for approval'}
          </button>
          <button
            type="button"
            onClick={() => router.push('/account/blog')}
            className="btn-secondary w-full"
          >
            Cancel
          </button>
        </div>
      </aside>
    </form>
  );
}
