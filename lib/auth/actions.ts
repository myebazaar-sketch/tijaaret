'use server';

/**
 * Authentication: Email OTP + Phone (SMS) OTP via Supabase Auth.
 *
 * There is no password anywhere. The flow is:
 *   1. user submits email / phone   -> signInWithOtp()  (sends the code)
 *   2. user submits the 6-digit code -> verifyOtp()     (creates the session)
 *
 * The session is written to cookies by the server client, so `middleware.ts`
 * and every Server Component immediately see the user.
 *
 * IMPORTANT (Supabase dashboard):
 *   Authentication -> Email Templates -> Magic Link must include {{ .Token }}
 *   if you want the 6-digit code rather than a click-through link.
 *   Authentication -> Providers -> Phone needs an SMS provider (Twilio, etc.).
 */

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { z } from 'zod';
import { createSupabaseServerClient } from '@/lib/supabaseServer';
import { getSiteUrl } from '@/lib/env';
import type { AuthActionState } from './types';

/* -------------------------------------------------------------------------- */
/*  Validation                                                                */
/* -------------------------------------------------------------------------- */

const emailStepSchema = z.object({
  email: z.string().trim().email('Enter a valid email address.'),
  next: z.string().optional(),
});

const emailVerifySchema = z.object({
  email: z.string().trim().email(),
  token: z
    .string()
    .trim()
    .regex(/^\d{6}$/, 'The code is 6 digits.'),
  next: z.string().optional(),
});

const phoneStepSchema = z.object({
  phone: z
    .string()
    .trim()
    .regex(/^\+[1-9]\d{7,14}$/, 'Use international format, e.g. +919876543210.'),
  next: z.string().optional(),
});

const phoneVerifySchema = z.object({
  phone: z.string().trim().regex(/^\+[1-9]\d{7,14}$/),
  token: z.string().trim().regex(/^\d{6}$/, 'The code is 6 digits.'),
  next: z.string().optional(),
});

/** Only allow same-origin relative redirects (prevents open-redirect abuse). */
function safeNext(value: unknown): string {
  const next = typeof value === 'string' ? value : '';
  if (!next.startsWith('/') || next.startsWith('//')) return '/';
  return next;
}

/* -------------------------------------------------------------------------- */
/*  Email OTP                                                                 */
/* -------------------------------------------------------------------------- */

export async function requestEmailOtp(
  _prevState: AuthActionState,
  formData: FormData,
): Promise<AuthActionState> {
  const parsed = emailStepSchema.safeParse({
    email: formData.get('email'),
    next: formData.get('next') ?? undefined,
  });

  if (!parsed.success) {
    return {
      status: 'error',
      message: parsed.error.issues[0]?.message ?? 'Invalid email.',
      field: 'email',
    };
  }

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.auth.signInWithOtp({
    email: parsed.data.email,
    options: {
      shouldCreateUser: true,
      emailRedirectTo: `${getSiteUrl()}/auth/callback`,
    },
  });

  if (error) {
    return { status: 'error', message: error.message, field: 'email' };
  }

  return {
    status: 'otp_sent',
    message: `We sent a 6-digit code to ${parsed.data.email}.`,
  };
}

export async function verifyEmailOtp(
  _prevState: AuthActionState,
  formData: FormData,
): Promise<AuthActionState> {
  const parsed = emailVerifySchema.safeParse({
    email: formData.get('email'),
    token: formData.get('token'),
    next: formData.get('next') ?? undefined,
  });

  if (!parsed.success) {
    return {
      status: 'error',
      message: parsed.error.issues[0]?.message ?? 'Invalid code.',
      field: 'token',
    };
  }

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.auth.verifyOtp({
    email: parsed.data.email,
    token: parsed.data.token,
    type: 'email',
  });

  if (error) {
    return { status: 'error', message: error.message, field: 'token' };
  }

  const destination = safeNext(parsed.data.next);
  revalidatePath('/', 'layout');
  redirect(destination);
}

/* -------------------------------------------------------------------------- */
/*  Phone OTP                                                                 */
/* -------------------------------------------------------------------------- */

export async function requestPhoneOtp(
  _prevState: AuthActionState,
  formData: FormData,
): Promise<AuthActionState> {
  const parsed = phoneStepSchema.safeParse({
    phone: formData.get('phone'),
    next: formData.get('next') ?? undefined,
  });

  if (!parsed.success) {
    return {
      status: 'error',
      message: parsed.error.issues[0]?.message ?? 'Invalid phone number.',
      field: 'phone',
    };
  }

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.auth.signInWithOtp({
    phone: parsed.data.phone,
    options: { shouldCreateUser: true },
  });

  if (error) {
    return { status: 'error', message: error.message, field: 'phone' };
  }

  return {
    status: 'otp_sent',
    message: `We sent a 6-digit code to ${parsed.data.phone}.`,
  };
}

export async function verifyPhoneOtp(
  _prevState: AuthActionState,
  formData: FormData,
): Promise<AuthActionState> {
  const parsed = phoneVerifySchema.safeParse({
    phone: formData.get('phone'),
    token: formData.get('token'),
    next: formData.get('next') ?? undefined,
  });

  if (!parsed.success) {
    return {
      status: 'error',
      message: parsed.error.issues[0]?.message ?? 'Invalid code.',
      field: 'token',
    };
  }

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.auth.verifyOtp({
    phone: parsed.data.phone,
    token: parsed.data.token,
    type: 'sms',
  });

  if (error) {
    return { status: 'error', message: error.message, field: 'token' };
  }

  const destination = safeNext(parsed.data.next);
  revalidatePath('/', 'layout');
  redirect(destination);
}

/* -------------------------------------------------------------------------- */
/*  Sign out                                                                  */
/* -------------------------------------------------------------------------- */

export async function signOut(): Promise<void> {
  const supabase = await createSupabaseServerClient();
  await supabase.auth.signOut();
  revalidatePath('/', 'layout');
  redirect('/');
}
