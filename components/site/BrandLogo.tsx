import Image from 'next/image';
import logo from '@/public/logo.png';
import { env } from '@/lib/env';

/**
 * Site logo.
 *
 * The artwork is imported into the bundle instead of being probed on disk with
 * `fs.existsSync()` at render time. On Vercel `public/` is served by the CDN and
 * is **not** copied into the serverless functions, so an `fs` check succeeds
 * while `next build` prerenders a page (the file is on disk then) but returns
 * false for every dynamic render and every ISR re-render. The header would then
 * silently fall back to the letter badge shortly after deploy.
 *
 * A static import puts the file in the module graph, so it is traced into the
 * function bundle and cache-busted together with the code that renders it.
 *
 * To change the artwork, replace `public/logo.png`: transparent PNG, roughly
 * 2:1, 72-96 px tall, under 200 KB (the header renders it 44 px tall).
 */

/**
 * Always true now that the artwork is a bundled import. The header keeps it to
 * decide whether the brand name still needs to be printed next to the image (a
 * wordmark already contains it).
 */
export const HAS_BRAND_LOGO: boolean = true;

interface BrandLogoProps {
  /** Height utility for the image, e.g. `h-11` (header). */
  className?: string;
}

export function BrandLogo({ className = 'h-9' }: BrandLogoProps) {
  return (
    <Image
      src={logo}
      alt={`${env.siteName} logo`}
      // Width and height come from the imported file; CSS keeps the height
      // fixed and the width proportional, so any aspect ratio works.
      priority
      className={`${className} w-auto object-contain`}
    />
  );
}
