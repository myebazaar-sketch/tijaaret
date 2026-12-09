import type { NextRequest } from 'next/server';
import { NextResponse } from 'next/server';
import { isSupabaseConfigured } from '@/lib/env';

/**
 * Lightweight health probe for uptime monitors and Vercel checks.
 * Deliberately does not touch the database, so it stays fast and free.
 */
export async function GET(_request: NextRequest) {
  return NextResponse.json(
    {
      ok: true,
      service: 'tijaaret',
      supabaseConfigured: isSupabaseConfigured,
      timestamp: new Date().toISOString(),
    },
    { headers: { 'Cache-Control': 'no-store' } },
  );
}
