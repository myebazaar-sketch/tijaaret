'use server';

/**
 * Admin mutations — Phase 4.
 *
 * Every action re-checks the admin role server-side. Middleware already blocks
 * non-admins at the edge, but a Server Action is a public HTTP endpoint, so the
 * check must exist here too. Writes then go through the user-scoped client and
 * rely on the `..._admin` RLS policies as the final gate.
 */

import { revalidatePath } from 'next/cache';
import { after } from 'next/server';
import { z } from 'zod';
import { createSupabaseServerClient, type DbClient } from '@/lib/supabaseServer';
import { getCurrentProfile } from '@/lib/auth/session';
import { isSupabaseConfigured } from '@/lib/env';
import { emailOrderStatus } from '@/lib/email/order-emails';
import { slugify } from '@/lib/utils';
import type { ActionResult, OrderStatus } from '@/lib/types';

type AdminSession =
  | { ok: true; db: DbClient }
  | { ok: false; error: string };

async function requireAdminSession(): Promise<AdminSession> {
  if (!isSupabaseConfigured) {
    return { ok: false, error: 'The marketplace database is not connected yet.' };
  }

  const profile = await getCurrentProfile();
  if (profile?.role !== 'admin') {
    return { ok: false, error: 'Admin access required.' };
  }

  return { ok: true, db: await createSupabaseServerClient() };
}

const uuid = z.string().uuid('Invalid identifier.');

function firstIssue(error: z.ZodError): string {
  return error.issues[0]?.message ?? 'Please check the form.';
}

/* -------------------------------------------------------------------------- */
/*  Sellers                                                                   */
/* -------------------------------------------------------------------------- */

export async function setSellerApproved(
  sellerId: string,
  approved: boolean,
): Promise<ActionResult<null>> {
  const auth = await requireAdminSession();
  if (!auth.ok) return { ok: false, error: auth.error };

  const parsed = uuid.safeParse(sellerId);
  if (!parsed.success) return { ok: false, error: firstIssue(parsed.error) };

  const { error } = await auth.db
    .from('sellers')
    .update({ is_approved: approved, rejection_note: null })
    .eq('id', parsed.data);

  if (error) return { ok: false, error: error.message };

  revalidatePath('/admin');
  revalidatePath('/admin/sellers');
  revalidatePath('/seller/dashboard');
  revalidatePath('/');
  return { ok: true, data: null };
}

export async function rejectSeller(
  sellerId: string,
  reason: string,
): Promise<ActionResult<null>> {
  const auth = await requireAdminSession();
  if (!auth.ok) return { ok: false, error: auth.error };

  const parsed = uuid.safeParse(sellerId);
  if (!parsed.success) return { ok: false, error: firstIssue(parsed.error) };

  const note = reason.trim() || 'Application did not meet our seller requirements.';

  const { error } = await auth.db
    .from('sellers')
    .update({ is_approved: false, rejection_note: note })
    .eq('id', parsed.data);

  if (error) return { ok: false, error: error.message };

  revalidatePath('/admin/sellers');
  revalidatePath('/admin');
  return { ok: true, data: null };
}

const commissionSchema = z.object({
  sellerId: z.string().uuid(),
  rate: z.coerce
    .number()
    .min(0, 'Commission cannot be negative.')
    .max(100, 'Commission cannot exceed 100%.'),
});

export async function updateCommissionRate(
  sellerId: string,
  rate: number,
): Promise<ActionResult<null>> {
  const auth = await requireAdminSession();
  if (!auth.ok) return { ok: false, error: auth.error };

  const parsed = commissionSchema.safeParse({ sellerId, rate });
  if (!parsed.success) return { ok: false, error: firstIssue(parsed.error) };

  const { error } = await auth.db
    .from('sellers')
    .update({ commission_rate: parsed.data.rate })
    .eq('id', parsed.data.sellerId);

  if (error) return { ok: false, error: error.message };

  revalidatePath(`/admin/sellers/${parsed.data.sellerId}`);
  revalidatePath('/admin/sellers');
  revalidatePath('/admin/payouts');
  return { ok: true, data: null };
}

/* -------------------------------------------------------------------------- */
/*  Reviews                                                                   */
/* -------------------------------------------------------------------------- */

async function reviewProductSlug(db: DbClient, reviewId: string): Promise<string | null> {
  const { data } = await db
    .from('reviews')
    .select('product:products ( slug )')
    .eq('id', reviewId)
    .maybeSingle();

  return (data as { product?: { slug?: string } | null } | null)?.product?.slug ?? null;
}

