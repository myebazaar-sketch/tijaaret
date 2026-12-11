import fs from 'node:fs';
import path from 'node:path';
import Image from 'next/image';
import { env } from '@/lib/env';

/**
 * Site logo, resolved at build time from the `public/` folder.
 *
 * Drop a file named `logo.png` into `public/` and it replaces the letter badge
 * in the header — no code change, no env var. `logo.webp` and `logo.svg` work
 * too (checked in that order after the PNG).
 *
 * Recommended export: PNG with a transparent background, height 72-96 px,
 * width whatever the artwork needs (roughly 2:1 for a wordmark), under 200 KB.
 * The header renders it at 36 px tall, so anything smaller looks soft on
 * retina screens.
 *
 * Until a file exists, the component falls back to the brand square + name, so
 * the header never shows a broken image.
 */

const LOGO_CANDIDATES = [
  { file: 'logo.png', src: '/logo.png' },
  { file: 'logo.webp', src: '/logo.webp' },
  { file: 'logo.svg', src: '/logo.svg' },
] as const;

const logo = LOGO_CANDIDATES.find(({ file }) =>
  fs.existsSync(path.join(process.cwd(), 'public', file)),
);

/**
 * True when a logo file is present. The header uses it to decide whether the
 * brand name still needs to be printed next to the image (a wordmark already
 * contains it).
 */
export const HAS_BRAND_LOGO = Boolean(logo);

interface BrandLogoProps {
  /** Height utility for the image, e.g. `h-9` (default) or `h-12`. */
  className?: string;
}

export function BrandLogo({ className = 'h-9' }: BrandLogoProps) {
  if (logo) {
    return (
      <Image
        src={logo.src}
        alt={`${env.siteName} logo`}
        // Intrinsic size is only a hint — CSS keeps the height fixed and the
        // width proportional, so any aspect ratio works.
        width={147}
        height={48}
        priority
        className={`${className} w-auto object-contain`}
      />
    );
  }

  return (
    <span
      aria-hidden
      className={`grid ${className} aspect-square place-items-center rounded-lg bg-brand-600 text-lg font-bold text-white`}
    >
      {env.siteName.charAt(0)}
    </span>
  );
}
