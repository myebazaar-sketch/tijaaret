import Link from 'next/link';
import { env } from '@/lib/env';

/**
 * Shared login/signup shell: left brand panel, right form column.
 * Server Component — no session reads, so it stays cacheable.
 */
export function AuthShell({
  headline,
  blurb,
  children,
}: {
  headline: string;
  blurb: string;
  children: React.ReactNode;
}) {
  return (
    <div className="grid min-h-screen lg:grid-cols-2">
      {/* Brand panel */}
      <div className="hidden flex-col justify-between bg-brand-700 p-12 text-white lg:flex">
        <div />
        <div>
          <Link
            href="/"
            className="font-brand mb-8 inline-block text-3xl font-semibold tracking-tight text-white"
          >
            {env.siteName}.com
          </Link>
          <h1 className="text-3xl font-bold leading-tight">{headline}</h1>
          <p className="mt-4 max-w-sm text-sm leading-relaxed text-brand-100">{blurb}</p>
        </div>
        <p className="text-xs text-brand-200">
          © {new Date().getFullYear()} {env.siteName}
        </p>
      </div>

      {/* Form panel */}
      <div className="flex flex-col items-center justify-center px-4 py-16">
        <div className="w-full max-w-md">{children}</div>
      </div>
    </div>
  );
}
