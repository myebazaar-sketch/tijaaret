#!/usr/bin/env node
/**
 * Apply a SQL file to the Supabase project (schema migrations).
 *
 * Why a separate script? The keys in `.env.local` (anon + service_role) are
 * PostgREST keys: they can read and write *rows*, but PostgREST refuses DDL
 * (`create table`, `alter table`, `grant`, …). Schema changes need one of:
 *
 *   a) the SQL Editor in the Supabase dashboard, or
 *   b) a Supabase *personal access token* (`sbp_…`) used through the
 *      Management API — which is what this script does, or
 *   c) a direct Postgres connection string (psql).
 *
 * Usage:
 *   SUPABASE_ACCESS_TOKEN=sbp_xxx node scripts/db-apply.mjs supabase/local-selling.sql
 *   SUPABASE_ACCESS_TOKEN=sbp_xxx node scripts/db-apply.mjs --verify
 *
 * Create a token at: https://supabase.com/dashboard/account/tokens
 * Keep it in your shell only — never commit it or paste it into a chat.
 *
 * Reads NEXT_PUBLIC_SUPABASE_URL from .env.local (or the environment) to find
 * the project ref.
 */

import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';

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

const projectUrl = env.NEXT_PUBLIC_SUPABASE_URL ?? '';
const projectRef = projectUrl.match(/https:\/\/([a-z0-9]+)\.supabase\.co/i)?.[1] ?? '';
const token = env.SUPABASE_ACCESS_TOKEN ?? '';

if (!projectRef) {
  console.error('NEXT_PUBLIC_SUPABASE_URL is missing or not a *.supabase.co URL.');
  process.exit(1);
}

if (!token.startsWith('sbp_')) {
  console.error(
    [
      'SUPABASE_ACCESS_TOKEN is missing.',
      '',
      'The anon / service_role keys cannot run DDL. Create a personal access',
      'token (starts with sbp_) at https://supabase.com/dashboard/account/tokens',
      'and export it in YOUR terminal — the token never needs to be shared:',
      '',
      '  export SUPABASE_ACCESS_TOKEN=sbp_...',
      '  node scripts/db-apply.mjs supabase/local-selling.sql',
      '',
      'Or paste the file into Dashboard -> SQL Editor -> New query -> Run.',
    ].join('\n'),
  );
  process.exit(1);
}

const VERIFY_SQL = `
select
  has_column_privilege('anon', 'public.products', 'local_city', 'select')          as anon_can_read_city,
  has_column_privilege('anon', 'public.products', 'local_address', 'select')       as anon_can_read_address,
  has_column_privilege('anon', 'public.products', 'local_phone', 'select')         as anon_can_read_phone,
  has_column_privilege('anon', 'public.sellers',  'default_local_address', 'select') as anon_can_read_store_address,
  (select count(*) from information_schema.columns
    where table_schema = 'public' and table_name = 'products' and column_name = 'selling_type') as products_selling_type_columns,
  (select count(*) from information_schema.columns
    where table_schema = 'public' and table_name = 'sellers' and column_name = 'default_selling_type') as sellers_default_type_columns;
`;

const arg = process.argv[2];
const verify = arg === '--verify';

if (!arg) {
  console.error('Usage: node scripts/db-apply.mjs <file.sql> | --verify');
  process.exit(1);
}

let query = VERIFY_SQL;
if (!verify) {
  const file = resolve(arg);
  if (!existsSync(file)) {
    console.error(`SQL file not found: ${file}`);
    process.exit(1);
  }
  query = readFileSync(file, 'utf8');
}

const response = await fetch(`https://api.supabase.com/v1/projects/${projectRef}/database/query`, {
  method: 'POST',
  headers: {
    Authorization: `Bearer ${token}`,
    'Content-Type': 'application/json',
  },
  body: JSON.stringify({ query }),
});

const text = await response.text();

if (!response.ok) {
  console.error(`Request failed: HTTP ${response.status}`);
  console.error(text.slice(0, 2000));
  process.exit(1);
}

if (verify) {
  try {
    console.log(JSON.stringify(JSON.parse(text), null, 2));
  } catch {
    console.log(text);
  }
} else {
  console.log(`Applied ${arg} to project ${projectRef}.`);
  console.log('Run `node scripts/db-apply.mjs --verify` to confirm the column grants.');
}
