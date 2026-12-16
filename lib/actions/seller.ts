'use server';

/**
 * Seller mutations.
 *
 * A "use server" module may only export async functions, so all payload types
 * live in `lib/types.ts`.
 *
 * Security model: every write goes through the *user-scoped* client, so RLS and
 * the guard triggers decide what is allowed. Sellers can never approve their own
 * store or listings — those columns are forced by database triggers.
 */

import { revalidatePath } from 'next/cache';
import { after } from 'next/server';
import { z } from 'zod';
import { createSupabaseAdminClient } from '@/lib/supabaseAdmin';
import { createSupabaseServerClient, type DbClient } from '@/lib/supabaseServer';
import { env, isSupabaseConfigured } from '@/lib/env';
import { getCurrentSeller, getCurrentUser } from '@/lib/auth/session';
import { emailOrderStatus, emailOrderTracking } from '@/lib/email/order-emails';
import { categoryAllowsUsedItems, getAttributeFields } from '@/lib/catalog';
import { needsLocalDetails } from '@/lib/local';
import { sellerHasListingAddress } from '@/lib/used';
import { SELLER_TRANSITIONS } from '@/lib/order-flow';
import { isValidUpiId, normalizeUpiId } from '@/lib/payments';
import { normalizeWhatsAppPhone } from '@/lib/whatsapp';
import { plainTextFromHtml, sanitizeProductHtml } from '@/lib/rich-text';
import { slugify } from '@/lib/utils';
import { parseYouTubeId, youtubeWatchUrl } from '@/lib/youtube';
import type {
  ActionResult,
  OrderStatus,
  PaymentStatus,
  ProductInput,
  StoreRegisterInput,
  StoreSettingsInput,
} from '@/lib/types';

// Typed as the error variant only, so it is assignable to every ActionResult<T>.
const NOT_CONNECTED = {
  ok: false as const,
  error: 'The marketplace database is not connected yet. Add your Supabase keys and retry.',
};

/* -------------------------------------------------------------------------- */
/*  Helpers                                                                   */
/* -------------------------------------------------------------------------- */

/**
 * Finds a free slug. Uses the service-role client when available because RLS
 * hides drafts/unapproved rows from the anon client (which would make an
 * "available" answer wrong).
 */
async function slugIsTaken(db: DbClient, table: string, column: string, slug: string) {
  const { data, error } = await db.from(table).select('id').eq(column, slug).limit(1);
  if (error) return false;
  return (data ?? []).length > 0;
}

async function uniqueSlug(
  privilegedDb: DbClient | null,
  userDb: DbClient,
  table: string,
  column: string,
  base: string,
): Promise<string> {
  const db = privilegedDb ?? userDb;
  const root = slugify(base) || 'item';

  let candidate = root;
  for (let i = 2; i <= 50; i += 1) {
    if (!(await slugIsTaken(db, table, column, candidate))) return candidate;
    candidate = `${root}-${i}`;
  }
  return `${root}-${Date.now()}`;
}

function privilegedClient(): DbClient | null {
  if (!env.serviceRoleKey) return null;
  try {
    return createSupabaseAdminClient();
  } catch {
    return null;
  }
}

function firstIssue(error: z.ZodError): { message: string; fieldErrors: Record<string, string> } {
  const fieldErrors: Record<string, string> = {};
  for (const issue of error.issues) {
    const key = String(issue.path[0] ?? 'form');
    fieldErrors[key] ??= issue.message;
  }
  return { message: error.issues[0]?.message ?? 'Please check the form.', fieldErrors };
}

/**
 * Public pages are ISR-cached — the product page for 15 minutes. Without this,
 * a seller who changes the price, the selling type or the local delivery charge
 * keeps showing buyers the OLD data, and the cart is filled with a stale
 * snapshot that checkout then rejects.
 */
function revalidateProductSurfaces(): void {
  revalidatePath('/');
  revalidatePath('/search');
  revalidatePath('/used');
  revalidatePath('/category/[slug]', 'page');
  revalidatePath('/city/[city]', 'page');
  revalidatePath('/seller/[store_slug]', 'page');
  revalidatePath('/product/[slug]', 'page');
}

/**
 * True when the write failed *only* because `products.preparation_days` is not
 * in the database yet (supabase/product-preparation-time.sql not applied).
 */
function missingPreparationColumn(error: { code?: string; message?: string } | null): boolean {
  return Boolean(error?.code === '42703' && /preparation_days/i.test(error.message ?? ''));
}

/** True when the write failed only because supabase/used-items.sql is not applied. */
function missingUsedColumns(error: { code?: string; message?: string } | null): boolean {
  return Boolean(error?.code === '42703' && /(item_condition|condition_note)/i.test(error.message ?? ''));
}

const USED_ITEMS_NOT_ENABLED =
  'Used listings are not enabled on this database yet. Apply supabase/used-items.sql and try again.';

/** Copy of the payload with optional columns removed for the retry path. */
function withoutOptionalColumns(
  payload: Record<string, unknown>,
  drop: { preparation: boolean; used: boolean },
): Record<string, unknown> {
  const clone = { ...payload };
  if (drop.preparation) delete clone.preparation_days;
  if (drop.used) {
    delete clone.item_condition;
    delete clone.condition_note;
  }
  return clone;
}