export async function setReviewApproved(
  reviewId: string,
  approved: boolean,
): Promise<ActionResult<null>> {
  const auth = await requireAdminSession();
  if (!auth.ok) return { ok: false, error: auth.error };

  const parsed = uuid.safeParse(reviewId);
  if (!parsed.success) return { ok: false, error: firstIssue(parsed.error) };

  const slug = await reviewProductSlug(auth.db, parsed.data);

  const { error } = await auth.db
    .from('reviews')
    .update({ is_approved: approved })
    .eq('id', parsed.data);

  if (error) return { ok: false, error: error.message };

  revalidatePath('/admin/reviews');
  revalidatePath('/admin');
  if (slug) revalidatePath(`/product/${slug}`);
  return { ok: true, data: null };
}

export async function deleteReview(reviewId: string): Promise<ActionResult<null>> {
  const auth = await requireAdminSession();
  if (!auth.ok) return { ok: false, error: auth.error };

  const parsed = uuid.safeParse(reviewId);
  if (!parsed.success) return { ok: false, error: firstIssue(parsed.error) };

  const slug = await reviewProductSlug(auth.db, parsed.data);

  const { error } = await auth.db.from('reviews').delete().eq('id', parsed.data);
  if (error) return { ok: false, error: error.message };

  revalidatePath('/admin/reviews');
  revalidatePath('/admin');
  if (slug) revalidatePath(`/product/${slug}`);
  return { ok: true, data: null };
}

/* -------------------------------------------------------------------------- */
/*  Blog                                                                      */
/* -------------------------------------------------------------------------- */

export async function setBlogPostStatus(
  postId: string,
  status: 'approved' | 'rejected',
  reason?: string,
): Promise<ActionResult<null>> {
  const auth = await requireAdminSession();
  if (!auth.ok) return { ok: false, error: auth.error };

  const parsed = uuid.safeParse(postId);
  if (!parsed.success) return { ok: false, error: firstIssue(parsed.error) };

  const { data: post } = await auth.db
    .from('blog_posts')
    .select('slug')
    .eq('id', parsed.data)
    .maybeSingle();

  const slug = (post as { slug?: string } | null)?.slug ?? null;

  const { error } = await auth.db
    .from('blog_posts')
    .update({
      status,
      rejection_note: status === 'rejected' ? (reason?.trim() || 'Not approved.') : null,
    })
    .eq('id', parsed.data);

  if (error) return { ok: false, error: error.message };

  revalidatePath('/admin/blog');
  revalidatePath('/admin');
  revalidatePath('/blog');
  revalidatePath('/account/blog');
  if (slug) revalidatePath(`/blog/${slug}`);
  return { ok: true, data: null };
}

export async function deleteBlogPost(postId: string): Promise<ActionResult<null>> {
  const auth = await requireAdminSession();
  if (!auth.ok) return { ok: false, error: auth.error };

  const parsed = uuid.safeParse(postId);
  if (!parsed.success) return { ok: false, error: firstIssue(parsed.error) };

  const { data: post } = await auth.db
    .from('blog_posts')
    .select('slug')
    .eq('id', parsed.data)
    .maybeSingle();

  const slug = (post as { slug?: string } | null)?.slug ?? null;

  const { error } = await auth.db.from('blog_posts').delete().eq('id', parsed.data);
  if (error) return { ok: false, error: error.message };

  revalidatePath('/admin/blog');
  revalidatePath('/blog');
  if (slug) revalidatePath(`/blog/${slug}`);
  return { ok: true, data: null };
}

/* -------------------------------------------------------------------------- */
/*  Products                                                                  */
/* -------------------------------------------------------------------------- */

const productModerationSchema = z.object({
  productId: z.string().uuid(),
  status: z.enum(['approved', 'rejected', 'pending']),
  reason: z.string().trim().max(300).optional(),
});

export async function setProductApproval(
  productId: string,
  status: 'approved' | 'rejected' | 'pending',
  reason?: string,
): Promise<ActionResult<null>> {
  const auth = await requireAdminSession();
  if (!auth.ok) return { ok: false, error: auth.error };

  const parsed = productModerationSchema.safeParse({ productId, status, reason });
  if (!parsed.success) return { ok: false, error: firstIssue(parsed.error) };

  const { error } = await auth.db
    .from('products')
    .update({
      approval_status: parsed.data.status,
      rejection_note: parsed.data.status === 'rejected' ? (parsed.data.reason ?? 'Not approved.') : null,
    })
    .eq('id', parsed.data.productId);

  if (error) return { ok: false, error: error.message };

  revalidatePath('/admin');
  revalidatePath('/admin/products');
  revalidatePath('/admin/products/[id]', 'page');
  revalidatePath('/seller/dashboard');
  revalidatePath('/seller/dashboard/products');
  revalidatePath('/seller/dashboard/products/[id]/edit', 'page');
  revalidatePath('/');
  return { ok: true, data: null };
}

