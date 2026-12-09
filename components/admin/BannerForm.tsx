'use client';

/** Create a homepage hero banner (image uploaded to the `banners` bucket). */

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { createBanner } from '@/lib/actions/admin';
import { BUCKETS, uploadImage, validateImageFile } from '@/lib/storage';

export function BannerForm({ userId }: { userId: string }) {
  const router = useRouter();
  const [title, setTitle] = useState('');
  const [subtitle, setSubtitle] = useState('');
  const [buttonText, setButtonText] = useState('');
  const [link, setLink] = useState('');
  const [sortOrder, setSortOrder] = useState('0');
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);

  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function pickFile(next: File | undefined) {
    if (!next) return;
    const invalid = validateImageFile(next);
    if (invalid) {
      setError(invalid);
      return;
    }
    setError(null);
    setFile(next);
    setPreview(URL.createObjectURL(next));
  }

  function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);

    if (!file) {
      setError('Upload a banner image.');
      return;
    }

    startTransition(async () => {
      try {
        const image = await uploadImage(BUCKETS.banners, file, userId);
        const result = await createBanner({
          title,
          subtitle,
          buttonText,
          link,
          image,
          sortOrder: Number(sortOrder) || 0,
        });

        if (!result.ok) {
          setError(result.error);
          return;
        }

        setTitle('');
        setSubtitle('');
        setButtonText('');
        setLink('');
        setSortOrder('0');
        setFile(null);
        setPreview(null);
        router.refresh();
      } catch (uploadError) {
        setError(uploadError instanceof Error ? uploadError.message : 'Upload failed.');
      }
    });
  }

  return (
    <form onSubmit={submit} className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="sm:col-span-2">
          <label htmlFor="banner-image" className="label">
            Banner image
          </label>
          <div className="flex items-center gap-3">
            <span className="grid h-16 w-28 shrink-0 place-items-center overflow-hidden rounded-lg border border-stone-200 bg-stone-50">
              {preview ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={preview} alt="Banner preview" className="h-full w-full object-cover" />
              ) : (
                <span className="text-xs text-ink-mute">No image</span>
              )}
            </span>
            <input
              id="banner-image"
              type="file"
              accept="image/*"
              onChange={(event) => pickFile(event.target.files?.[0])}
              className="block w-full text-xs text-ink-soft file:mr-3 file:rounded-lg file:border-0 file:bg-brand-50 file:px-3 file:py-2 file:text-xs file:font-semibold file:text-brand-800"
            />
          </div>
          <p className="mt-1 text-xs text-ink-mute">Wide images work best (1600×600 or larger).</p>
        </div>

        <div>
          <label htmlFor="banner-title" className="label">
            Title
          </label>
          <input
            id="banner-title"
            value={title}
            onChange={(event) => setTitle(event.target.value)}
            className="input"
            placeholder="Big festive drop"
            maxLength={80}
            required
          />
        </div>

        <div>
          <label htmlFor="banner-subtitle" className="label">
            Subtitle
          </label>
          <input
            id="banner-subtitle"
            value={subtitle}
            onChange={(event) => setSubtitle(event.target.value)}
            className="input"
            placeholder="Handpicked stores, honest prices"
            maxLength={160}
          />
        </div>

        <div>
          <label htmlFor="banner-button" className="label">
            Button text
          </label>
          <input
            id="banner-button"
            value={buttonText}
            onChange={(event) => setButtonText(event.target.value)}
            className="input"
            placeholder="Shop now"
            maxLength={40}
          />
        </div>

        <div>
          <label htmlFor="banner-link" className="label">
            Button link
          </label>
          <input
            id="banner-link"
            value={link}
            onChange={(event) => setLink(event.target.value)}
            className="input"
            placeholder="/category/fashion"
            maxLength={300}
          />
        </div>

        <div>
          <label htmlFor="banner-order" className="label">
            Sort order
          </label>
          <input
            id="banner-order"
            type="number"
            min={0}
            max={999}
            value={sortOrder}
            onChange={(event) => setSortOrder(event.target.value)}
            className="input max-w-[120px]"
          />
        </div>
      </div>

      {error && (
        <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
          {error}
        </p>
      )}

      <button type="submit" disabled={pending} className="btn-primary !py-2 !text-xs">
        {pending ? 'Uploading…' : 'Add banner'}
      </button>
    </form>
  );
}
