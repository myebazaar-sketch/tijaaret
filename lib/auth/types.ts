/**
 * Shared auth types.
 *
 * Kept out of `actions.ts` on purpose: a "use server" module may only export
 * async functions, so plain objects/constants live here instead.
 */

export type AuthActionState = {
  status: 'idle' | 'error' | 'otp_sent';
  message: string;
  /** Which field the UI should highlight. */
  field?: 'email' | 'phone' | 'token';
};

export const initialAuthState: AuthActionState = { status: 'idle', message: '' };