const productNoteSchema = z.object({
  productId: z.string().uuid('Invalid identifier.'),
  note: z.string().trim().max(500, 'Keep the note under 500 characters.').optional().default(''),
});

/**
 * Saves the admin reviewer's private note on a listing.
 *
 * Independent of the approval decision: a note can be left on a pending,
 * approved or rejected listing ("add net weight", "re-shoot the main image").
 * Only the seller and admins can read it — the anon role has no grant.
 */
export async function setProductAdminNote(
  productId: string,
  note: string,
): Promise<ActionResult<null>> {
  const auth = await requireAdminSession();
  if (!auth.ok) return { ok: false, error: auth.error };

  const parsed = productNoteSchema.safeParse({ productId, note });
  if (!parsed.success) return { ok: false, error: firstIssue(parsed.error) };

  const { error } = await auth.db
    .from('products')
    .update({ admin_note: parsed.data.note || null })
    .eq('id', parsed.data.productId);

  if (error) {
    // Pending migration: tell the admin what to run instead of a raw 42703.
    if (error.code === '42703') {
      return {
        ok: false,
        error: 'Review notes are not available yet — run supabase/product-review-notes.sql.',
      };
    }
    return { ok: false, error: error.message };
  }

  revalidatePath('/admin/products');
  revalidatePath('/admin/products/[id]', 'page');
  revalidatePath('/seller/dashboard/products');
  revalidatePath('/seller/dashboard/products/[id]/edit', 'page');
  return { ok: true, data: null };
}

/* -------------------------------------------------------------------------- */
/*  Orders                                                                    */
/* -------------------------------------------------------------------------- */

const orderStatusSchema = z.object({
  orderId: z.string().uuid(),
  status: z.enum([
    'pending',
    'confirmed',
    'packed',
    'shipped',
    'delivered',
    'cancelled',
    'refunded',
  ]),
});

export async function updateOrderStatus(
  orderId: string,
  status: OrderStatus,
): Promise<ActionResult<null>> {
  const auth = await requireAdminSession();
  if (!auth.ok) return { ok: false, error: auth.error };

  const parsed = orderStatusSchema.safeParse({ orderId, status });
  if (!parsed.success) return { ok: false, error: firstIssue(parsed.error) };

  const { error } = await auth.db
    .from('orders')
    .update({ status: parsed.data.status })
    .eq('id', parsed.data.orderId);

  if (error) return { ok: false, error: error.message };

  // The buyer hears about it no matter who moved the order.
  after(() => emailOrderStatus(parsed.data.orderId, parsed.data.status));

  // Delivered orders are what create seller earnings, so refresh payout views.
  revalidatePath('/admin/orders');
  revalidatePath('/admin');
  revalidatePath('/admin/payouts');
  revalidatePath('/seller/dashboard');
  revalidatePath('/seller/dashboard/orders');
  revalidatePath('/seller/dashboard/payouts');
  return { ok: true, data: null };
}

/* -------------------------------------------------------------------------- */
/*  Payouts                                                                   */
/* -------------------------------------------------------------------------- */

/**
 * Settles everything currently owed to a seller by inserting a `paid` payout
 * row: amount = deliveredRevenue - commission - already paid.
 */
export async function markPayoutPaid(sellerId: string): Promise<ActionResult<{ amount: number }>> {
  const auth = await requireAdminSession();
  if (!auth.ok) return { ok: false, error: auth.error };

  const parsed = uuid.safeParse(sellerId);
  if (!parsed.success) return { ok: false, error: firstIssue(parsed.error) };

  const db = auth.db;

  const [seller, orders, payouts] = await Promise.all([
    db.from('sellers').select('commission_rate').eq('id', parsed.data).maybeSingle(),
    db.from('orders').select('total').eq('seller_id', parsed.data).eq('status', 'delivered'),
    db.from('payouts').select('amount, status').eq('seller_id', parsed.data),
  ]);

  const round2 = (value: number) => Math.round(value * 100) / 100;

  const deliveredRevenue = ((orders.data ?? []) as { total: number | string }[]).reduce(
    (sum, row) => sum + Number(row.total),
    0,
  );
  const rate = Number(
    (seller.data as { commission_rate?: number | string } | null)?.commission_rate ?? 8,
  );
  const netEarnings = round2(deliveredRevenue - (deliveredRevenue * rate) / 100);
  const paidTotal = round2(
    ((payouts.data ?? []) as { amount: number | string; status: string }[])
      .filter((row) => row.status === 'paid')
      .reduce((sum, row) => sum + Number(row.amount), 0),
  );
  const outstanding = round2(Math.max(netEarnings - paidTotal, 0));

  if (outstanding <= 0) {
    return { ok: false, error: 'There is nothing to settle for this store yet.' };
  }

  const { error } = await db.from('payouts').insert({
    seller_id: parsed.data,
    amount: outstanding,
    status: 'paid',
    paid_at: new Date().toISOString(),
    note: `Settled at ${rate}% commission`,
  });

  if (error) return { ok: false, error: error.message };

  revalidatePath('/admin/payouts');
  revalidatePath('/seller/dashboard/payouts');
  return { ok: true, data: { amount: outstanding } };
}

