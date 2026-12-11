'use client';

/**
 * OTP login form — the only interactive part of /login.
 *
 * Two steps, two channels:
 *   email  -> requestEmailOtp() / verifyEmailOtp()
 *   phone  -> requestPhoneOtp() / verifyPhoneOtp()
 *
 * Server Actions do the actual work; this component only owns *which* step is
 * visible and shows the returned error message.
 */

import { useActionState, useEffect, useState } from 'react';
import {
  requestEmailOtp,
  requestPhoneOtp,
  verifyEmailOtp,
  verifyPhoneOtp,
} from '@/lib/auth/actions';
import { initialAuthState, type AuthActionState } from '@/lib/auth/types';

type Method = 'email' | 'phone';
type Phase = 'request' | 'verify';

/** Single action entry point so `useActionState` keeps a stable reference. */
async function otpAction(prevState: AuthActionState, formData: FormData): Promise<AuthActionState> {
  const method = String(formData.get('method') ?? 'email');
  const phase = String(formData.get('phase') ?? 'request');

  if (method === 'phone') {
    return phase === 'verify'
      ? verifyPhoneOtp(prevState, formData)
      : requestPhoneOtp(prevState, formData);
  }

  return phase === 'verify' ? verifyEmailOtp(prevState, formData) : requestEmailOtp(prevState, formData);
}

export function OtpLoginForm({ next = '/' }: { next?: string }) {
  const [method, setMethod] = useState<Method>('email');
  const [identifier, setIdentifier] = useState('');
  const [phase, setPhase] = useState<Phase>('request');
  const [state, formAction, pending] = useActionState(otpAction, initialAuthState);

  // Move to the code step as soon as the server confirms the OTP was sent.
  useEffect(() => {
    if (state.status === 'otp_sent') setPhase('verify');
  }, [state.status]);

  const switchMethod = (next: Method) => {
    setMethod(next);
    setPhase('request');
    setIdentifier('');
  };

  const error = state.status === 'error' ? state.message : null;

  return (
    <div className="w-full max-w-md">
      {/* ------------------------- Method switcher ------------------------- */}
      {phase === 'request' && (
        <div className="mb-6 grid grid-cols-2 gap-1 rounded-lg bg-stone-100 p-1">
          {(['email', 'phone'] as const).map((option) => (
            <button
              key={option}
              type="button"
              onClick={() => switchMethod(option)}
              aria-pressed={method === option}
              className={`rounded-md px-3 py-2 text-sm font-medium transition-colors ${
                method === option ? 'bg-white text-ink shadow-sm' : 'text-ink-mute'
              }`}
            >
              {option === 'email' ? 'Email code' : 'Phone code'}
            </button>
          ))}
        </div>
      )}

      {/* ---------------------------- Step 1 ------------------------------ */}
      {phase === 'request' && (
        <form action={formAction} className="space-y-4">
          <input type="hidden" name="phase" value="request" />
          <input type="hidden" name="method" value={method} />
          <input type="hidden" name="next" value={next} />

          <div>
            <label htmlFor="identifier" className="mb-1.5 block text-sm font-medium text-ink">
              {method === 'email' ? 'Email address' : 'Phone number'}
            </label>
            {method === 'email' ? (
              <input
                id="identifier"
                name="email"
                type="email"
                autoComplete="email"
                required
                placeholder="you@example.com"
                value={identifier}
                onChange={(event) => setIdentifier(event.target.value)}
                className="input"
              />
            ) : (
              <input
                id="identifier"
                name="phone"
                type="tel"
                autoComplete="tel"
                required
                placeholder="+919876543210"
                value={identifier}
                onChange={(event) => setIdentifier(event.target.value)}
                className="input"
              />
            )}
            <p className="mt-1.5 text-xs text-ink-mute">
              {method === 'email'
                ? 'We’ll email you a one-time code. No password needed.'
                : 'Include the country code, e.g. +91 for India.'}
            </p>
          </div>

          {error && (
            <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
              {error}
            </p>
          )}

          <button type="submit" disabled={pending} className="btn-primary w-full">
            {pending ? 'Sending…' : 'Send code'}
          </button>
        </form>
      )}

      {/* ---------------------------- Step 2 ------------------------------ */}
      {phase === 'verify' && (
        <form action={formAction} className="space-y-4">
          <input type="hidden" name="phase" value="verify" />
          <input type="hidden" name="method" value={method} />
          <input type="hidden" name="next" value={next} />
          {/* The identifier carried over from step 1. */}
          <input type="hidden" name={method} value={identifier} />

          <div>
            <label htmlFor="token" className="mb-1.5 block text-sm font-medium text-ink">
              Verification code
            </label>
            <input
              id="token"
              name="token"
              inputMode="numeric"
              // Supabase OTP length is configurable (6-10 digits) — never cap at 6.
              pattern="[0-9]{6,10}"
              maxLength={10}
              autoComplete="one-time-code"
              required
              placeholder="Enter the code"
              className="input text-center text-lg tracking-[0.35em]"
            />
            <p className="mt-1.5 text-xs text-ink-mute">
              {state.status === 'otp_sent' ? state.message : `Sent to ${identifier}.`}
            </p>
          </div>

          {error && (
            <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
              {error}
            </p>
          )}

          <button type="submit" disabled={pending} className="btn-primary w-full">
            {pending ? 'Verifying…' : 'Verify & continue'}
          </button>

          <button
            type="button"
            onClick={() => setPhase('request')}
            className="w-full text-center text-xs font-medium text-ink-mute hover:text-spice-700"
          >
            Use a different {method === 'email' ? 'email' : 'number'}
          </button>
        </form>
      )}
    </div>
  );
}
