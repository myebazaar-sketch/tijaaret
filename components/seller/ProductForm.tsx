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

import { useEffect, useMemo, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import Image from 'next/image';
import Link from 'next/link';
import { checkProductSlug, saveProduct } from '@/lib/actions/seller';
import { BUCKETS, IMAGE_OPTIMISE_NOTE, MAX_PRODUCT_IMAGES, uploadImages, validateImageFile } from '@/lib/storage';
import {
  CONDITION_NOTE_PLACEHOLDER,
  categoryAllowsUsedItems,
  discountFromPrices,
  getAttributeFields,
  isFoodCategory,
} from '@/lib/catalog';
import {
  DELIVERY_TYPE_OPTIONS,
  LOCAL_CITIES,
  RADIUS_OPTIONS,
  SELLING_TYPE_OPTIONS,
  needsLocalDetails,
} from '@/lib/local';
import { formatPrice, preparationTimeLabel, slugify } from '@/lib/utils';
import {
  buildFocusKeyword,
  buildSeoDescription,
  buildSeoTags,
  buildSeoTitle,
} from '@/lib/seo-autofill';
import { parseYouTubeId, youtubeThumbnailUrl } from '@/lib/youtube';
import { RichTextEditor } from '@/components/seller/RichTextEditor';
import { ProductSeoSection } from '@/components/seller/ProductSeoSection';
import { SeoScoreCard } from '@/components/seller/SeoScoreCard';
import type {
  CategorySummary,
  ItemCondition,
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
  storeName,
  categories,
  product,
  defaults,
  initialCondition = 'new',
  storeHasAddress = true,
}: {
  userId: string;
  storeName: string;
  categories: CategorySummary[];
  product?: ProductWithRelations | null;
  /** Pre-fills "where do you want to sell this product?" from store settings. */
  defaults?: SellingDefaults;
  /** 'used' when opened from the used-item dashboard route. */
  initialCondition?: ItemCondition;
  /** False = the store has no pickup address yet, so used listings are blocked. */
  storeHasAddress?: boolean;
}) {
  const router = useRouter();
  const isEdit = Boolean(product);

  const [name, setName] = useState(product?.name ?? '');
  const [slug, setSlug] = useState(product?.slug ?? '');
  const [slugTouched, setSlugTouched] = useState(Boolean(product));
  const [slugError, setSlugError] = useState<string | undefined>();
  const [slugChecking, setSlugChecking] = useState(false);
  // New product or pre-owned? Used listings live on /used and skip the cart.
  const [itemCondition, setItemCondition] = useState<ItemCondition>(
    product?.item_condition ?? initialCondition,
  );
  const [conditionNote, setConditionNote] = useState(product?.condition_note ?? '');
  const isUsed = itemCondition === 'used';
  const [categoryId, setCategoryId] = useState(
    product?.category_id ?? categories[0]?.id ?? '',
  );
  const [price, setPrice] = useState(product ? String(product.price) : '');
  const [mrp, setMrp] = useState(product?.mrp ? String(product.mrp) : '');
  const [stock, setStock] = useState(
    product ? String(product.stock) : initialCondition === 'used' ? '1' : '0',
  );
  const [shortDescription, setShortDescription] = useState(product?.short_description ?? '');
  const [description, setDescription] = useState(product?.description ?? '');
  const [attributes, setAttributes] = useState<Record<string, string>>(
    (product?.attributes as Record<string, string> | undefined) ?? {},
  );

  // ------------------------------- SEO state --------------------------------
  const [focusKeyword, setFocusKeyword] = useState(product?.focus_keyword ?? '');
  const [seoTitle, setSeoTitle] = useState(product?.seo_title ?? '');
  const [seoDescription, setSeoDescription] = useState(product?.seo_description ?? '');
  const [tags, setTags] = useState<string[]>(product?.tags ?? []);
  // Autofill keeps writing until the seller edits that field themselves.
  const [focusKeywordTouched, setFocusKeywordTouched] = useState(
    Boolean(product?.focus_keyword),
  );
  const [seoTitleTouched, setSeoTitleTouched] = useState(Boolean(product?.seo_title));
  const [seoDescriptionTouched, setSeoDescriptionTouched] = useState(
    Boolean(product?.seo_description),
  );
  const [tagsTouched, setTagsTouched] = useState(Boolean(product?.tags?.length));

  const [isHalal, setIsHalal] = useState(product?.is_halal ?? false);
  const [isVeg, setIsVeg] = useState<VegChoice>((product?.is_veg as VegChoice) ?? 'na');
  const [isAlcoholFree, setIsAlcoholFree] = useState(product?.is_alcohol_free ?? false);
  const [certificationNote, setCertificationNote] = useState(product?.certification_note ?? '');
  const [isActive, setIsActive] = useState(product?.is_active ?? true);

  const [existingImages, setExistingImages] = useState<string[]>(product?.images ?? []);
  const [newFiles, setNewFiles] = useState<{ file: File; preview: string }[]>([]);
  const [videoUrl, setVideoUrl] = useState(product?.video_url ?? '');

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
  // ONE delivery price for the listing. 0 is meaningful (free), so keep the raw
  // string. Global = shipping, Local = seller delivery; pickup is always free.
  const [deliveryCharge, setDeliveryCharge] = useState(
    product ? String(Number(product.delivery_charge ?? 0)) : '0',
  );
  // Optional dispatch time in days. Blank = not declared, '0' = same day.
  const [preparationDays, setPreparationDays] = useState(
    product?.preparation_days === null || product?.preparation_days === undefined
      ? ''
      : String(product.preparation_days),
  );
  // "Show only my city publicly" is the privacy-first default, so it maps to
  // show_address_publicly = false.
  const [hideAddressUntilOrder, setHideAddressUntilOrder] = useState(
    product ? !product.show_address_publicly : true,
  );

  const localEnabled = isUsed || needsLocalDetails(sellingType);

  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [pending, startTransition] = useTransition();

  // Food / medicine / health-care shelves can never hold a used item.
  const allowedCategories = useMemo(
    () =>
      isUsed
        ? categories.filter((item) => categoryAllowsUsedItems(item.slug, item.name))
        : categories,
    [categories, isUsed],
  );
  const hiddenCategoryCount = categories.length - allowedCategories.length;

  const category = categories.find((item) => item.id === categoryId) ?? null;
  const attributeFields = useMemo(() => getAttributeFields(category?.slug), [category?.slug]);
  const food = !isUsed && isFoodCategory(category?.slug);

  // When the seller switches to "Used", move off a blocked category (e.g. a
  // food shelf they had selected) and make sure there is always a valid one.
  useEffect(() => {
    if (!isUsed) return;
    const allowed = allowedCategories.some((item) => item.id === categoryId);
    if (!allowed) {
      setCategoryId(allowedCategories[0]?.id ?? '');
      setAttributes({});
    }
  }, [isUsed, allowedCategories, categoryId]);

  // Weight/size from the category specs is used in the auto SEO title.
  const weight = useMemo(() => {
    const keys = ['net_weight', 'weight', 'size', 'volume', 'quantity', 'pack_size'];
    for (const key of keys) {
      const value = attributes[key]?.trim();
      if (value) return value;
    }
    return '';
  }, [attributes]);

  // Auto-slug until the seller edits it manually.
  useEffect(() => {
    if (!slugTouched) setSlug(slugify(name));
  }, [name, slugTouched]);

  // One keyword per listing, derived from the title until the seller overrides it.
  useEffect(() => {
    if (focusKeywordTouched) return;
    setFocusKeyword(buildFocusKeyword({ name, weight }));
  }, [name, weight, focusKeywordTouched]);

  // Auto SEO title: "[Name] - [Size] | [Store] on Tijaaret", clamped to 60.
  useEffect(() => {
    if (seoTitleTouched) return;
    setSeoTitle(buildSeoTitle({ name, weight, storeName }));
  }, [name, weight, storeName, seoTitleTouched]);

  // Auto SEO description: keyword first, seller's line, then trust/CTA copy.
  useEffect(() => {
    if (seoDescriptionTouched) return;
    setSeoDescription(
      buildSeoDescription({
        name,
        weight,
        shortDescription,
        categoryName: category?.name,
        storeName,
        city: localCity,
        used: isUsed,
      }),
    );
  }, [
    name,
    weight,
    shortDescription,
    category?.name,
    storeName,
    localCity,
    isUsed,
    seoDescriptionTouched,
  ]);

  // Related searches, derived from the title until the seller edits them.
  useEffect(() => {
    if (tagsTouched) return;
    setTags(buildSeoTags({ name, weight, categoryName: category?.name, used: isUsed }));
  }, [name, weight, category?.name, isUsed, tagsTouched]);

  // Debounced duplicate-slug check against the database.
  useEffect(() => {
    const value = slug.trim();
    if (!value) {
      // Empty means "generate from the product name" on the server.
      setSlugError(undefined);
      setSlugChecking(false);
      return;
    }
    if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(value)) {
      setSlugError('Use lowercase letters, numbers and hyphens only.');
      setSlugChecking(false);
      return;
    }
    if (value === product?.slug) {
      setSlugError(undefined);
      setSlugChecking(false);
      return;
    }

    let cancelled = false;
    setSlugChecking(true);
    const timer = setTimeout(async () => {
      try {
        const result = await checkProductSlug(value, product?.id);
        if (cancelled) return;
        setSlugError(
          result.available ? undefined : 'This URL is already used by another product.',
        );
      } catch {
        if (!cancelled) setSlugError(undefined);
      } finally {
        if (!cancelled) setSlugChecking(false);
      }
    }, 450);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [slug, product?.id, product?.slug]);

  const discount = discountFromPrices(Number(price) || 0, mrp ? Number(mrp) : null);
  const preparationLabel = preparationTimeLabel(
    preparationDays.trim() === '' ? null : Number(preparationDays),
  );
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

    if (isUsed && !storeHasAddress) {
      setError('Add your store pickup address in Store Settings before listing a used item.');
      return;
    }
    if (isUsed && (!localCity.trim() || !localAddress.trim() || !localPhone.trim())) {
      setError('Add the pickup city, address and phone number for this used item.');
      return;
    }
    if (slugError) {
      setError(slugError);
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
    if (videoUrl.trim() && !parseYouTubeId(videoUrl)) {
      setError('Paste a valid YouTube video or Shorts link.');
      return;
    }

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
          slug,
          categoryId,
          price: Number(price) || 0,
          mrp: mrp ? Number(mrp) : null,
          stock: Number(stock) || 0,
          shortDescription,
          description,
          focusKeyword,
          seoTitle,
          seoDescription,
          tags,
          videoUrl,
          images,
          attributes: cleanAttributes,
          isHalal: food ? isHalal : false,
          isVeg: food ? isVeg : 'na',
          isAlcoholFree: isUsed ? false : isAlcoholFree,
          certificationNote: isUsed ? '' : certificationNote,
          isActive,
          sellingType: isUsed ? 'local_only' : sellingType,
          localCity: localEnabled ? localCity : '',
          localAddress: localEnabled ? localAddress : '',
          localPhone: localEnabled ? localPhone : '',
          localDeliveryType: isUsed ? 'pickup_only' : localEnabled ? localDeliveryType || null : null,
          localRadius: isUsed ? 'city_only' : localEnabled ? localRadius || null : null,
          deliveryCharge: isUsed ? 0 : Number(deliveryCharge) || 0,
          preparationDays:
            isUsed || preparationDays.trim() === '' ? null : Number(preparationDays),
          showAddressPublicly: isUsed ? false : localEnabled ? !hideAddressUntilOrder : false,
          itemCondition,
          conditionNote: isUsed ? conditionNote : '',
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

  /** Rebuild every SEO field from the current title (explicit seller action). */
  function autofillSeo() {
    setFocusKeywordTouched(false);
    setSeoTitleTouched(false);
    setSeoDescriptionTouched(false);
    setTagsTouched(false);

    setFocusKeyword(buildFocusKeyword({ name, weight }));
    setSeoTitle(buildSeoTitle({ name, weight, storeName }));
    setSeoDescription(
      buildSeoDescription({
        name,
        weight,
        shortDescription,
        categoryName: category?.name,
        storeName,
        city: localCity,
        used: isUsed,
      }),
    );
    setTags(buildSeoTags({ name, weight, categoryName: category?.name, used: isUsed }));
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
        {/* ---------------------------- Listing type -------------------------- */}
        <section className="card p-6">
          <h2 className="text-base font-bold text-ink">What are you listing?</h2>
          <p className="mt-1 text-xs text-ink-mute">
            Used items go to the separate <span className="font-semibold">Used items</span>{' '}
            marketplace. They are pickup-only, show your city, and have a comment thread instead of
            a cart.
          </p>

          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            {(
              [
                { value: 'new', label: 'New product', hint: 'Regular catalogue listing' },
                { value: 'used', label: 'Used item', hint: 'Second-hand, local pickup' },
              ] as { value: ItemCondition; label: string; hint: string }[]
            ).map((option) => {
              const active = itemCondition === option.value;
              const disabled = option.value === 'used' && !storeHasAddress;
              return (
                <button
                  key={option.value}
                  type="button"
                  disabled={disabled}
                  onClick={() => {
                    setItemCondition(option.value);
                    if (option.value === 'used') {
                      setSellingType('local_only');
                      if (!stock || Number(stock) < 1) setStock('1');
                    }
                  }}
                  aria-pressed={active}
                  className={`rounded-xl border px-4 py-3 text-left transition-colors ${
                    active
                      ? 'border-brand-600 bg-brand-50'
                      : 'border-stone-300 bg-white hover:border-brand-300'
                  } ${disabled ? 'cursor-not-allowed opacity-60' : ''}`}
                >
                  <span className="block text-sm font-semibold text-ink">{option.label}</span>
                  <span className="mt-0.5 block text-xs text-ink-mute">
                    {disabled ? 'Add your store pickup address first' : option.hint}
                  </span>
                </button>
              );
            })}
          </div>

          {!storeHasAddress && (
            <p className="mt-3 rounded-lg bg-gold-50 px-3 py-2 text-xs text-gold-800">
              Used listings need a pickup address on file.{' '}
              <Link href="/seller/dashboard/settings" className="font-semibold underline">
                Add it in Store Settings
              </Link>{' '}
              to unlock this option.
            </p>
          )}

          {isUsed && (
            <p className="mt-3 rounded-lg border border-brand-200 bg-brand-50 px-3 py-2 text-xs leading-relaxed text-brand-800">
              Food, medicine and health-care products cannot be sold as used. Buyers collect the
              item in person — there is no shipping and no online payment.
            </p>
          )}
        </section>

        <section className="card p-6">
          <h2 className="text-base font-bold text-ink">Basics</h2>
          <div className="mt-4 space-y-4">
            <div>
              <label htmlFor="name" className="label">
                {isUsed ? 'Item name' : 'Product name'}
              </label>
              <input
                id="name"
                value={name}
                onChange={(event) => setName(event.target.value)}
                className="input"
                placeholder={isUsed ? 'e.g. Wooden study table, 3 years old' : 'e.g. Oud Attar 12ml'}
                maxLength={140}
                required
              />
              {err('name')}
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
                {allowedCategories.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.name}
                  </option>
                ))}
              </select>
              {isUsed && hiddenCategoryCount > 0 && (
                <p className="mt-1 text-xs text-ink-mute">
                  {hiddenCategoryCount} food, medicine and health-care{' '}
                  {hiddenCategoryCount === 1 ? 'category is' : 'categories are'} hidden for used
                  items.
                </p>
              )}
              {err('categoryId')}
            </div>

            {isUsed && (
              <div>
                <label htmlFor="conditionNote" className="label">
                  Condition details
                </label>
                <textarea
                  id="conditionNote"
                  value={conditionNote}
                  onChange={(event) => setConditionNote(event.target.value)}
                  rows={3}
                  maxLength={500}
                  className="input resize-y"
                  placeholder={CONDITION_NOTE_PLACEHOLDER}
                />
                <p className="mt-1 text-xs text-ink-mute">
                  Honest details build trust — age, wear, what is included. Shown on the listing.
                </p>
                {err('conditionNote')}
              </div>
            )}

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
              <RichTextEditor
                value={description}
                onChange={setDescription}
                placeholder="Describe your product… Benefits, How to Use, Ingredients, etc."
              />
              <p className="mt-1 text-xs text-ink-mute">
                Use headings and bullet points — buyers can scan benefits, usage and ingredients.
              </p>
              {err('description')}
            </div>
          </div>
        </section>

        {/* ------------------------------- SEO ------------------------------- */}
        <ProductSeoSection
          name={name}
          categoryName={category?.name ?? ''}
          storeName={storeName}
          weight={weight}
          slug={slug}
          onSlugChange={(value) => {
            setSlugTouched(true);
            setSlugError(undefined);
            setSlug(value);
          }}
          slugError={slugError}
          slugChecking={slugChecking}
          isUsed={isUsed}
          onAutofillFromTitle={autofillSeo}
          focusKeyword={focusKeyword}
          onFocusKeywordChange={(value) => {
            setFocusKeywordTouched(true);
            setFocusKeyword(value);
          }}
          seoTitle={seoTitle}
          onSeoTitleChange={(value) => {
            setSeoTitleTouched(true);
            setSeoTitle(value);
          }}
          seoDescription={seoDescription}
          onSeoDescriptionChange={(value) => {
            setSeoDescriptionTouched(true);
            setSeoDescription(value);
          }}
          tags={tags}
          onTagsChange={(value) => {
            setTagsTouched(true);
            setTags(value);
          }}
        />

        {/* --------------------------- Attributes ---------------------------- */}
        <section className="card p-6">
          <h2 className="text-base font-bold text-ink">
            Specifications {category && <span className="text-ink-mute">· {category.name}</span>}
          </h2>
          <p className="mt-1 text-xs text-ink-mute">
            Fields change with the category and appear on the product page.
            <span className="ml-1">Fields marked * are required.</span>
          </p>

          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            {attributeFields.map((field) => (
              <div key={field.key}>
                <label htmlFor={`attr-${field.key}`} className="label">
                  {field.label}
                  {field.required && (
                    <span className="ml-0.5 text-red-600" aria-hidden>
                      *
                    </span>
                  )}
                </label>
                {field.options ? (
                  <select
                    id={`attr-${field.key}`}
                    value={attributes[field.key] ?? ''}
                    onChange={(event) =>
                      setAttributes((current) => ({ ...current, [field.key]: event.target.value }))
                    }
                    className="input"
                    required={field.required}
                    aria-required={field.required || undefined}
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
                    required={field.required}
                    aria-required={field.required || undefined}
                  />
                )}
                {err(field.key)}
              </div>
            ))}
          </div>
        </section>

        {/* ----------------------------- Images ------------------------------ */}
        <section className="card p-6">
          <h2 className="text-base font-bold text-ink">Images</h2>
          <p className="mt-1 text-xs text-ink-mute">
            Up to {MAX_PRODUCT_IMAGES} images. The first image is the main one — use the arrows to
            reorder by removing and re-adding. {IMAGE_OPTIMISE_NOTE}
          </p>

          <div className="mt-4 flex flex-wrap gap-3">
            {existingImages.map((src, index) => (
              <div
                key={src}
                className="relative h-24 w-24 overflow-hidden rounded-lg border border-stone-200 bg-stone-50"
              >
                <Image src={src} alt={`Product image ${index + 1}`} fill sizes="96px" className="object-contain p-1" />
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
                className="relative h-24 w-24 overflow-hidden rounded-lg border border-dashed border-brand-300 bg-stone-50"
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={item.preview} alt={`New image ${index + 1}`} className="h-full w-full object-contain p-1" />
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

          {/* ------------------------- YouTube video ------------------------- */}
          <div className="mt-6 rounded-xl border border-stone-200 bg-stone-50 p-4">
            <label htmlFor="videoUrl" className="label">
              YouTube video (optional)
            </label>
            <input
              id="videoUrl"
              value={videoUrl}
              onChange={(event) => setVideoUrl(event.target.value)}
              className={`input ${videoUrl.trim() && !parseYouTubeId(videoUrl) ? 'border-red-500' : ''}`}
              placeholder="https://www.youtube.com/watch?v=… or https://youtube.com/shorts/…"
              maxLength={300}
            />
            <p className="mt-1 text-xs text-ink-mute">
              Normal videos and Shorts both work. The video appears inside the product image area,
              with its own thumbnail.
            </p>
            {videoUrl.trim() && !parseYouTubeId(videoUrl) && (
              <p className="mt-1 text-xs text-red-600" role="alert">
                Paste a valid YouTube video or Shorts link.
              </p>
            )}

            {parseYouTubeId(videoUrl) && youtubeThumbnailUrl(videoUrl) && (
              <div className="mt-3 flex items-center gap-3 rounded-lg border border-stone-200 bg-white p-2">
                <span className="relative h-16 w-28 shrink-0 overflow-hidden rounded bg-stone-100">
                  <Image
                    src={youtubeThumbnailUrl(videoUrl) as string}
                    alt="YouTube video thumbnail"
                    fill
                    sizes="112px"
                    className="object-cover"
                  />
                  <span
                    className="absolute inset-0 grid place-items-center bg-black/20"
                    aria-hidden
                  >
                    <span className="grid h-7 w-7 place-items-center rounded-full bg-white/90 text-[10px] text-ink">
                      ▶
                    </span>
                  </span>
                </span>
                <span className="min-w-0">
                  <span className="block text-xs font-semibold text-ink">Video ready</span>
                  <span className="block truncate text-xs text-ink-mute">
                    youtu.be/{parseYouTubeId(videoUrl)}
                  </span>
                  <button
                    type="button"
                    onClick={() => setVideoUrl('')}
                    className="mt-1 text-xs font-semibold text-red-600 hover:underline"
                  >
                    Remove video
                  </button>
                </span>
              </div>
            )}
            {err('videoUrl')}
          </div>

          {err('images')}
        </section>

        {/* -------------------------- Trust markers --------------------------- */}
        {!isUsed && (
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
                    Halal
                    <span className="text-xs text-ink-mute">
                      (shows a Halal bubble on the listing)
                    </span>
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
        )}

        {/* ---------------------- Local selling control ----------------------- */}
        <section className="card p-6">
          <h2 className="text-base font-bold text-ink">
            {isUsed
              ? 'Where can buyers collect this item?'
              : 'Where do you want to sell this product?'}
          </h2>
          <p className="mt-1 text-xs text-ink-mute">
            {isUsed
              ? 'Used items are pickup only. Your city appears in the Used items filters; the exact address and phone are shared with signed-in buyers after they ask.'
              : 'Choose All India for doorstep shipping, or a local option to meet buyers in your own city — pickup from your shop, or delivery you handle yourself.'}
          </p>

          {!isUsed && (
            <>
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
            </>
          )}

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
                    {isUsed ? 'Pickup address' : 'Local Pickup Address'}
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
                    {isUsed ? 'Contact phone number' : 'Local Phone Number'}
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

                {!isUsed && (
                  <>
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
                  </>
                )}

                {isUsed ? (
                  <p className="sm:col-span-2 rounded-lg bg-stone-50 px-3 py-2 text-xs text-ink-mute">
                    Your city is public on the Used items page. The exact address and phone are
                    only shared with signed-in buyers who ask for them.
                  </p>
                ) : (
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
                )}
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

            {!isUsed && (
              <>
                {localEnabled ? (
                  <div>
                    <label htmlFor="deliveryCharge" className="label">
                      Local delivery charge (₹)
                    </label>
                    <input
                      id="deliveryCharge"
                      type="number"
                      min={0}
                      step="1"
                      inputMode="numeric"
                      value={deliveryCharge}
                      onChange={(event) => setDeliveryCharge(event.target.value)}
                      className="input"
                      placeholder="0"
                    />
                    <p className="mt-1 text-xs text-ink-mute">
                      {Number(deliveryCharge) > 0
                        ? `Buyers in ${localCity || 'your city'} pay ${formatPrice(Number(deliveryCharge))} for seller delivery. Pickup from your shop is always free.`
                        : 'Free seller delivery in your city. Pickup from your shop is always free.'}
                    </p>
                    {err('deliveryCharge')}
                  </div>
                ) : (
                  <div className="rounded-lg border border-stone-200 bg-stone-50 px-3 py-2.5 text-xs leading-relaxed text-ink-mute">
                    <p className="font-semibold text-ink">Shipping charges</p>
                    <p className="mt-0.5">
                      Standard shipping is set once in{' '}
                      <Link href="/seller/dashboard/settings" className="font-semibold text-brand-700 underline">
                        Store settings → Shipping charges
                      </Link>{' '}
                      and calculated on your store&apos;s cart value — not per product.
                    </p>
                  </div>
                )}

                <div>
                  <label htmlFor="preparationDays" className="label">
                    Preparation time (optional)
                  </label>
                  <div className="flex items-center gap-2">
                    <input
                      id="preparationDays"
                      type="number"
                      min={0}
                      max={60}
                      step={1}
                      inputMode="numeric"
                      value={preparationDays}
                      onChange={(event) => setPreparationDays(event.target.value)}
                      className="input w-24"
                      placeholder="e.g. 3"
                    />
                    <span className="text-sm text-ink-soft">days</span>
                  </div>
                  <p className="mt-1 text-xs text-ink-mute">
                    {preparationLabel
                      ? `Buyers will see “${preparationLabel}” next to the price. Use 0 only if you really dispatch the same day.`
                      : 'How many days you need to pack the order before it is dispatched. Leave empty if you do not want to promise a time.'}
                  </p>
                  {err('preparationDays')}
                </div>
              </>
            )}

            <div>
              <label htmlFor="stock" className="label">
                {isUsed ? 'Quantity available' : 'Stock quantity'}
              </label>
              <input
                id="stock"
                type="number"
                min={isUsed ? 1 : 0}
                step={1}
                value={stock}
                onChange={(event) => setStock(event.target.value)}
                className="input"
                required
              />
              {isUsed && (
                <p className="mt-1 text-xs text-ink-mute">
                  Most used items are a single piece. Keep it at 1 unless you have more identical
                  units.
                </p>
              )}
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

        <SeoScoreCard
          focusKeyword={focusKeyword}
          seoTitle={seoTitle}
          seoDescription={seoDescription}
          slug={slug}
          descriptionHtml={description}
        />

        <section className="card p-6">
          <h2 className="text-base font-bold text-ink">Review status</h2>
          {isEdit && product ? (
            <div className="mt-2 space-y-2 text-sm leading-relaxed text-ink-soft">
              <p>
                Current status:{' '}
                <span className="font-semibold capitalize">{product.approval_status}</span>
              </p>
              {product.admin_note && (
                <p className="rounded-lg bg-gold-50 px-3 py-2 text-xs text-gold-800">
                  <span className="font-semibold">Note from the review team:</span>{' '}
                  {product.admin_note}
                </p>
              )}
              {product.rejection_note && (
                <p className="rounded-lg bg-red-50 px-3 py-2 text-xs text-red-700">
                  {product.rejection_note}
                </p>
              )}
              {product.approval_status === 'approved' && (
                <p className="text-xs text-ink-mute">
                  Saving changes sends this live listing back for a quick re-review — it stays
                  hidden from buyers until it is approved again. Pausing or resuming it does not.
                </p>
              )}
              {product.approval_status === 'rejected' && (
                <p className="text-xs text-ink-mute">
                  Saving your changes resubmits this listing for review.
                </p>
              )}
            </div>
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
            {pending
              ? 'Saving…'
              : isEdit
                ? 'Save changes'
                : isUsed
                  ? 'Submit used item for approval'
                  : 'Submit for approval'}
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