/* -------------------------------------------------------------------------- */
/*  1. Store registration                                                     */
/* -------------------------------------------------------------------------- */

const storeSchema = z.object({
  storeName: z.string().trim().min(3, 'Store name must be at least 3 characters.').max(80),
  storeSlug: z
    .string()
    .trim()
    .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'Use lowercase letters, numbers and single hyphens.'),
  ownerName: z.string().trim().min(2, 'Owner name is required.').max(80),
  phone: z
    .string()
    .trim()
    .regex(/^[+]?[0-9\s-]{8,15}$/, 'Enter a valid phone number.'),
  email: z.string().trim().email('Enter a valid email address.'),
  city: z.string().trim().min(2, 'City is required.').max(60),
  state: z.string().trim().min(2, 'State is required.').max(60),
  description: z.string().trim().min(20, 'Write at least 20 characters.').max(2000),
  logo: z.string().trim().min(1, 'Upload a store logo.'),
  banner: z.string().trim().min(1, 'Upload a store banner.'),
  gst: z.string().trim().max(20).optional().default(''),
  fssai: z.string().trim().max(20).optional().default(''),
});

/** Live availability check used by the registration form (debounced). */
export async function checkStoreSlug(rawSlug: string): Promise<{ available: boolean }> {
  if (!isSupabaseConfigured) return { available: false };

  const slug = slugify(rawSlug ?? '');
  if (!slug) return { available: false };

  const db = privilegedClient() ?? (await createSupabaseServerClient());
  const taken = await slugIsTaken(db, 'sellers', 'store_slug', slug);
  return { available: !taken };
}

export async function registerStore(
  input: StoreRegisterInput,
): Promise<ActionResult<{ storeSlug: string }>> {
  if (!isSupabaseConfigured) return NOT_CONNECTED;

  const user = await getCurrentUser();
  if (!user) return { ok: false, error: 'Please sign in before opening a store.' };

  const existing = await getCurrentSeller();
  if (existing) {
    return { ok: false, error: 'You already have a store. Redirecting to your dashboard…' };
  }

  const parsed = storeSchema.safeParse(input);
  if (!parsed.success) {
    const { message, fieldErrors } = firstIssue(parsed.error);
    return { ok: false, error: message, fieldErrors };
  }

  const data = parsed.data;
  const db = await createSupabaseServerClient();
  const slug = await uniqueSlug(privilegedClient(), db, 'sellers', 'store_slug', data.storeSlug);

  const { error } = await db.from('sellers').insert({
    user_id: user.id,
    store_name: data.storeName,
    store_slug: slug,
    owner_name: data.ownerName,
    description: data.description,
    logo: data.logo,
    banner: data.banner,
    city: data.city,
    state: data.state,
    gst: data.gst || null,
    fssai: data.fssai || null,
  });

  if (error) {
    // 23505 = unique violation (someone took the slug in the last second).
    if (error.code === '23505') {
      return {
        ok: false,
        error: 'That store URL is already taken.',
        fieldErrors: { storeSlug: 'This store URL is already in use.' },
      };
    }
    return { ok: false, error: error.message };
  }

  // Promote a *buyer* account to seller and store the owner's display name.
  // The `guard_profile_role` trigger explicitly allows buyer -> seller.
  //
  // The `role = 'buyer'` filter matters: an admin who opens a store (or a seller
  // re-submitting) keeps their role. Seller access is granted by the `sellers`
  // row, not by the profile role, and `middleware.ts` lets admins into
  // /seller/dashboard — so "admin + seller" is a valid combination.
  await db
    .from('profiles')
    .update({ name: data.ownerName, role: 'seller' })
    .eq('id', user.id)
    .eq('role', 'buyer');

  revalidatePath('/seller/dashboard');
  revalidatePath('/');
  return { ok: true, data: { storeSlug: slug } };
}

/* -------------------------------------------------------------------------- */
/*  2. Store settings                                                         */
/* -------------------------------------------------------------------------- */

const settingsSchema = storeSchema
  .omit({ storeSlug: true, email: true })
  .extend({
    // Logo/banner may be kept as-is when the seller does not re-upload.
    logo: z.string().trim().optional().default(''),
    banner: z.string().trim().optional().default(''),
    // Default "where do I sell?" for every new listing.
    defaultSellingType: z.enum(['all_india', 'local_only']).optional().default('all_india'),
    defaultCity: z.string().trim().max(60).optional().default(''),
    defaultLocalAddress: z.string().trim().max(400).optional().default(''),
    // Direct UPI collection.
    acceptUpi: z.boolean().optional().default(false),
    upiId: z.string().trim().max(100).optional().default(''),
    // Seller-level standard shipping slabs (₹).
    shippingUnder100: z.coerce.number().min(0).max(100000).optional().default(0),
    shipping100To499: z.coerce.number().min(0).max(100000).optional().default(0),
    shipping500To999: z.coerce.number().min(0).max(100000).optional().default(0),
    shipping1000Plus: z.coerce.number().min(0).max(100000).optional().default(0),
    // Optional WhatsApp number for order click-to-chat.
    whatsappNumber: z.string().trim().max(20).optional().default(''),
  });

