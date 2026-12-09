#!/usr/bin/env node
/**
 * Grant (or revoke) the admin role for an email address.
 *
 * Usage:
 *   node scripts/make-admin.mjs shaikhemran@gmail.com
 *   node scripts/make-admin.mjs shaikhemran@gmail.com --create   # create the auth user if missing
 *   node scripts/make-admin.mjs someone@example.com --revoke
 *
 * Reads credentials from .env.local (or the process environment), so the
 * service-role key never has to be pasted into a terminal or a chat window.
 *
 * Requires:
 *   NEXT_PUBLIC_SUPABASE_URL
 *   SUPABASE_SERVICE_ROLE_KEY
 */

import { existsSync, readFileSync } from 'node:fs';
import { createClient } from '@supabase/supabase-js';

/* -------------------------------------------------------------------------- */
/*  Minimal .env.local loader (no extra dependency)                            */
/* -------------------------------------------------------------------------- */
function loadEnvLocal() {
  if (!existsSync('.env.local')) return {};

  const env = {};
  for (const rawLine of readFileSync('.env.local', 'utf8').split('\n')) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;

    const separator = line.indexOf('=');
    if (separator === -1) continue;

    const key = line.slice(0, separator).trim();
    let value = line.slice(separator + 1).trim();

    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    env[key] = value;
  }
  return env;
}

const env = { ...loadEnvLocal(), ...process.env };

const url = env.NEXT_PUBLIC_SUPABASE_URL;
const serviceKey = env.SUPABASE_SERVICE_ROLE_KEY;

const email = (process.argv[2] ?? '').trim().toLowerCase();
const createIfMissing = process.argv.includes('--create');
const revoke = process.argv.includes('--revoke');
const targetRole = revoke ? 'buyer' : 'admin';

if (!url || !serviceKey) {
  console.error(
    '\n✗ Missing Supabase credentials.\n' +
      '  Create .env.local (cp .env.example .env.local) and set:\n' +
      '    NEXT_PUBLIC_SUPABASE_URL\n' +
      '    SUPABASE_SERVICE_ROLE_KEY\n',
  );
  process.exit(1);
}

if (!email || !email.includes('@')) {
  console.error('Usage: node scripts/make-admin.mjs <email> [--create] [--revoke]');
  process.exit(1);
}

const admin = createClient(url, serviceKey, {
  auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
});

/** The admin API has no email lookup, so page through users. */
async function findUserByEmail(target) {
  for (let page = 1; page <= 50; page += 1) {
    const { data, error } = await admin.auth.admin.listUsers({ page, perPage: 200 });
    if (error) throw error;

    const users = data?.users ?? [];
    const match = users.find((user) => (user.email ?? '').toLowerCase() === target);
    if (match) return match;
    if (users.length < 200) return null;
  }
  return null;
}

try {
  let user = await findUserByEmail(email);

  if (!user) {
    if (!createIfMissing) {
      console.error(
        `\n✗ No account exists for ${email}.\n` +
          '  Sign in once at /login (email OTP), then re-run this command.\n' +
          '  Or create the account now:  --create\n',
      );
      process.exit(2);
    }

    const { data, error } = await admin.auth.admin.createUser({
      email,
      email_confirm: true,
    });
    if (error) throw error;
    user = data.user;
    console.log(`• Created auth user ${email}`);
  }

  // The profile row is normally created by the on_auth_user_created trigger;
  // upsert covers accounts that predate it. Service-role calls pass the
  // `guard_profile_role` trigger because auth.role() === 'service_role'.
  const { error: upsertError } = await admin
    .from('profiles')
    .upsert({ id: user.id, role: targetRole }, { onConflict: 'id' });

  if (upsertError) {
    console.error(
      `\n✗ Could not update the profile: ${upsertError.message}\n` +
        '  Fall back to the SQL editor:\n' +
        `    update public.profiles set role = '${targetRole}' where id = '${user.id}';\n`,
    );
    process.exit(3);
  }

  const { data: profile, error: readError } = await admin
    .from('profiles')
    .select('id, role, name, phone')
    .eq('id', user.id)
    .single();

  if (readError) throw readError;

  console.log('\n✓ Done');
  console.log(`  email : ${email}`);
  console.log(`  user  : ${user.id}`);
  console.log(`  role  : ${profile.role}`);
  console.log('\n  Open /admin (no re-login needed — the role is read on every request).\n');
} catch (error) {
  console.error(`\n✗ ${error instanceof Error ? error.message : String(error)}\n`);
  process.exit(4);
}
