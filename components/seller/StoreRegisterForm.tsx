'use client';

/**
 * Store registration form (Client Component).
 *
 * Flow: pick a name -> auto slug -> verify availability -> upload logo/banner to
 * Supabase Storage -> server action inserts the `sellers` row as *unapproved*.
 * Submitting never publishes anything; an admin approves the store afterwards.
 */

import { useEffect, useState, useTransition } from 'react';
import Link from 'next/link';
import { checkStoreSlug, registerStore } from '@/lib/actions/seller';
import { BUCKETS, SELLER_BANNER_SPEC, SELLER_LOGO_SPEC, uploadImage, validateImageFile } from '@/lib/storage';
import { slugify } from '@/lib/utils';

type SlugStatus = 'idle' | 'checking' | 'available' | 'taken' | 'invalid';

const SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

function FieldError({ message }: { message?: string }) {
  if (!message) return null;
  return (
    <p className="mt-1 text-xs text-red-600" role="alert">
      {message}
    </p>
  );
}

export function StoreRegisterForm({
  userId,
  email,
  phone,
}: {
  userId: string;
  email: string;
  phone: string;
}) {
  const [storeName, setStoreName] = useState('');
  const [storeSlug, setStoreSlug] = useState('');
  const [slugEdited, setSlugEdited] = useState(false);
  const [slugStatus, setSlugStatus] = useState<SlugStatus>('idle');

  const [ownerName, setOwnerName] = useState('');
  const [phoneValue, setPhoneValue] = useState(phone);
  const [city, setCity] = useState('');
  const [stateName, setStateName] = useState('');
  const [description, setDescription] = useState('');
  const [gst, setGst] = useState('');
  const [fssai, setFssai] = useState('');

  const [logoFile, setLogoFile] = useState<File | null>(null);
  const [bannerFile, setBannerFile] = useState<File | null>(null);
  const [logoPreview, setLogoPreview] = useState<string | null>(null);
  const [bannerPreview, setBannerPreview] = useState<string | null>(null);

  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [success, setSuccess] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  // Auto-generate the store URL until the seller edits it manually.
  useEffect(() => {
    if (!slugEdited) setStoreSlug(slugify(storeName).slice(0, 60));
  }, [storeName, slugEdited]);

  // Debounced availability check against the database.
  useEffect(() => {
    if (!storeSlug) {
      setSlugStatus('idle');
      return;
    }
    if (!SLUG_RE.test(storeSlug)) {
      setSlugStatus('invalid');
      return;
    }

    setSlugStatus('checking');
    let cancelled = false;
    const timer = setTimeout(async () => {
      try {
        const result = await checkStoreSlug(storeSlug);
        if (!cancelled) setSlugStatus(result.available ? 'available' : 'taken');
      } catch {
        if (!cancelled) setSlugStatus('idle');
      }
    }, 450);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [storeSlug]);

  function pickFile(file: File | undefined, kind: 'logo' | 'banner') {
    if (!file) return;
    const invalid = validateImageFile(file);
    if (invalid) {
      setError(invalid);
      return;
    }
    setError(null);
    if (kind === 'logo') {
      setLogoFile(file);
      setLogoPreview(URL.createObjectURL(file));
    } else {
      setBannerFile(file);
      setBannerPreview(URL.createObjectURL(file));
    }
  }

  function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setFieldErrors({});

    if (!logoFile) {
      setFieldErrors({ logo: 'Upload a store logo.' });
      return;
    }
    if (!bannerFile) {
      setFieldErrors({ banner: 'Upload a store banner.' });
      return;
    }

    startTransition(async () => {
      try {
        // 1. Upload images straight to Storage under the user's own folder.
        const [logoUrl, bannerUrl] = await Promise.all([
          uploadImage(BUCKETS.sellerLogos, logoFile, userId),
          uploadImage(BUCKETS.sellerBanners, bannerFile, userId),
        ]);

        // 2. Create the store row (server action -> RLS-checked insert).
        const result = await registerStore({
          storeName,
          storeSlug,
          ownerName,
          phone: phoneValue,
          email,
          city,
          state: stateName,
          description,
          logo: logoUrl,
          banner: bannerUrl,
          gst,
          fssai,
        });

        if (!result.ok) {
          setError(result.error);
          setFieldErrors(result.fieldErrors ?? {});
          return;
        }

        setSuccess('Your store is under review. Approval within 24 hours.');
      } catch (uploadError) {
        setError(uploadError instanceof Error ? uploadError.message : 'Upload failed.');
      }
    });
  }

  if (success) {
    return (
      <div className="card p-8 text-center">
        <span className="mx-auto grid h-14 w-14 place-items-center rounded-full bg-brand-50 text-2xl text-brand-700">
          ✓
        </span>
        <h2 className="mt-4 text-lg font-bold text-ink">Store submitted</h2>
        <p className="mx-auto mt-2 max-w-sm text-sm leading-relaxed text-ink-soft">{success}</p>
        <p className="mt-4 text-xs text-ink-mute">
          You can start preparing your listings right away — they go live once approved.
        </p>
        <Link href="/seller/dashboard" className="btn-primary mt-6">
          Go to dashboard
        </Link>
      </div>
    );
  }

  const slugHint =
    slugStatus === 'checking' ? 'Checking…' : slugStatus === 'available' ? 'Available' : slugStatus === 'taken' ? 'Already taken' : slugStatus === 'invalid' ? 'Invalid format' : '';

  return (
    <form onSubmit={handleSubmit} className="space-y-8" noValidate>
      {/* ---------------------------- Store identity ---------------------------- */}
      <section className="card p-6">
        <h2 className="text-base font-bold text-ink">Store details</h2>
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <label htmlFor="storeName" className="label">
              Store name
            </label>
            <input
              id="storeName"
              value={storeName}
              onChange={(event) => setStoreName(event.target.value)}
              className="input"
              placeholder="e.g. Urban Cart"
              maxLength={80}
              required
            />
            <FieldError message={fieldErrors.storeName} />
          </div>

          <div className="sm:col-span-2">
            <label htmlFor="storeSlug" className="label">
              Store URL
            </label>
            <div className="flex items-center gap-2">
              <span className="shrink-0 text-sm text-ink-mute">tijaaret.com/seller/</span>
              <input
                id="storeSlug"
                value={storeSlug}
                onChange={(event) => {
                  setSlugEdited(true);
                  setStoreSlug(slugify(event.target.value));
                }}
                className="input"
                placeholder="urban-cart"
                required
              />
            </div>
            <div className="mt-1 flex items-center justify-between gap-2">
              <FieldError message={fieldErrors.storeSlug} />
              {slugHint && (
                <p
                  className={`text-xs ${
                    slugStatus === 'available'
                      ? 'text-brand-700'
                      : slugStatus === 'taken' || slugStatus === 'invalid'
                        ? 'text-red-600'
                        : 'text-ink-mute'
                  }`}
                >
                  {slugHint}
                </p>
              )}
            </div>
          </div>

          <div>
            <label htmlFor="ownerName" className="label">
              Owner name
            </label>
            <input
              id="ownerName"
              value={ownerName}
              onChange={(event) => setOwnerName(event.target.value)}
              className="input"
              autoComplete="name"
              required
            />
            <FieldError message={fieldErrors.ownerName} />
          </div>

          <div>
            <label htmlFor="phone" className="label">
              Phone
            </label>
            <input
              id="phone"
              value={phoneValue}
              onChange={(event) => setPhoneValue(event.target.value)}
              className="input"
              inputMode="tel"
              placeholder="+91 98765 43210"
              autoComplete="tel"
              required
            />
            <FieldError message={fieldErrors.phone} />
          </div>

          <div className="sm:col-span-2">
            <label htmlFor="email" className="label">
              Email
            </label>
            <input id="email" value={email} readOnly className="input bg-stone-50" />
            <p className="mt-1 text-xs text-ink-mute">
              Taken from your signed-in account. Contact support to change it.
            </p>
          </div>

          <div>
            <label htmlFor="city" className="label">
              City
            </label>
            <input
              id="city"
              value={city}
              onChange={(event) => setCity(event.target.value)}
              className="input"
              required
            />
            <FieldError message={fieldErrors.city} />
          </div>

          <div>
            <label htmlFor="state" className="label">
              State
            </label>
            <input
              id="state"
              value={stateName}
              onChange={(event) => setStateName(event.target.value)}
              className="input"
              required
            />
            <FieldError message={fieldErrors.state} />
          </div>

          <div className="sm:col-span-2">
            <label htmlFor="description" className="label">
              Store description
            </label>
            <textarea
              id="description"
              value={description}
              onChange={(event) => setDescription(event.target.value)}
              rows={4}
              className="input resize-y"
              placeholder="What do you sell? Where do you ship from? Mention anything buyers should know."
              maxLength={2000}
              required
            />
            <FieldError message={fieldErrors.description} />
          </div>
        </div>
      </section>

      {/* ------------------------------- Branding ------------------------------- */}
      <section className="card p-6">
        <h2 className="text-base font-bold text-ink">Branding</h2>
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="logo" className="label">
              Logo
            </label>
            <div className="flex items-center gap-3">
              <span className="grid h-16 w-16 shrink-0 place-items-center overflow-hidden rounded-lg border border-stone-200 bg-stone-50">
                {logoPreview ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={logoPreview} alt="Logo preview" className="h-full w-full object-cover" />
                ) : (
                  <span className="text-xs text-ink-mute">No logo</span>
                )}
              </span>
              <input
                id="logo"
                type="file"
                accept="image/*"
                onChange={(event) => pickFile(event.target.files?.[0], 'logo')}
                className="block w-full text-xs text-ink-soft file:mr-3 file:rounded-lg file:border-0 file:bg-brand-50 file:px-3 file:py-2 file:text-xs file:font-semibold file:text-brand-800"
              />
            </div>
            <FieldError message={fieldErrors.logo} />
            <p className="mt-1 text-xs text-ink-mute">
              Square, {SELLER_LOGO_SPEC}. Shown in a rounded square on your store page.
            </p>
          </div>

          <div>
            <label htmlFor="banner" className="label">
              Banner
            </label>
            <div className="flex items-center gap-3">
              <span className="grid h-16 w-24 shrink-0 place-items-center overflow-hidden rounded-lg border border-stone-200 bg-stone-50">
                {bannerPreview ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={bannerPreview}
                    alt="Banner preview"
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <span className="text-xs text-ink-mute">No banner</span>
                )}
              </span>
              <input
                id="banner"
                type="file"
                accept="image/*"
                onChange={(event) => pickFile(event.target.files?.[0], 'banner')}
                className="block w-full text-xs text-ink-soft file:mr-3 file:rounded-lg file:border-0 file:bg-brand-50 file:px-3 file:py-2 file:text-xs file:font-semibold file:text-brand-800"
              />
            </div>
            <FieldError message={fieldErrors.banner} />
            <p className="mt-1 text-xs text-ink-mute">
              Wide {SELLER_BANNER_SPEC}. Keep the important part in the centre — phones crop
              the sides.
            </p>
          </div>

          <p className="text-xs text-ink-mute sm:col-span-2">
            JPG, PNG, WebP or AVIF. Logo up to 2 MB, banner up to 5 MB — images are resized
            and compressed automatically.
          </p>
        </div>
      </section>

      {/* ---------------------------- Compliance -------------------------------- */}
      <section className="card p-6">
        <h2 className="text-base font-bold text-ink">Business details (optional)</h2>
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="gst" className="label">
              GSTIN
            </label>
            <input
              id="gst"
              value={gst}
              onChange={(event) => setGst(event.target.value.toUpperCase())}
              className="input"
              placeholder="22AAAAA0000A1Z5"
              maxLength={20}
            />
          </div>
          <div>
            <label htmlFor="fssai" className="label">
              FSSAI licence (food sellers)
            </label>
            <input
              id="fssai"
              value={fssai}
              onChange={(event) => setFssai(event.target.value)}
              className="input"
              placeholder="14-digit licence number"
              maxLength={20}
            />
          </div>
          <p className="text-xs text-ink-mute sm:col-span-2">
            Add these to speed up verification. They are never shown publicly.
          </p>
        </div>
      </section>

      {error && (
        <p role="alert" className="rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </p>
      )}

      <div className="flex flex-wrap items-center gap-3">
        <button type="submit" disabled={pending} className="btn-primary">
          {pending ? 'Submitting…' : 'Submit for approval'}
        </button>
        <p className="text-xs text-ink-mute">
          Your store goes live after review — usually within 24 hours.
        </p>
      </div>
    </form>
  );
}