export async function updateStoreSettings(
  input: StoreSettingsInput,
): Promise<ActionResult<null>> {
  if (!isSupabaseConfigured) return NOT_CONNECTED;

  const seller = await getCurrentSeller();
  if (!seller) return { ok: false, error: 'No store found for this account.' };

  const parsed = settingsSchema.safeParse(input);
  if (!parsed.success) {
    const { message, fieldErrors } = firstIssue(parsed.error);
    return { ok: false, error: message, fieldErrors };
  }

  const data = parsed.data;

  // A store can only switch direct UPI on when a valid UPI ID is saved.
  const upiId = normalizeUpiId(data.upiId);
  if (data.acceptUpi && !isValidUpiId(upiId)) {
    return {
      ok: false,
      error: 'Enter a valid UPI ID like yourname@bank before enabling direct UPI.',
      fieldErrors: { upiId: 'Example: store@okhdfcbank' },
    };
  }

  const rawWhatsapp = data.whatsappNumber.trim();
  const whatsappNumber = rawWhatsapp ? normalizeWhatsAppPhone(rawWhatsapp) : null;
  if (rawWhatsapp && !whatsappNumber) {
    return {
      ok: false,
      error: 'Enter a valid WhatsApp number like 919876543210 (10-digit Indian number or with +91).',
      fieldErrors: { whatsappNumber: 'Example: 919876543210' },
    };
  }
  if (upiId && !isValidUpiId(upiId)) {
    return {
      ok: false,
      error: 'Enter a valid UPI ID like yourname@bank.',
      fieldErrors: { upiId: 'Example: store@okhdfcbank' },
    };
  }

  const db = await createSupabaseServerClient();
  /*
   * The pickup address is kept even when the default selling type is
   * "All India": used items are pickup-only and refuse to publish without a
   * stored address, so wiping it here would silently block that feature.
   */
  const localDefaults = {
    default_selling_type: data.defaultSellingType,
    default_city: data.defaultCity || null,
    default_local_address: data.defaultLocalAddress || null,
  };

  const { error } = await db
    .from('sellers')
    .update({
      store_name: data.storeName,
      owner_name: data.ownerName,
      description: data.description,
      city: data.city,
      state: data.state,
      gst: data.gst || null,
      fssai: data.fssai || null,
      ...localDefaults,
      upi_id: upiId || null,
      accept_upi: data.acceptUpi,
      shipping_rate_under_100: data.shippingUnder100,
      shipping_rate_100_499: data.shipping100To499,
      shipping_rate_500_999: data.shipping500To999,
      shipping_rate_1000_plus: data.shipping1000Plus,
      whatsapp_number: whatsappNumber,
      ...(data.logo ? { logo: data.logo } : {}),
      ...(data.banner ? { banner: data.banner } : {}),
    })
    .eq('id', seller.id);

  if (error) {
    if (error.code === '42703' && /(upi_id|accept_upi)/i.test(error.message)) {
      return {
        ok: false,
        error:
          'Direct UPI payments are not enabled on this database yet. Apply supabase/seller-payments.sql and try again.',
      };
    }
    if (error.code === '42703' && /shipping_rate_/i.test(error.message)) {
      return {
        ok: false,
        error:
          'Seller shipping slabs are not enabled on this database yet. Apply supabase/seller-shipping-slabs.sql and try again.',
      };
    }
    if (error.code === '42703' && /whatsapp_number/i.test(error.message)) {
      return {
        ok: false,
        error:
          'WhatsApp order messages are not enabled on this database yet. Apply supabase/seller-whatsapp.sql and try again.',
      };
    }
    return { ok: false, error: error.message };
  }

  // The contact number lives on the profile, not on the store: buyers never see
  // it and other sellers cannot read it (RLS keeps profiles private).
  if (data.phone) {
    const user = await getCurrentUser();
    if (user) await db.from('profiles').update({ phone: data.phone }).eq('id', user.id);
  }

  revalidatePath('/seller/dashboard/settings');
  revalidatePath(`/seller/${seller.store_slug}`);
  return { ok: true, data: null };
}

/* -------------------------------------------------------------------------- */
/*  3. Products                                                               */
/* -------------------------------------------------------------------------- */

/** Live availability check used by the product form's URL field (debounced). */
export async function checkProductSlug(
  rawSlug: string,
  excludeProductId?: string,
): Promise<{ available: boolean; slug: string }> {
  const slug = slugify(rawSlug ?? '');
  if (!isSupabaseConfigured || !slug) return { available: false, slug };

  const db = privilegedClient() ?? (await createSupabaseServerClient());
  const { data, error } = await db
    .from('products')
    .select('id, slug')
    .eq('slug', slug)
    .limit(5);

  if (error) return { available: false, slug };

  const clash = ((data ?? []) as { id: string }[]).some(
    (row) => row.id !== excludeProductId,
  );

  return { available: !clash, slug };
}

