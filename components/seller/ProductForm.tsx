'use client';

/**
 * Product create/edit form (Client Component).
 *
 * - Slug is derived from the name and shown read-only (URLs stay clean:
 *   /product/oud-attar-12ml).
 * - Attribute fields change with the selected category.
 * - Dietary/trust markers (Halal / Veg / Alcohol-free) only appear for
 *   categories where they make sense.
 * - Images upload to Storage first, then the server action stores the listing
 *   as `pending` review.
 */

import { useMemo, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import Image from 'next/image';
import { saveProduct } from '@/lib/actions/seller';
import { BUCKETS, MAX_PRODUCT_IMAGES, uploadImages, validateImageFile } from '@/lib/storage';
import { discountFromPrices, getAttributeFields, isFoodCategory } from '@/lib/catalog';
import {
  DELIVERY_TYPE_OPTIONS,
  LOCAL_CITIES,
  RADIUS_OPTIONS,
  SELLING_TYPE_OPTIONS,
  needsLocalDetails,
} from '@/lib/local';
import { formatPrice, slugify } from '@/lib/utils';
import type {
  CategorySummary,
  LocalDeliveryType,
  LocalRadius,
  ProductWithRelations,
  SellingType,
} from '@/lib/types';

type VegChoice = 'veg' | 'non_veg' | 'na';

/** Store-level defaults applied to a brand-new listing. */
export interface SellingDefaults {
  sellingType: SellingType;
  city: string;
  address: string;
}

export function ProductForm({
  userId,
  categories,
  product,
  defaults,
}: {
  userId: string;
  categories: CategorySummary[];
  product?: ProductWithRelations | null;
  /** Pre-fills "where do you want to sell this product?" from store settings. */
  defaults?: SellingDefaults;
}) {
  const router = useRouter();
  const isEdit = Boolean(product);

  const [name, setName] = useState(product?.name ?? '');
  const [categoryId, setCategoryId] = useState(
    product?.category_id ?? categories[0]?.id ?? '',
  );
  const [price, setPrice] = useState(product ? String(product.price) : '');
  const [mrp, setMrp] = useState(product?.mrp ? String(product.mrp) : '');
  const [stock, setStock] = useState(product ? String(product.stock) : '0');
  const [shortDescription, setShortDescription] = useState(product?.short_description ?? '');
  const [description, setDescription] = useState(product?.description ?? '');
  const [attributes, setAttributes] = useState<Record<string, string>>(
    (product?.attributes as Record<string, string> | undefined) ?? {},
  );

  const [isHalal, setIsHalal] = useState(product?.is_halal ?? false);
  const [isVeg, setIsVeg] = useState<VegChoice>((product?.is_veg as VegChoice) ?? 'na');
  const [isAlcoholFree, setIsAlcoholFree] = useState(product?.is_alcohol_free ?? false);
  const [certificationNote, setCertificationNote] = useState(product?.certification_note ?? '');
  const [isActive, setIsActive] = useState(product?.is_active ?? true);

  const [existingImages, setExistingImages] = useState<string[]>(product?.images ?? []);
  const [newFiles, setNewFiles] = useState<{ file: File; preview: string }[]>([]);

  // ------------------------- Local selling control -------------------------
  const [sellingType, setSellingType] = useState<SellingType>(
    product?.selling_type ?? defaults?.sellingType ?? 'all_india',
  );
  const [localCity, setLocalCity] = useState(
    product?.local_city ?? defaults?.city ?? '',
  );
  const [localAddress, setLocalAddress] = useState(
    product?.local_address ?? defaults?.address ?? '',
  );
  const [localPhone, setLocalPhone] = useState(product?.local_phone ?? '');
  const [localDeliveryType, setLocalDeliveryType] = useState<LocalDeliveryType | ''>(
    product?.local_delivery_type ?? '',
  );
  const [localRadius, setLocalRadius] = useState<LocalRadius | ''>(product?.local_radius ?? '');
  // 0 is a meaningful value (free local delivery), so keep the raw string.
  const [localDeliveryCharge, setLocalDeliveryCharge] = useState(
    product ? String(Number(product.local_delivery_charge ?? 0)) : '0',
  );

  // ----------------------------- Shipping ----------------------------------
  // Charged once per product on an All India order. 0 = free shipping.
  const [shippingCharge, setShippingCharge] = useState(
    product ? String(Number(product.shipping_charge ?? 0)) : '0',
  );
  // "Show only my city publicly" is the privacy-first default, so it maps to
  // show_address_publicly = false.
  const [hideAddressUntilOrder, setHideAddressUntilOrder] = useState(
    product ? !product.show_address_publicly : true,
  );

  const localEnabled = needsLocalDetails(sellingType);

  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [pending, startTransition] = useTransition();

  const category = categories.find((item) => item.id === categoryId) ?? null;
  const attributeFields = useMemo(() => getAttributeFields(category?.slug), [category?.slug]);
  const food = isFoodCategory(category?.slug);

  const discount = discountFromPrices(Number(price) || 0, mrp ? Number(mrp) : null);
  const totalImages = existingImages.length + newFiles.length;

  function addFiles(files: FileList | null) {
    if (!files) return;
    const remaining = MAX_PRODUCT_IMAGES - totalImages;
    if (remaining <= 0) {
      setError(`You can upload up to ${MAX_PRODUCT_IMAGES} images.`);
      return;
    }

    const accepted: { file: File; preview: string }[] = [];
    for (const file of Array.from(files).slice(0, remaining)) {
      const invalid = validateImageFile(file);
      if (invalid) {
        setError(invalid);
        continue;
      }
      accepted.push({ file, preview: URL.createObjectURL(file) });
    }

    if (accepted.length > 0) {
      setError(null);
      setNewFiles((current) => [...current, ...accepted]);
    }
  }

  function removeExisting(index: number) {
    setExistingImages((current) => current.filter((_, i) => i !== index));
  }

  function removeNew(index: number) {
    setNewFiles((current) => current.filter((_, i) => i !== index));
  }

  function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setFieldErrors({});

    startTransition(async () => {
      try {
        const uploaded = await uploadImages(
          BUCKETS.productImages,
          newFiles.map((item) => item.file),
          userId,
        );
        const images = [...existingImages, ...uploaded].slice(0, MAX_PRODUCT_IMAGES);

        // Drop attribute keys that belong to a different category.
        const allowedKeys = new Set(attributeFields.map((field) => field.key));
        const cleanAttributes = Object.fromEntries(
          Object.entries(attributes).filter(([key]) => allowedKeys.has(key)),
        );

        const result = await saveProduct({
          id: product?.id,
          name,
          categoryId,
          price: Number(price) || 0,
          mrp: mrp ? Number(mrp) : null,
          stock: Number(stock) || 0,
          shortDescription,
          description,
          images,
          attributes: cleanAttributes,
          isHalal: food ? isHalal : false,
          isVeg: food ? isVeg : 'na',
          isAlcoholFree,
          certificationNote,
          isActive,
          sellingType,
          localCity: localEnabled ? localCity : '',
          localAddress: localEnabled ? localAddress : '',
          localPhone: localEnabled ? localPhone : '',
          localDeliveryType: localEnabled ? localDeliveryType || null : null,
          localRadius: localEnabled ? localRadius || null : null,
          localDeliveryCharge: localEnabled ? Number(localDeliveryCharge) || 0 : 0,
          shippingCharge: Number(shippingCharge) || 0,
          showAddressPublicly: localEnabled ? !hideAddressUntilOrder : false,
        });

        if (!result.ok) {
          setError(result.error);
          setFieldErrors(result.fieldErrors ?? {});
          return;
        }

        router.push('/seller/dashboard/products');
        router.refresh();
      } catch (uploadError) {
        setError(uploadError instanceof Error ? uploadError.message : 'Upload failed.');
      }
    });
  }

  const err = (key: string) =>
    fieldErrors[key] ? (
      <p className="mt-1 text-xs text-red-600" role="alert">
        {fieldErrors[key]}
      </p>
    ) : null;

  return (
    <form onSubmit={handleSubmit} className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_320px]" noValidate>
      {/* ------------------------------- Main ---------------------------------- */}
      <div className="space-y-6">
        <section className="card p-6">
          <h2 className="text-base font-bold text-ink">Basics</h2>
          <div className="mt-4 space-y-4">
            <div>
              <label htmlFor="name" className="label">
                Product name
              </label>
              <input
                id="name"
                value={name}
                onChange={(event) => setName(event.target.value)}
                className="input"
                placeholder="e.g. Oud Attar 12ml"
                maxLength={140}
                required
              />
              {err('name')}
            </div>

            <div>
              <span className="label">Product URL</span>
              <p className="rounded-lg bg-stone-50 px-3 py-2 font-mono text-xs text-ink-mute">
                tijaaret.com/product/{product?.slug ?? (slugify(name) || 'product-name')}
              </p>
              <p className="mt-1 text-xs text-ink-mute">
                {isEdit
                  ? 'The URL never changes after publishing — that keeps the listing’s search ranking.'
                  : 'Generated automatically. Duplicates get a numeric suffix.'}
              </p>
            </div>

            <div>
              <label htmlFor="categoryId" className="label">
                Category
              </label>
              <select
                id="categoryId"
                value={categoryId}
                onChange={(event) => {
                  setCategoryId(event.target.value);
                  setAttributes({});
                }}
                className="input"
                required
              >
                <option value="" disabled>
                  Choose a category
                </option>
                {categories.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.name}
                  </option>
                ))}
              </select>
              {err('categoryId')}
            </div>

            <div>
              <label htmlFor="shortDescription" className="label">
                Short description
              </label>
              <input
                id="shortDescription"
                value={shortDescription}
                onChange={(event) => setShortDescription(event.target.value)}
                className="input"
                placeholder="One line shown on cards and in search results"
                maxLength={200}
              />
              <p className="mt-1 text-xs text-ink-mute">{shortDescription.length}/200</p>
              {err('shortDescription')}
            </div>

            <div>
              <label htmlFor="description" className="label">
                Full description
              </label>
              <textarea
                id="description"
                value={description}
                onChange={(event) => setDescription(event.target.value)}
                rows={8}
                className="input resize-y"
                placeholder="Materials, dimensions, care instructions, what makes it different…"
                maxLength={8000}
              />
              <p className="mt-1 text-xs text-ink-mute">
                This text is used for the SEO description. Plain text — no HTML.
              </p>
              {err('description')}
            </div>
          </div>
        </section>

        {/* --------------------------- Attributes ---------------------------- */}
        <section className="card p-6">
          <h2 className="text-base font-bold text-ink">
            Specifications {category && <span className="text-ink-mute">· {category.name}</span>}
          </h2>
          <p className="mt-1 text-xs text-ink-mute">
            Fields change with the category and appear on the product page.
          </p>

          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            {attributeFields.map((field) => (
              <div key={field.key}>
                <label htmlFor={`attr-${field.key}`} className="label">
                  {field.label}
                </label>
                {field.options ? (
                  <select
                    id={`attr-${field.key}`}
                    value={attributes[field.key] ?? ''}
                    onChange={(event) =>
                      setAttributes((current) => ({ ...current, [field.key]: event.target.value }))
                    }
                    className="input"
                  >
                    <option value="">Select…</option>
                    {field.options.map((option) => (
                      <option key={option} value={option}>
                        {option}
                      </option>
                    ))}
                  </select>
                ) : (
                  <input
                    id={`attr-${field.key}`}
                    value={attributes[field.key] ?? ''}
                    onChange={(event) =>
                      setAttributes((current) => ({ ...current, [field.key]: event.target.value }))
                    }
                    className="input"
                    placeholder={field.placeholder}
                  />
                )}
              </div>
            ))}
          </div>
        </section>

        {/* ----------------------------- Images ------------------------------ */}
        <section className="card p-6">
          <h2 className="text-base font-bold text-ink">Images</h2>
          <p className="mt-1 text-xs text-ink-mute">
            Up to {MAX_PRODUCT_IMAGES} images. The first image is the main one — use the arrows to
            reorder by removing and re-adding.
          </p>

          <div className="mt-4 flex flex-wrap gap-3">
            {existingImages.map((src, index) => (
              <div
                key={src}
                className="relative h-24 w-24 overflow-hidden rounded-lg border border-stone-200"
              >
                <Image src={src} alt={`Product image ${index + 1}`} fill sizes="96px" className="object-cover" />
                {index === 0 && (
                  <span className="badge absolute left-1 top-1 bg-brand-600 text-white">Main</span>
                )}
                <button
                  type="button"
                  onClick={() => removeExisting(index)}
                  aria-label={`Remove image ${index + 1}`}
                  className="absolute right-1 top-1 grid h-6 w-6 place-items-center rounded-full bg-black/60 text-xs text-white"
                >
                  ✕
                </button>
              </div>
            ))}

            {newFiles.map((item, index) => (
              <div
                key={item.preview}
                className="relative h-24 w-24 overflow-hidden rounded-lg border border-dashed border-brand-300"
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={item.preview} alt={`New image ${index + 1}`} className="h-full w-full object-cover" />
                <span className="badge absolute left-1 top-1 bg-gold-500 text-ink">New</span>
                <button
                  type="button"
                  onClick={() => removeNew(index)}
                  aria-label={`Remove new image ${index + 1}`}
                  className="absolute right-1 top-1 grid h-6 w-6 place-items-center rounded-full bg-black/60 text-xs text-white"
                >
                  ✕
                </button>
              </div>
            ))}

            {totalImages < MAX_PRODUCT_IMAGES && (
              <label className="grid h-24 w-24 cursor-pointer place-items-center rounded-lg border border-dashed border-stone-300 text-center text-xs text-ink-mute hover:border-brand-400 hover:text-brand-700">
                <span>
                  + Add
                  <br />
                  image
                </span>
                <input
                  type="file"
                  accept="image/*"
                  multiple
                  className="hidden"
                  onChange={(event) => {
                    addFiles(event.target.files);
                    event.target.value = '';
                  }}
                />
              </label>
            )}
          </div>
          {err('images')}
        </section>

        {/* -------------------------- Trust markers --------------------------- */}
        <section className="card p-6">
          <h2 className="text-base font-bold text-ink">Trust details</h2>
          <p className="mt-1 text-xs text-ink-mute">
            Only declare what is true for this product. Buyers see exactly what you tick here.
          </p>

          <div className="mt-4 space-y-4">
            {food && (
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <span className="label">Dietary preference</span>
                  <div className="flex gap-2">
                    {(
                      [
                        { value: 'veg', label: 'Veg' },
                        { value: 'non_veg', label: 'Non-Veg' },
                        { value: 'na', label: 'Not applicable' },
                      ] as { value: VegChoice; label: string }[]
                    ).map((option) => (
                      <button
                        key={option.value}
                        type="button"
                        onClick={() => setIsVeg(option.value)}
                        aria-pressed={isVeg === option.value}
                        className={`rounded-lg border px-3 py-2 text-xs font-medium ${
                          isVeg === option.value
                            ? 'border-brand-600 bg-brand-50 text-brand-800'
                            : 'border-stone-300 bg-white text-ink-soft'
                        }`}
                      >
                        {option.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="flex items-end">
                  <label className="flex items-center gap-2 text-sm text-ink">
                    <input
                      type="checkbox"
                      checked={isHalal}
                      onChange={(event) => setIsHalal(event.target.checked)}
                      className="h-4 w-4 rounded border-stone-300 text-brand-600"
                    />
                    Halal certified product
                  </label>
                </div>
              </div>
            )}

            <label className="flex items-center gap-2 text-sm text-ink">
              <input
                type="checkbox"
                checked={isAlcoholFree}
                onChange={(event) => setIsAlcoholFree(event.target.checked)}
                className="h-4 w-4 rounded border-stone-300 text-brand-600"
              />
              Alcohol free
            </label>

            <div>
              <label htmlFor="certificationNote" className="label">
                Certification note (optional)
              </label>
              <input
                id="certificationNote"
                value={certificationNote}
                onChange={(event) => setCertificationNote(event.target.value)}
                className="input"
                placeholder="e.g. FSSAI Certified, ISI Marked"
                maxLength={160}
              />
              <p className="mt-1 text-xs text-ink-mute">
                Shown as a small badge. Leave empty if you have nothing to declare.
              </p>
            </div>
          </div>
        </section>

        {/* ---------------------- Local selling control ----------------------- */}
        <section className="card p-6">
          <h2 className="text-base font-bold text-ink">
            Where do you want to sell this product?
          </h2>
          <p className="mt-1 text-xs text-ink-mute">
            Choose All India for doorstep shipping, or a local option to meet buyers in your own
            city — pickup from your shop, or delivery you handle yourself.
          </p>

          <fieldset className="mt-4 space-y-2">
            <legend className="sr-only">Selling area</legend>
            {SELLING_TYPE_OPTIONS.map((option) => {
              const active = sellingType === option.value;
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
                    name="sellingType"
                    value={option.value}
                    checked={active}
                    onChange={() => setSellingType(option.value)}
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
          {err('sellingType')}

          {/* Smooth show/hide: the grid row collapses to 0fr when All India. */}
          <div
            className={`grid transition-all duration-300 ease-out ${
              localEnabled ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0'
            }`}
            aria-hidden={!localEnabled}
          >
            <div className="overflow-hidden">
              <div className="mt-5 grid gap-4 border-t border-stone-200 pt-5 sm:grid-cols-2">
                <div className="sm:col-span-2">
                  <label htmlFor="localAddress" className="label">
                    Local Pickup Address
                  </label>
                  <textarea
                    id="localAddress"
                    value={localAddress}
                    onChange={(event) => setLocalAddress(event.target.value)}
                    rows={3}
                    className="input resize-y"
                    placeholder="Shop No, Street, Area, City"
                    maxLength={400}
                    disabled={!localEnabled}
                  />
                  <p className="mt-1 text-xs text-ink-mute">
                    Shared only with buyers who ask for pickup details — never printed in the
                    public page.
                  </p>
                  {err('localAddress')}
                </div>

                <div>
                  <label htmlFor="localPhone" className="label">
                    Local Phone Number
                  </label>
                  <input
                    id="localPhone"
                    value={localPhone}
                    onChange={(event) => setLocalPhone(event.target.value)}
                    className="input"
                    inputMode="tel"
                    placeholder="For pickup coordination"
                    maxLength={20}
                    disabled={!localEnabled}
                  />
                  {err('localPhone')}
                </div>

                <div>
                  <label htmlFor="localCity" className="label">
                    City
                  </label>
                  <input
                    id="localCity"
                    value={localCity}
                    onChange={(event) => setLocalCity(event.target.value)}
                    className="input"
                    list="tijaaret-local-cities"
                    placeholder="e.g. Gurugram"
                    maxLength={60}
                    disabled={!localEnabled}
                  />
                  <datalist id="tijaaret-local-cities">
                    {LOCAL_CITIES.map((city) => (
                      <option key={city} value={city} />
                    ))}
                  </datalist>
                  <p className="mt-1 text-xs text-ink-mute">
                    Pre-filled from your store city. Buyers in this city can order.
                  </p>
                  {err('localCity')}
                </div>

                <div>
                  <label htmlFor="localDeliveryType" className="label">
                    Local Delivery Type
                  </label>
                  <select
                    id="localDeliveryType"
                    value={localDeliveryType}
                    onChange={(event) =>
                      setLocalDeliveryType(event.target.value as LocalDeliveryType | '')
                    }
                    className="input"
                    disabled={!localEnabled}
                  >
                    <option value="">Select…</option>
                    {DELIVERY_TYPE_OPTIONS.map((option) => (
                      <option key={option.value} value={option.value}>
                        {option.label}
                      </option>
                    ))}
                  </select>
                  {err('localDeliveryType')}
                </div>

                <div>
                  <label htmlFor="localDeliveryCharge" className="label">
                    Local Delivery Charge (₹)
                  </label>
                  <input
                    id="localDeliveryCharge"
                    type="number"
                    min={0}
                    step="1"
                    inputMode="numeric"
                    value={localDeliveryCharge}
                    onChange={(event) => setLocalDeliveryCharge(event.target.value)}
                    className="input"
                    placeholder="0"
                    disabled={!localEnabled}
                  />
                  <p className="mt-1 text-xs text-ink-mute">
                    {Number(localDeliveryCharge) > 0
                      ? `Buyers in ${localCity || 'your city'} pay ${formatPrice(
                          Number(localDeliveryCharge),
                        )} for seller delivery.`
                      : 'FREE for local buyers. Pickup from your shop is always free.'}
                  </p>
                  {err('localDeliveryCharge')}
                </div>

                <div>
                  <label htmlFor="localRadius" className="label">
                    Delivery Radius
                  </label>
                  <select
                    id="localRadius"
                    value={localRadius}
                    onChange={(event) => setLocalRadius(event.target.value as LocalRadius | '')}
                    className="input"
                    disabled={!localEnabled}
                  >
                    <option value="">Select…</option>
                    {RADIUS_OPTIONS.map((option) => (
                      <option key={option.value} value={option.value}>
                        {option.label}
                      </option>
                    ))}
                  </select>
                  {err('localRadius')}
                </div>

                <div className="sm:col-span-2">
                  <label className="flex items-start gap-2 text-sm text-ink">
                    <input
                      type="checkbox"
                      checked={hideAddressUntilOrder}
                      onChange={(event) => setHideAddressUntilOrder(event.target.checked)}
                      className="mt-0.5 h-4 w-4 rounded border-stone-300 text-brand-600"
                      disabled={!localEnabled}
                    />
                    <span>
                      Show only my city publicly. Hide full address until order is placed.
                      <span className="mt-0.5 block text-xs text-ink-mute">
                        {hideAddressUntilOrder
                          ? 'Shoppers see your city. The exact pickup point is shared with signed-in buyers.'
                          : 'Your full pickup address can be shown to any shopper who asks for pickup details.'}
                      </span>
                    </span>
                  </label>
                </div>
              </div>
            </div>
          </div>
        </section>
      </div>

      {/* ------------------------------- Sidebar ------------------------------- */}
      <aside className="space-y-6">
        <section className="card p-6">
          <h2 className="text-base font-bold text-ink">Pricing & stock</h2>

          <div className="mt-4 space-y-4">
            <div>
              <label htmlFor="price" className="label">
                Selling price (₹)
              </label>
              <input
                id="price"
                type="number"
                min={0}
                step="0.01"
                value={price}
                onChange={(event) => setPrice(event.target.value)}
                className="input"
                placeholder="0.00"
                required
              />
              {err('price')}
            </div>

            <div>
              <label htmlFor="mrp" className="label">
                MRP (₹)
              </label>
              <input
                id="mrp"
                type="number"
                min={0}
                step="0.01"
                value={mrp}
                onChange={(event) => setMrp(event.target.value)}
                className="input"
                placeholder="Optional"
              />
              {err('mrp')}
            </div>

            <div className="rounded-lg bg-gold-50 px-3 py-2 text-sm">
              <span className="text-ink-mute">Discount: </span>
              <span className="font-semibold text-gold-800">{discount}%</span>
              {Number(price) > 0 && (
                <span className="ml-2 text-xs text-ink-mute">{formatPrice(Number(price))}</span>
              )}
            </div>

            <div>
              <label htmlFor="shippingCharge" className="label">
                Shipping charge (₹)
              </label>
              <input
                id="shippingCharge"
                type="number"
                min={0}
                step="1"
                inputMode="numeric"
                value={shippingCharge}
                onChange={(event) => setShippingCharge(event.target.value)}
                className="input"
                placeholder="0"
              />
              <p className="mt-1 text-xs text-ink-mute">
                {Number(shippingCharge) > 0
                  ? `Buyers pay ${formatPrice(
                      Number(shippingCharge),
                    )} to ship this product. Charged once per product, not per unit.`
                  : 'Free shipping on this product. Local pickup is always free.'}
              </p>
              {err('shippingCharge')}
            </div>

            <div>
              <label htmlFor="stock" className="label">
                Stock quantity
              </label>
              <input
                id="stock"
                type="number"
                min={0}
                step={1}
                value={stock}
                onChange={(event) => setStock(event.target.value)}
                className="input"
                required
              />
              {err('stock')}
            </div>

            <label className="flex items-center gap-2 text-sm text-ink">
              <input
                type="checkbox"
                checked={isActive}
                onChange={(event) => setIsActive(event.target.checked)}
                className="h-4 w-4 rounded border-stone-300 text-brand-600"
              />
              Product is active
            </label>
          </div>
        </section>

        <section className="card p-6">
          <h2 className="text-base font-bold text-ink">Review status</h2>
          {isEdit && product ? (
            <p className="mt-2 text-sm leading-relaxed text-ink-soft">
              Current status:{' '}
              <span className="font-semibold capitalize">{product.approval_status}</span>
              {product.rejection_note && (
                <span className="mt-2 block rounded-lg bg-red-50 px-3 py-2 text-xs text-red-700">
                  {product.rejection_note}
                </span>
              )}
            </p>
          ) : (
            <p className="mt-2 text-sm leading-relaxed text-ink-soft">
              New listings are reviewed before going live.
            </p>
          )}
        </section>

        {error && (
          <p role="alert" className="rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700">
            {error}
          </p>
        )}

        <div className="flex flex-col gap-2">
          <button type="submit" disabled={pending} className="btn-primary w-full">
            {pending ? 'Saving…' : isEdit ? 'Save changes' : 'Submit for approval'}
          </button>
          <button
            type="button"
            onClick={() => router.push('/seller/dashboard/products')}
            className="btn-secondary w-full"
          >
            Cancel
          </button>
        </div>
      </aside>
    </form>
  );
}
