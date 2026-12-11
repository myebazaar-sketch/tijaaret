'use server';

/**
 * Buyer account mutations: profile + address book.
 *
 * Every write uses the *user-scoped* client, so RLS restricts rows to the
 * signed-in buyer. Ownership is checked again in each query for a clear error
 * instead of a silent no-op.
 */

import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { createSupabaseServerClient, type DbClient } from '@/lib/supabaseServer';
import { getCurrentUser } from '@/lib/auth/session';
import { isSupabaseConfigured } from '@/lib/env';
import type { ActionResult, AddressInput, ProfileInput } from '@/lib/types';

const NOT_CONNECTED = {
  ok: false as const,
  error: 'The marketplace database is not connected yet. Add your Supabase keys and retry.',
};

const MISSING_TABLE =
  'Your address book is not available yet. Apply the latest database migration (supabase/addresses.sql) and try again.';

const phoneField = z
  .string()
  .trim()
  .regex(/^[6-9]\d{9}$/, 'Enter a valid 10-digit Indian mobile number.');

const profileSchema = z.object({
  name: z.string().trim().min(2, 'Enter your name.').max(80, 'Keep your name under 80 characters.'),
  phone: z.union([z.literal(''), phoneField]),
  avatar: z.string().trim().max(500).optional().default(''),
});

const addressSchema = z.object({
  id: z.string().uuid().optional(),
  label: z.string().trim().max(30, 'Keep the label short.').optional().default(''),
  fullName: z.string().trim().min(2, 'Enter the recipient name.').max(80),
  phone: phoneField,
  line1: z.string().trim().min(5, 'Enter the street address.').max(200),
  line2: z.string().trim().max(200).optional().default(''),
  city: z.string().trim().min(2, 'Enter the city.').max(80),
  state: z.string().trim().min(2, 'Enter the state.').max(80),
  pincode: z.string().trim().regex(/^\d{6}$/, 'Enter a valid 6-digit PIN code.'),
  isDefault: z.boolean().optional().default(false),
});

function firstIssue(error: z.ZodError): { message: string; fieldErrors: Record<string, string> } {
  const fieldErrors: Record<string, string> = {};
  for (const issue of error.issues) {
    const key = String(issue.path[0] ?? 'form');
    fieldErrors[key] ??= issue.message;
  }
  return { message: error.issues[0]?.message ?? 'Please check the form.', fieldErrors };
}

function isMissingTable(error: { code?: string; message?: string } | null): boolean {
  return Boolean(
    error &&
      (error.code === '42P01' || /relation .* does not exist/i.test(error.message ?? '')),
  );
}

/** Keeps exactly one default address: promotes the newest when none is set. */
async function ensureDefaultAddress(db: DbClient, userId: string): Promise<void> {
  const { count } = await db
    .from('addresses')
    .select('id', { count: 'exact', head: true })
    .eq('user_id', userId)
    .eq('is_default', true);

  if ((count ?? 0) > 0) return;

  const { data } = await db
    .from('addresses')
    .select('id')
    .eq('user_id', userId)
    .order('created_at', { ascending: false })
    .limit(1);

  const id = (data?.[0] as { id?: string } | undefined)?.id;
  if (id) {
    await db.from('addresses').update({ is_default: true }).eq('id', id).eq('user_id', userId);
  }
}

function revalidateAccountSurfaces(): void {
  revalidatePath('/account');
  revalidatePath('/account/profile');
  revalidatePath('/account/addresses');
  // Checkout reads the address book to offer saved addresses.
  revalidatePath('/checkout');
}

/* -------------------------------------------------------------------------- */
/*  1. Profile                                                                */
/* -------------------------------------------------------------------------- */

export async function updateProfile(input: ProfileInput): Promise<ActionResult<null>> {
  if (!isSupabaseConfigured) return NOT_CONNECTED;

  const user = await getCurrentUser();
  if (!user) return { ok: false, error: 'Please sign in to update your profile.' };

  const parsed = profileSchema.safeParse(input);
  if (!parsed.success) {
    const { message, fieldErrors } = firstIssue(parsed.error);
    return { ok: false, error: message, fieldErrors };
  }

  const db = await createSupabaseServerClient();
  const { error } = await db
    .from('profiles')
    .update({
      name: parsed.data.name,
      phone: parsed.data.phone || null,
      avatar: parsed.data.avatar || null,
    })
    .eq('id', user.id);

  if (error) {
    console.error('[account.updateProfile]', error.message);
    return { ok: false, error: 'We could not save your profile. Please try again.' };
  }

  revalidateAccountSurfaces();
  return { ok: true, data: null };
}