const productSchema = z.object({
  name: z.string().trim().min(3, 'Product name must be at least 3 characters.').max(140),
  /** Editable URL slug. Empty = derive from the name. */
  slug: z.string().trim().max(120).optional().default(''),
  categoryId: z.string().uuid('Choose a category.'),
  price: z.coerce.number().min(0, 'Price cannot be negative.'),
  mrp: z.coerce.number().min(0, 'MRP cannot be negative.').nullable(),
  stock: z.coerce.number().int('Stock must be a whole number.').min(0, 'Stock cannot be negative.'),
  shortDescription: z.string().trim().max(200).optional().default(''),
  /** Sanitised HTML from the rich-text editor. */
  description: z.string().trim().max(20000).optional().default(''),
  // ------------------------------- SEO -----------------------------------
  focusKeyword: z.string().trim().max(80).optional().default(''),
  seoTitle: z
    .string()
    .trim()
    .max(60, 'SEO title must be 60 characters or less.')
    .optional()
    .default(''),
  seoDescription: z
    .string()
    .trim()
    .max(160, 'SEO description must be 160 characters or less.')
    .optional()
    .default(''),
  tags: z
    .array(z.string().trim().min(1, 'Tags cannot be empty.').max(40, 'Keep tags under 40 characters.'))
    .max(5, 'Add up to 5 tags.')
    .optional()
    .default([]),
  /** Optional YouTube watch / Shorts / embed URL. */
  videoUrl: z.string().trim().max(300).optional().default(''),
  images: z
    .array(z.string().trim().url('Image URL is invalid.'))
    .min(1, 'Add at least one product image.')
    .max(5, 'You can add up to 5 images.'),
  attributes: z.record(z.string(), z.string()).optional().default({}),
  isHalal: z.boolean().optional().default(false),
  isVeg: z.enum(['veg', 'non_veg', 'na']).optional().default('na'),
  isAlcoholFree: z.boolean().optional().default(false),
  certificationNote: z.string().trim().max(160).optional().default(''),
  isActive: z.boolean().optional().default(true),
  // ---------------------------- Local selling ----------------------------
  sellingType: z.enum(['all_india', 'local_only']).optional().default('all_india'),
  localCity: z.string().trim().max(60).optional().default(''),
  localAddress: z.string().trim().max(400).optional().default(''),
  localPhone: z.string().trim().max(20).optional().default(''),
  localDeliveryType: z
    .enum(['pickup_only', 'seller_delivery', 'both'])
    .nullable()
    .optional()
    .default(null),
  localRadius: z.enum(['5km', '10km', '25km', 'city_only']).nullable().optional().default(null),
  /**
   * The ONE delivery price for this listing (0 = free).
   *   Global -> what the buyer pays to ship it
   *   Local  -> what the buyer pays for seller delivery (pickup is always ₹0)
   */
  deliveryCharge: z.coerce
    .number()
    .min(0, 'Delivery charge cannot be negative.')
    .max(10000, 'Delivery charge looks too high.')
    .optional()
    .default(0),
  /**
   * Optional dispatch time in days, counted from the paid order.
   *   0   -> same day
   *   null / blank -> the seller did not declare one
   * It never affects pricing — it only sets the buyer's expectation.
   */
  preparationDays: z.preprocess(
    (value) => (value === '' || value === undefined || value === null ? null : Number(value)),
    z
      .number()
      .int('Use whole days, e.g. 3.')
      .min(0, 'Preparation time cannot be negative.')
      .max(60, 'Keep preparation time at 60 days or less.')
      .nullable(),
  ),
  showAddressPublicly: z.boolean().optional().default(false),
  // ------------------------------ Used items ------------------------------
  itemCondition: z.enum(['new', 'used']).optional().default('new'),
  conditionNote: z
    .string()
    .trim()
    .max(500, 'Keep the condition details under 500 characters.')
    .optional()
    .default(''),
  id: z.string().uuid().optional(),
}).superRefine((data, ctx) => {
  if (data.videoUrl && !parseYouTubeId(data.videoUrl)) {
    ctx.addIssue({
      code: 'custom',
      path: ['videoUrl'],
      message: 'Paste a valid YouTube video or Shorts link.',
    });
  }

  /*
   * Used items are always local pickup. Only the contact details matter:
   * the buyer collects in person, so delivery type / radius are defaulted by
   * the server instead of being asked twice.
   */
  if (data.itemCondition === 'used') {
    if (!data.localCity) {
      ctx.addIssue({ code: 'custom', path: ['localCity'], message: 'Enter the city the item is in.' });
    }
    if (!data.localAddress) {
      ctx.addIssue({
        code: 'custom',
        path: ['localAddress'],
        message: 'Add the address where the buyer can see and collect the item.',
      });
    }
    if (!/^[+]?[0-9\s-]{8,15}$/.test(data.localPhone)) {
      ctx.addIssue({
        code: 'custom',
        path: ['localPhone'],
        message: 'Enter a phone number buyers can call.',
      });
    }
    return;
  }

  // "All India" means no local rules at all: the extra fields are ignored.
  if (!needsLocalDetails(data.sellingType)) return;

  if (!data.localCity) {
    ctx.addIssue({ code: 'custom', path: ['localCity'], message: 'Enter the city you sell in.' });
  }
  if (!data.localAddress) {
    ctx.addIssue({
      code: 'custom',
      path: ['localAddress'],
      message: 'Add the pickup address buyers will collect from.',
    });
  }
  if (!/^[+]?[0-9\s-]{8,15}$/.test(data.localPhone)) {
    ctx.addIssue({
      code: 'custom',
      path: ['localPhone'],
      message: 'Enter a phone number for pickup coordination.',
    });
  }
  if (!data.localDeliveryType) {
    ctx.addIssue({
      code: 'custom',
      path: ['localDeliveryType'],
      message: 'Choose how local buyers receive the order.',
    });
  }
  if (!data.localRadius) {
    ctx.addIssue({ code: 'custom', path: ['localRadius'], message: 'Choose a delivery radius.' });
  }
});

