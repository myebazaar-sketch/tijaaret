import { env, getSiteUrl } from '@/lib/env';

/**
 * Transactional email — provider-agnostic entry point.
 *
 * We talk to Resend's REST API with `fetch` instead of pulling in an SDK, so
 * there is no dependency to install and nothing to patch. Any provider that
 * accepts a JSON POST can be swapped in below.
 *
 * Configuration (server-only):
 *   RESEND_API_KEY  -> https://resend.com/api-keys   (starts with `re_`)
 *   EMAIL_FROM      -> e.g. "Tijaaret <orders@tijaaret.com>"
 *                      The domain in this address must be verified at Resend.
 *
 * When the key is missing (local dev, preview builds) sending is skipped and a
 * single warning is logged; callers never have to care and a failed email can
 * never fail an order.
 */

export interface SendEmailInput {
  to: string | string[];
  subject: string;
  html: string;
  replyTo?: string;
}

let warnedAboutMissingKey = false;

export function isEmailConfigured(): boolean {
  return Boolean(process.env.RESEND_API_KEY);
}

export async function sendEmail(input: SendEmailInput): Promise<boolean> {
  const apiKey = process.env.RESEND_API_KEY;
  const recipients = (Array.isArray(input.to) ? input.to : [input.to])
    .map((value) => value.trim())
    .filter(Boolean);

  if (recipients.length === 0) return false;

  if (!apiKey) {
    if (!warnedAboutMissingKey && process.env.NODE_ENV !== 'production') {
      console.warn(
        '[email] RESEND_API_KEY is not set — outgoing email is disabled. ' +
          `Skipped: “${input.subject}”`,
      );
      warnedAboutMissingKey = true;
    }
    return false;
  }

  // Abort so a slow provider cannot hold a Server Action open.
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 10_000);

  try {
    const response = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: env.emailFrom,
        to: recipients,
        subject: input.subject,
        html: input.html,
        ...(input.replyTo ? { reply_to: input.replyTo } : {}),
      }),
      signal: controller.signal,
    });

    if (!response.ok) {
      const detail = await response.text().catch(() => '');
      console.error(
        `[email] provider rejected “${input.subject}” (${response.status}): ${detail.slice(0, 300)}`,
      );
      return false;
    }

    return true;
  } catch (error) {
    console.error('[email] send failed:', error instanceof Error ? error.message : error);
    return false;
  } finally {
    clearTimeout(timeout);
  }
}

/** Absolute URL of the site logo, used by every template. */
export function emailLogoUrl(): string {
  return `${getSiteUrl()}/logo.png`;
}