/* -------------------------------------------------------------------------- */
/*  Categories                                                                */
/* -------------------------------------------------------------------------- */

const categorySchema = z.object({
  name: z.string().trim().min(2, 'Category name is required.').max(60),
  description: z.string().trim().max(300).optional(),
});

export async function createCategory(input: {
  name: string;
  description?: string;
}): Promise<ActionResult<{ slug: string }>> {
  const auth = await requireAdminSession();
  if (!auth.ok) return { ok: false, error: auth.error };

  const parsed = categorySchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: firstIssue(parsed.error) };

  const slug = slugify(parsed.data.name);

  const { error } = await auth.db.from('categories').insert({
    name: parsed.data.name,
    slug,
    description: parsed.data.description || null,
  });

  if (error) {
    if (error.code === '23505') {
      return { ok: false, error: 'A category with that name already exists.' };
    }
    return { ok: false, error: error.message };
  }

  revalidatePath('/admin/categories');
  revalidatePath('/');
  return { ok: true, data: { slug } };
}

/* -------------------------------------------------------------------------- */
/*  Banners                                                                   */
/* -------------------------------------------------------------------------- */

const bannerSchema = z.object({
  title: z.string().trim().min(3, 'Banner title is required.').max(80),
  subtitle: z.string().trim().max(160).optional(),
  buttonText: z.string().trim().max(40).optional(),
  link: z
    .string()
    .trim()
    .max(300)
    .optional()
    .refine(
      (value) => !value || value.startsWith('/'),
      'Use an internal link starting with "/" (e.g. /category/fashion).',
    ),
  image: z.string().trim().min(1, 'Upload a banner image.'),
  sortOrder: z.coerce.number().int().min(0).max(999).optional(),
});

export async function createBanner(input: {
  title: string;
  subtitle?: string;
  buttonText?: string;
  link?: string;
  image: string;
  sortOrder?: number;
}): Promise<ActionResult<null>> {
  const auth = await requireAdminSession();
  if (!auth.ok) return { ok: false, error: auth.error };

  const parsed = bannerSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: firstIssue(parsed.error) };

  const { error } = await auth.db.from('banners').insert({
    title: parsed.data.title,
    subtitle: parsed.data.subtitle || null,
    button_text: parsed.data.buttonText || null,
    link: parsed.data.link || null,
    image: parsed.data.image,
    sort_order: parsed.data.sortOrder ?? 0,
    is_active: true,
  });

  if (error) return { ok: false, error: error.message };

  revalidatePath('/admin/banners');
  revalidatePath('/');
  return { ok: true, data: null };
}

export async function setBannerActive(
  bannerId: string,
  isActive: boolean,
): Promise<ActionResult<null>> {
  const auth = await requireAdminSession();
  if (!auth.ok) return { ok: false, error: auth.error };

  const parsed = uuid.safeParse(bannerId);
  if (!parsed.success) return { ok: false, error: firstIssue(parsed.error) };

  const { error } = await auth.db
    .from('banners')
    .update({ is_active: isActive })
    .eq('id', parsed.data);

  if (error) return { ok: false, error: error.message };

  revalidatePath('/admin/banners');
  revalidatePath('/');
  return { ok: true, data: null };
}

export async function deleteBanner(bannerId: string): Promise<ActionResult<null>> {
  const auth = await requireAdminSession();
  if (!auth.ok) return { ok: false, error: auth.error };

  const parsed = uuid.safeParse(bannerId);
  if (!parsed.success) return { ok: false, error: firstIssue(parsed.error) };

  const { error } = await auth.db.from('banners').delete().eq('id', parsed.data);
  if (error) return { ok: false, error: error.message };

  revalidatePath('/admin/banners');
  revalidatePath('/');
  return { ok: true, data: null };
}