export async function saveProduct(input: ProductInput): Promise<ActionResult<{ id: string }>> {
  if (!isSupabaseConfigured) return NOT_CONNECTED;

  const seller = await getCurrentSeller();
  if (!seller) return { ok: false, error: 'Open a store before adding products.' };

  const parsed = productSchema.safeParse(input);
  if (!parsed.success) {
    const { message, fieldErrors } = firstIssue(parsed.error);
    return { ok: false, error: message, fieldErrors };
  }

  const data = parsed.data;
  const db = await createSupabaseServerClient();
  const isUsed = data.itemCondition === 'used';

  /*
   * A used item has no shipping fallback: the seller must have a store pickup
   * address on file before they can publish one. The dashboard blocks this
   * earlier with a link to Store Settings; this is the authoritative check.
   */
  if (isUsed && !sellerHasListingAddress(seller)) {
    return {
      ok: false,
      error:
        'Add your store pickup address in Store Settings before listing a used item.',
      fieldErrors: { localAddress: 'Save your store address first (Store Settings → Pickup address).' },
    };
  }

  // Empty attribute values are dropped instead of stored as "".
  const attributes = Object.fromEntries(
    Object.entries(data.attributes ?? {}).filter(([, value]) => value.trim() !== ''),
  );

  /*
   * Category-specific specifications. The form renders the same list, but the
   * required ones are enforced here so a crafted request cannot skip them.
   * The slug is read from the database, never trusted from the client.
   */
  const { data: categoryRow } = await db
    .from('categories')
    .select('slug, name')
    .eq('id', data.categoryId)
    .maybeSingle();

  const category = categoryRow as { slug?: string; name?: string } | null;

  // Food, medicine and health-care products can never be sold second-hand.
  if (isUsed && !categoryAllowsUsedItems(category?.slug, category?.name)) {
    return {
      ok: false,
      error: 'Food, medicine and health-care items cannot be listed as used.',
      fieldErrors: {
        categoryId: 'Choose another category — this one is not allowed for used items.',
      },
    };
  }

  const specificationFields = getAttributeFields(category?.slug);
  const missingSpec = specificationFields.find(
    (field) => field.required && !(attributes[field.key] ?? '').trim(),
  );

  if (missingSpec) {
    return {
      ok: false,
      error: `Choose a ${missingSpec.label.toLowerCase()} for this category.`,
      fieldErrors: { [missingSpec.key]: `${missingSpec.label} is required.` },
    };
  }

  // Seller HTML is untrusted: sanitise before it is stored or rendered.
  const safeDescription = sanitizeProductHtml(data.description ?? '');
  const hasDescription = plainTextFromHtml(safeDescription).length > 0;

  const payload = {
    name: data.name,
    category_id: data.categoryId,
    price: data.price,
    mrp: data.mrp,
    // A used item is a single piece unless the seller says otherwise.
    stock: isUsed ? Math.max(1, data.stock) : data.stock,
    short_description: data.shortDescription || null,
    description: hasDescription ? safeDescription : null,
    focus_keyword: data.focusKeyword || null,
    seo_title: data.seoTitle || null,
    seo_description: data.seoDescription || null,
    tags: data.tags.length > 0 ? data.tags : null,
    video_url: youtubeWatchUrl(data.videoUrl),
    images: data.images,
    attributes,
    is_halal: data.isHalal,
    is_veg: data.isVeg,
    is_alcohol_free: data.isAlcoholFree,
    certification_note: data.certificationNote || null,
    is_active: data.isActive,
    // One price, whichever way the buyer receives the parcel.
    delivery_charge: data.deliveryCharge,
    // Optional dispatch expectation shown next to the price.
    preparation_days: data.preparationDays,
    // Second-hand marker + the seller's condition notes (supabase/used-items.sql).
    item_condition: data.itemCondition,
    condition_note: isUsed ? data.conditionNote || null : null,
    // Global listings never carry local data — the form may have left stale
    // values behind when the seller switched the radio back.
    ...(isUsed
      ? {
          // Used items are always local pickup: no courier, no shipping price.
          selling_type: 'local_only' as const,
          local_city: data.localCity,
          local_address: data.localAddress,
          local_phone: data.localPhone,
          local_delivery_type: data.localDeliveryType ?? 'pickup_only',
          local_radius: data.localRadius ?? 'city_only',
          show_address_publicly: false,
        }
      : data.sellingType === 'all_india'
        ? {
            selling_type: 'all_india' as const,
            local_city: null,
            local_address: null,
            local_phone: null,
            local_delivery_type: null,
            local_radius: null,
            show_address_publicly: false,
          }
        : {
            selling_type: data.sellingType,
            local_city: data.localCity,
            local_address: data.localAddress,
            local_phone: data.localPhone,
            local_delivery_type: data.localDeliveryType,
            local_radius: data.localRadius,
            show_address_publicly: data.showAddressPublicly,
          }),
  };

  if (data.id) {
    const { data: existing, error: existingError } = await db
      .from('products')
      .select('slug')
      .eq('id', data.id)
      .eq('seller_id', seller.id)
      .maybeSingle();

    if (existingError || !existing) {
      return { ok: false, error: 'That product no longer exists.' };
    }

    const currentSlug = (existing as { slug: string }).slug;
    const requestedSlug = slugify(data.slug ?? '');
    let nextSlug = currentSlug;

    if (requestedSlug && requestedSlug !== currentSlug) {
      const taken = await slugIsTaken(
        privilegedClient() ?? db,
        'products',
        'slug',
        requestedSlug,
      );
      if (taken) {
        return {
          ok: false,
          error: 'That product URL is already in use.',
          fieldErrors: { slug: 'Choose a different URL — this one is already taken.' },
        };
      }
      nextSlug = requestedSlug;
    }

    let { error } = await db
      .from('products')
      .update({ ...payload, slug: nextSlug })
      .eq('id', data.id)
      .eq('seller_id', seller.id);

    // Pending migration: keep the listing editable without the newer columns.
    if (missingPreparationColumn(error) || missingUsedColumns(error)) {
      if (isUsed && missingUsedColumns(error)) {
        return { ok: false, error: USED_ITEMS_NOT_ENABLED };
      }
      ({ error } = await db
        .from('products')
        .update({
          ...withoutOptionalColumns(payload, {
            preparation: missingPreparationColumn(error),
            used: missingUsedColumns(error),
          }),
          slug: nextSlug,
        })
        .eq('id', data.id)
        .eq('seller_id', seller.id));
    }

    if (error) {
      if (error.code === '23505') {
        return {
          ok: false,
          error: 'That product URL is already in use.',
          fieldErrors: { slug: 'Choose a different URL — this one is already taken.' },
        };
      }
      return { ok: false, error: error.message };
    }

    revalidatePath('/seller/dashboard/products');
    revalidatePath(`/seller/dashboard/products/${data.id}/edit`);
    revalidatePath(`/product/${currentSlug}`);
    revalidateProductSurfaces();
    return { ok: true, data: { id: data.id } };
  }

  const requestedSlug = slugify(data.slug ?? '');
  let slug: string;

  if (requestedSlug) {
    const taken = await slugIsTaken(
      privilegedClient() ?? db,
      'products',
      'slug',
      requestedSlug,
    );
    if (taken) {
      return {
        ok: false,
        error: 'That product URL is already in use.',
        fieldErrors: { slug: 'Choose a different URL — this one is already taken.' },
      };
    }
    slug = requestedSlug;
  } else {
    slug = await uniqueSlug(privilegedClient(), db, 'products', 'slug', data.name);
  }

  let insertResult = await db
    .from('products')
    .insert({ ...payload, slug, seller_id: seller.id })
    .select('id')
    .single();

  // Pending migration: the listing is still published, just without the field.
  if (missingPreparationColumn(insertResult.error) || missingUsedColumns(insertResult.error)) {
    if (isUsed && missingUsedColumns(insertResult.error)) {
      return { ok: false, error: USED_ITEMS_NOT_ENABLED };
    }
    insertResult = await db
      .from('products')
      .insert({
        ...withoutOptionalColumns(payload, {
          preparation: missingPreparationColumn(insertResult.error),
          used: missingUsedColumns(insertResult.error),
        }),
        slug,
        seller_id: seller.id,
      })
      .select('id')
      .single();
  }

  const { data: inserted, error } = insertResult;

  if (error) {
    if (error.code === '23505') {
      return {
        ok: false,
        error: 'That product URL is already in use.',
        fieldErrors: { slug: 'Choose a different URL — this one is already taken.' },
      };
    }
    return { ok: false, error: error.message };
  }

  revalidatePath('/seller/dashboard/products');
  revalidatePath('/seller/dashboard');
  revalidateProductSurfaces();
  return { ok: true, data: { id: (inserted as { id: string }).id } };
}

