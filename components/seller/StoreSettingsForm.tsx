'use client';

/**
 * Store settings form. Same shape as registration minus the slug (a store URL is
 * permanent for SEO) and with optional logo/banner re-uploads.
 */

import { useState, useTransition } from 'react';
import { updateStoreSettings } from '@/lib/actions/seller';
import { BUCKETS, SELLER_BANNER_SPEC, SELLER_LOGO_SPEC, uploadImage, validateImageFile } from '@/lib/storage';
import {
  LOCAL_CITIES,
  SELLING_TYPE_OPTIONS,
  needsLocalDetails,
} from '@/lib/local';
import type { Seller, SellingType } from '@/lib/types';

export function StoreSettingsForm({
  seller,
  userId,
  phone,
}: {
  seller: Seller;
  userId: string;
  phone: string;
}) {
  const [storeName, setStoreName] = useState(seller.store_name);
  const [ownerName, setOwnerName] = useState(seller.owner_name ?? '');
  const [phoneValue, setPhoneValue] = useState(phone);
  const [city, setCity] = useState(seller.city ?? '');
  const [stateName, setStateName] = useState(seller.state ?? '');
  const [description, setDescription] = useState(seller.description ?? '');
  const [gst, setGst] = useState(seller.gst ?? '');
  const [fssai, setFssai] = useState(seller.fssai ?? '');

  // Defaults applied to every new listing.
  const [defaultSellingType, setDefaultSellingType] = useState<SellingType>(
    seller.default_selling_type ?? 'all_india',
  );
  const [defaultCity, setDefaultCity] = useState(seller.default_city ?? seller.city ?? '');
  const [defaultLocalAddress, setDefaultLocalAddress] = useState(
    seller.default_local_address ?? '',
  );

  const localDefaultsEnabled = needsLocalDetails(defaultSellingType);

  const [logoFile, setLogoFile] = useState<File | null>(null);
  const [bannerFile, setBannerFile] = useState<File | null>(null);
  const [logoPreview, setLogoPreview] = useState<string | null>(null);
  const [bannerPreview, setBannerPreview] = useState<string | null>(null);

  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [pending, startTransition] = useTransition();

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
    setSaved(false);

    startTransition(async () => {
      try {
        const [logoUrl, bannerUrl] = await Promise.all([
          logoFile ? uploadImage(BUCKETS.sellerLogos, logoFile, userId) : Promise.resolve(''),
          bannerFile ? uploadImage(BUCKETS.sellerBanners, bannerFile, userId) : Promise.resolve(''),
        ]);

        const result = await updateStoreSettings({
          storeName,
          ownerName,
          phone: phoneValue,
          description,
          city,
          state: stateName,
          logo: logoUrl,
          banner: bannerUrl,
          gst,
          fssai,
          defaultSellingType,
          defaultCity: localDefaultsEnabled ? defaultCity : '',
          defaultLocalAddress: localDefaultsEnabled ? defaultLocalAddress : '',
        });

        if (!result.ok) {
          setError(result.error);
          return;
        }

        setSaved(true);
        setLogoFile(null);
        setBannerFile(null);
        setLogoPreview(null);
        setBannerPreview(null);
      } catch (uploadError) {
        setError(uploadError instanceof Error ? uploadError.message : 'Upload failed.');
      }
    });
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      <section className="card p-6">
        <h2 className="text-base font-bold text-ink">Store profile</h2>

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
              required
            />
          </div>

          <div className="sm:col-span-2">
            <span className="label">Store URL</span>
            <p className="rounded-lg bg-stone-50 px-3 py-2 font-mono text-xs text-ink-mute">
              tijaaret.com/seller/{seller.store_slug}
            </p>
            <p className="mt-1 text-xs text-ink-mute">
              Permanent — changing it would break existing links and search results.
            </p>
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
              required
            />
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
            />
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
              maxLength={2000}
              required
            />
          </div>

          <div>
            <label htmlFor="gst" className="label">
              GSTIN
            </label>
            <input
              id="gst"
              value={gst}
              onChange={(event) => setGst(event.target.value.toUpperCase())}
              className="input"
              maxLength={20}
            />
          </div>

          <div>
            <label htmlFor="fssai" className="label">
              FSSAI licence
            </label>
            <input
              id="fssai"
              value={fssai}
              onChange={(event) => setFssai(event.target.value)}
              className="input"
              maxLength={20}
            />
          </div>
        </div>
      </section>

      <section className="card p-6">
        <h2 className="text-base font-bold text-ink">Branding</h2>
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="logo" className="label">
              Replace logo
            </label>
            <input
              id="logo"
              type="file"
              accept="image/*"
              onChange={(event) => pickFile(event.target.files?.[0], 'logo')}
              className="block w-full text-xs text-ink-soft file:mr-3 file:rounded-lg file:border-0 file:bg-brand-50 file:px-3 file:py-2 file:text-xs file:font-semibold file:text-brand-800"
            />
            {logoPreview && <p className="mt-1 text-xs text-brand-700">New logo selected</p>}
            <p className="mt-1 text-xs text-ink-mute">
              Square, {SELLER_LOGO_SPEC}. Logo up to 2 MB.
            </p>
          </div>

          <div>
            <label htmlFor="banner" className="label">
              Replace banner
            </label>
            <input
              id="banner"
              type="file"
              accept="image/*"
              onChange={(event) => pickFile(event.target.files?.[0], 'banner')}
              className="block w-full text-xs text-ink-soft file:mr-3 file:rounded-lg file:border-0 file:bg-brand-50 file:px-3 file:py-2 file:text-xs file:font-semibold file:text-brand-800"
            />
            {bannerPreview && <p className="mt-1 text-xs text-brand-700">New banner selected</p>}
            <p className="mt-1 text-xs text-ink-mute">
              Wide {SELLER_BANNER_SPEC}. Keep the important part in the centre — phones crop
              the sides. Banner up to 5 MB.
            </p>
          </div>
        </div>
      </section>

      <section className="card p-6">
        <h2 className="text-base font-bold text-ink">Default selling preference</h2>
        <p className="mt-1 text-xs text-ink-mute">
          Applied automatically to every new product you add. You can still change it per
          listing.
        </p>

        <fieldset className="mt-4 space-y-2">
          <legend className="sr-only">Default selling area</legend>
          {SELLING_TYPE_OPTIONS.map((option) => {
            const active = defaultSellingType === option.value;
            return (
              <label
                key={option.value}
                className={`flex cursor-pointer items-start gap-3 rounded-xl border px-4 py-3 transition-colors ${
                  active
                    ? 'border-brand-600 bg-brand-50'
                    : 'border-stone-300 bg-white hover:border-brand-300'
                }`}
              >
                <input
                  type="radio"
                  name="defaultSellingType"
                  value={option.value}
                  checked={active}
                  onChange={() => setDefaultSellingType(option.value)}
                  className="mt-1 h-4 w-4 border-stone-300 text-brand-600"
                />
                <span>
                  <span className="block text-sm font-semibold text-ink">
                    {option.label}
                    {option.value === 'all_india' && (
                      <span className="ml-2 text-xs font-normal text-ink-mute">Default</span>
                    )}
                  </span>
                  <span className="mt-0.5 block text-xs text-ink-mute">{option.description}</span>
                </span>
              </label>
            );
          })}
        </fieldset>

        <div
          className={`grid transition-all duration-300 ease-out ${
            localDefaultsEnabled ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0'
          }`}
          aria-hidden={!localDefaultsEnabled}
        >
          <div className="overflow-hidden">
            <div className="mt-5 grid gap-4 border-t border-stone-200 pt-5 sm:grid-cols-2">
              <div>
                <label htmlFor="defaultCity" className="label">
                  Default city
                </label>
                <input
                  id="defaultCity"
                  value={defaultCity}
                  onChange={(event) => setDefaultCity(event.target.value)}
                  className="input"
                  list="tijaaret-settings-cities"
                  maxLength={60}
                  disabled={!localDefaultsEnabled}
                />
                <datalist id="tijaaret-settings-cities">
                  {LOCAL_CITIES.map((city) => (
                    <option key={city} value={city} />
                  ))}
                </datalist>
              </div>

              <div className="sm:col-span-2">
                <label htmlFor="defaultLocalAddress" className="label">
                  Default pickup address
                </label>
                <textarea
                  id="defaultLocalAddress"
                  value={defaultLocalAddress}
                  onChange={(event) => setDefaultLocalAddress(event.target.value)}
                  rows={3}
                  className="input resize-y"
                  placeholder="Shop No, Street, Area, City"
                  maxLength={400}
                  disabled={!localDefaultsEnabled}
                />
                <p className="mt-1 text-xs text-ink-mute">
                  Pre-fills the pickup address on new listings. Buyers never see it in the public
                  page source.
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {error && (
        <p role="alert" className="rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </p>
      )}
      {saved && (
        <p role="status" className="rounded-lg bg-brand-50 px-4 py-3 text-sm text-brand-800">
          Store updated.
        </p>
      )}

      <button type="submit" disabled={pending} className="btn-primary">
        {pending ? 'Saving…' : 'Save changes'}
      </button>
    </form>
  );
}