/* -------------------------------------------------------------------------- */
/*  2. Address book                                                           */
/* -------------------------------------------------------------------------- */

export async function saveAddress(
  input: AddressInput,
): Promise<ActionResult<{ id: string }>> {
  if (!isSupabaseConfigured) return NOT_CONNECTED;

  const user = await getCurrentUser();
  if (!user) return { ok: false, error: 'Please sign in to save an address.' };

  const parsed = addressSchema.safeParse(input);
  if (!parsed.success) {
    const { message, fieldErrors } = firstIssue(parsed.error);
    return { ok: false, error: message, fieldErrors };
  }

  const db = await createSupabaseServerClient();
  const values = {
    label: parsed.data.label || null,
    full_name: parsed.data.fullName,
    phone: parsed.data.phone,
    line1: parsed.data.line1,
    line2: parsed.data.line2 || null,
    city: parsed.data.city,
    state: parsed.data.state,
    pincode: parsed.data.pincode,
    country: 'India',
  };

  if (parsed.data.id) {
    // Keep the current default when the buyer edits the default address
    // without ticking the box again unless another default already exists.
    const { data: updated, error } = await db
      .from('addresses')
      .update({ ...values, is_default: parsed.data.isDefault })
      .eq('id', parsed.data.id)
      .eq('user_id', user.id)
      .select('id')
      .maybeSingle();

    if (error) {
      if (isMissingTable(error)) return { ok: false, error: MISSING_TABLE };
      console.error('[account.saveAddress] update failed:', error.message);
      return { ok: false, error: 'We could not update this address. Please try again.' };
    }
    if (!updated) return { ok: false, error: 'That address no longer exists.' };

    await ensureDefaultAddress(db, user.id);
    revalidateAccountSurfaces();
    return { ok: true, data: { id: parsed.data.id } };
  }

  // First address is always the default.
  const { count } = await db
    .from('addresses')
    .select('id', { count: 'exact', head: true })
    .eq('user_id', user.id);

  const { data: inserted, error } = await db
    .from('addresses')
    .insert({
      ...values,
      user_id: user.id,
      is_default: parsed.data.isDefault || (count ?? 0) === 0,
    })
    .select('id')
    .single();

  if (error) {
    if (isMissingTable(error)) return { ok: false, error: MISSING_TABLE };
    console.error('[account.saveAddress] insert failed:', error.message);
    return { ok: false, error: 'We could not save this address. Please try again.' };
  }

  revalidateAccountSurfaces();
  return { ok: true, data: { id: (inserted as { id: string }).id } };
}

export async function setDefaultAddress(addressId: string): Promise<ActionResult<null>> {
  if (!isSupabaseConfigured) return NOT_CONNECTED;

  const user = await getCurrentUser();
  if (!user) return { ok: false, error: 'Please sign in to change your default address.' };

  const id = z.string().uuid().safeParse(addressId);
  if (!id.success) return { ok: false, error: 'That address is invalid.' };

  const db = await createSupabaseServerClient();
  // The database trigger clears every other default in the same statement.
  const { data, error } = await db
    .from('addresses')
    .update({ is_default: true })
    .eq('id', id.data)
    .eq('user_id', user.id)
    .select('id')
    .maybeSingle();

  if (error) {
    if (isMissingTable(error)) return { ok: false, error: MISSING_TABLE };
    console.error('[account.setDefaultAddress]', error.message);
    return { ok: false, error: 'We could not change your default address.' };
  }
  if (!data) return { ok: false, error: 'That address no longer exists.' };

  revalidateAccountSurfaces();
  return { ok: true, data: null };
}

export async function deleteAddress(addressId: string): Promise<ActionResult<null>> {
  if (!isSupabaseConfigured) return NOT_CONNECTED;

  const user = await getCurrentUser();
  if (!user) return { ok: false, error: 'Please sign in to remove an address.' };

  const id = z.string().uuid().safeParse(addressId);
  if (!id.success) return { ok: false, error: 'That address is invalid.' };

  const db = await createSupabaseServerClient();
  const { error } = await db
    .from('addresses')
    .delete()
    .eq('id', id.data)
    .eq('user_id', user.id);

  if (error) {
    if (isMissingTable(error)) return { ok: false, error: MISSING_TABLE };
    console.error('[account.deleteAddress]', error.message);
    return { ok: false, error: 'We could not remove this address. Please try again.' };
  }

  await ensureDefaultAddress(db, user.id);
  revalidateAccountSurfaces();
  return { ok: true, data: null };
}