export async function toggleProductActive(
  productId: string,
  isActive: boolean,
): Promise<ActionResult<null>> {
  if (!isSupabaseConfigured) return NOT_CONNECTED;

  const seller = await getCurrentSeller();
  if (!seller) return { ok: false, error: 'No store found for this account.' };

  const db = await createSupabaseServerClient();
  const { error } = await db
    .from('products')
    .update({ is_active: isActive })
    .eq('id', productId)
    .eq('seller_id', seller.id);

  if (error) return { ok: false, error: error.message };

  revalidatePath('/seller/dashboard/products');
  revalidateProductSurfaces();
  return { ok: true, data: null };
}

export async function deleteProduct(productId: string): Promise<ActionResult<null>> {
  if (!isSupabaseConfigured) return NOT_CONNECTED;

  const seller = await getCurrentSeller();
  if (!seller) return { ok: false, error: 'No store found for this account.' };

  const db = await createSupabaseServerClient();
  const { error } = await db
    .from('products')
    .delete()
    .eq('id', productId)
    .eq('seller_id', seller.id);

  if (error) {
    // FK from order_items is RESTRICT: products already sold cannot be removed.
    if (error.code === '23503') {
      return {
        ok: false,
        error: 'This product has orders against it. Switch it to inactive instead of deleting.',
      };
    }
    return { ok: false, error: error.message };
  }

  revalidatePath('/seller/dashboard/products');
  revalidateProductSurfaces();
  return { ok: true, data: null };
}

/* -------------------------------------------------------------------------- */
/*  4. Order fulfilment                                                       */
/* -------------------------------------------------------------------------- */

const sellerOrderStatusSchema = z.object({
  orderId: z.string().uuid('That order id is not valid.'),
  status: z.enum(['confirmed', 'packed', 'shipped', 'delivered', 'cancelled']),
});

/** Courier details are optional: a seller may ship first and add them later. */
const trackingSchema = z.object({
  courier: z.string().trim().max(60, 'Courier name is too long.').optional().default(''),
  number: z.string().trim().max(64, 'Tracking number is too long.').optional().default(''),
  url: z
    .string()
    .trim()
    .max(300)
    .optional()
    .default('')
    .refine((value) => value === '' || /^https?:\/\/\S+$/i.test(value), {
      message: 'Tracking link must start with http:// or https://',
    }),
});

const sellerTrackingSchema = trackingSchema.extend({
  orderId: z.string().uuid('That order id is not valid.'),
});

export interface OrderTrackingInput {
  courier?: string;
  number?: string;
  url?: string;
}

/** Empty strings are stored as NULL so "cleared" really is cleared. */
function trackingColumns(tracking: OrderTrackingInput) {
  return {
    tracking_courier: tracking.courier?.trim() || null,
    tracking_number: tracking.number?.trim() || null,
    tracking_url: tracking.url?.trim() || null,
  };
}

/**
 * Moves one of the seller's own orders forward, optionally recording the
 * courier details at the same time.
 *
 * Ownership is proven twice: the query is scoped by `seller_id` and RLS only
 * lets a seller touch their own orders. The database trigger additionally
 * freezes the money and the delivery snapshot (supabase/seller-fulfilment.sql).
 */
export async function updateSellerOrderStatus(
  orderId: string,
  status: OrderStatus,
  tracking?: OrderTrackingInput,
): Promise<ActionResult<{ status: OrderStatus }>> {
  if (!isSupabaseConfigured) return NOT_CONNECTED;

  const seller = await getCurrentSeller();
  if (!seller) return { ok: false, error: 'No store found for this account.' };

  const parsed = sellerOrderStatusSchema.safeParse({ orderId, status });
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? 'That update is not valid.' };
  }

  let trackingPatch: ReturnType<typeof trackingColumns> | null = null;
  if (tracking && (tracking.courier || tracking.number || tracking.url)) {
    const parsedTracking = trackingSchema.safeParse(tracking);
    if (!parsedTracking.success) {
      return { ok: false, error: parsedTracking.error.issues[0]?.message ?? 'Check the tracking details.' };
    }
    trackingPatch = trackingColumns(parsedTracking.data);
  }

  const db = await createSupabaseServerClient();

  type OrderPaymentRow = {
    status: OrderStatus;
    payment_method?: string | null;
    payment_status?: string | null;
  };

  let current: OrderPaymentRow | null = null;
  let readError: { code?: string; message?: string } | null = null;

  const firstRead = await db
    .from('orders')
    .select('id, status, payment_method, payment_status')
    .eq('id', parsed.data.orderId)
    .eq('seller_id', seller.id)
    .maybeSingle();
  current = (firstRead.data as OrderPaymentRow | null) ?? null;
  readError = firstRead.error;

  // Before supabase/seller-payments.sql is applied, keep fulfilment working.
  if (readError?.code === '42703') {
    const fallbackRead = await db
      .from('orders')
      .select('id, status, payment_method')
      .eq('id', parsed.data.orderId)
      .eq('seller_id', seller.id)
      .maybeSingle();
    current = (fallbackRead.data as OrderPaymentRow | null) ?? null;
    readError = fallbackRead.error;
  }

  if (readError) return { ok: false, error: readError.message ?? 'Could not load that order.' };
  if (!current) return { ok: false, error: 'That order is not part of your store.' };

  const orderRow: OrderPaymentRow = current;
  const from = orderRow.status;
  const allowed = SELLER_TRANSITIONS[from] ?? [];

  if (!allowed.includes(parsed.data.status)) {
    return {
      ok: false,
      error: `An order that is “${from}” cannot be moved to “${parsed.data.status}”.`,
    };
  }

  // Direct UPI orders cannot be fulfilled until the seller has verified the
  // payment (cancelling is still allowed).
  if (
    parsed.data.status !== 'cancelled' &&
    orderRow.payment_method === 'upi' &&
    orderRow.payment_status !== 'paid'
  ) {
    return {
      ok: false,
      error:
        'The buyer’s UPI payment has not been verified yet. Mark the payment received first, then confirm this order.',
    };
  }

  const { error } = await db
    .from('orders')
    .update({ status: parsed.data.status, ...(trackingPatch ?? {}) })
    .eq('id', parsed.data.orderId)
    .eq('seller_id', seller.id);

  if (error) return { ok: false, error: error.message };

  revalidatePath('/seller/dashboard');
  revalidatePath('/seller/dashboard/orders');
  revalidatePath(`/seller/dashboard/orders/${parsed.data.orderId}`);
  revalidatePath('/orders');
  revalidatePath(`/orders/${parsed.data.orderId}`);

  // Buyer gets an email for every step (and the AWB, if it was saved now).
  after(() => emailOrderStatus(parsed.data.orderId, parsed.data.status));

  return { ok: true, data: { status: parsed.data.status } };
}

const verifyPaymentSchema = z.object({
  orderId: z.string().uuid('That order is not valid.'),
  decision: z.enum(['paid', 'rejected']),
  note: z.string().trim().max(300).optional().default(''),
});

/**
 * Marks a direct UPI payment as received (or rejects the buyer's reference).
 *
 * Only the seller who owns the order can call this, and the database trigger
 * re-checks that the order is a UPI order and that the transition is valid.
 * Confirming the order is blocked in `updateSellerOrderStatus` until this is
 * done.
 */
export async function verifyUpiPayment(
  orderId: string,
  decision: 'paid' | 'rejected',
  note?: string,
): Promise<ActionResult<{ status: PaymentStatus }>> {
  if (!isSupabaseConfigured) return NOT_CONNECTED;

  const seller = await getCurrentSeller();
  if (!seller) return { ok: false, error: 'No store found for this account.' };

  const parsed = verifyPaymentSchema.safeParse({ orderId, decision, note });
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? 'That update is not valid.' };
  }

  const db = await createSupabaseServerClient();
  const { data: current, error: readError } = await db
    .from('orders')
    .select('id, payment_method, payment_status')
    .eq('id', parsed.data.orderId)
    .eq('seller_id', seller.id)
    .maybeSingle();

  if (readError) {
    if (readError.code === '42703') {
      return {
        ok: false,
        error:
          'Direct UPI payments are not enabled on this database yet. Apply supabase/seller-payments.sql and try again.',
      };
    }
    return { ok: false, error: readError.message };
  }
  if (!current) return { ok: false, error: 'That order is not part of your store.' };

  const order = current as { payment_method: string; payment_status: PaymentStatus };
  if (order.payment_method !== 'upi') {
    return { ok: false, error: 'This order is paid by Cash on Delivery — no UPI verification is needed.' };
  }

  if (parsed.data.decision === 'paid' && order.payment_status === 'paid') {
    return { ok: true, data: { status: 'paid' } };
  }

  if (
    parsed.data.decision === 'paid' &&
    !['unpaid', 'submitted', 'rejected'].includes(order.payment_status)
  ) {
    return { ok: false, error: 'This payment cannot be marked received right now.' };
  }

  if (
    parsed.data.decision === 'rejected' &&
    !['submitted', 'paid'].includes(order.payment_status)
  ) {
    return { ok: false, error: 'Only a submitted or received payment can be rejected.' };
  }

  const { error } = await db
    .from('orders')
    .update({
      payment_status: parsed.data.decision,
      payment_verified_at: new Date().toISOString(),
      payment_note:
        parsed.data.note || (parsed.data.decision === 'rejected' ? 'Payment not received.' : null),
    })
    .eq('id', parsed.data.orderId)
    .eq('seller_id', seller.id);

  if (error) return { ok: false, error: error.message };

  revalidatePath('/seller/dashboard');
  revalidatePath('/seller/dashboard/orders');
  revalidatePath(`/seller/dashboard/orders/${parsed.data.orderId}`);
  revalidatePath('/orders');
  revalidatePath(`/orders/${parsed.data.orderId}`);
  revalidatePath('/checkout/success');

  return { ok: true, data: { status: parsed.data.decision } };
}

/**
 * Adds or corrects the courier details of an order without touching its status
 * — used when the seller shipped first and got the AWB number afterwards.
 */
export async function saveSellerOrderTracking(
  orderId: string,
  tracking: OrderTrackingInput,
): Promise<ActionResult<null>> {
  if (!isSupabaseConfigured) return NOT_CONNECTED;

  const seller = await getCurrentSeller();
  if (!seller) return { ok: false, error: 'No store found for this account.' };

  const parsed = sellerTrackingSchema.safeParse({ orderId, ...tracking });
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? 'Check the tracking details.' };
  }

  const db = await createSupabaseServerClient();

  const { data: current, error: readError } = await db
    .from('orders')
    .select('id, status, tracking_courier, tracking_number, tracking_url')
    .eq('id', parsed.data.orderId)
    .eq('seller_id', seller.id)
    .maybeSingle();

  if (readError) return { ok: false, error: readError.message };
  if (!current) return { ok: false, error: 'That order is not part of your store.' };

  const nextTracking = trackingColumns(parsed.data);
  const previous = current as {
    tracking_courier: string | null;
    tracking_number: string | null;
    tracking_url: string | null;
  };
  const changed =
    (previous.tracking_courier ?? '') !== (nextTracking.tracking_courier ?? '') ||
    (previous.tracking_number ?? '') !== (nextTracking.tracking_number ?? '') ||
    (previous.tracking_url ?? '') !== (nextTracking.tracking_url ?? '');

  const { error } = await db
    .from('orders')
    .update(nextTracking)
    .eq('id', parsed.data.orderId)
    .eq('seller_id', seller.id);

  if (error) return { ok: false, error: error.message };

  revalidatePath('/seller/dashboard/orders');
  revalidatePath(`/seller/dashboard/orders/${parsed.data.orderId}`);
  revalidatePath(`/orders/${parsed.data.orderId}`);

  // Only mail the buyer when something actually changed.
  if (changed && (nextTracking.tracking_number || nextTracking.tracking_url)) {
    after(() => emailOrderTracking(parsed.data.orderId));
  }

  return { ok: true, data: null };
}
