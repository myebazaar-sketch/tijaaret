The site logo lives at `public/logo.png` and is imported directly by
`components/site/BrandLogo.tsx` (`import logo from '@/public/logo.png'`), so it
is bundled with the app instead of being read from disk at runtime.

To change the artwork, replace `public/logo.png` — keep the filename and the
import stays valid.

Export tips:
  - transparent background
  - 72–96 px tall (the header shows it at 36 px; retina screens need 2×)
  - under 200 KB
  - roughly 2:1 for a wordmark, or 1:1 for a square mark

Favicon artwork lives at `public/tijaaret_favicon.png` (1600×1600 source).
The browser-ready sizes are generated from it into `public/` and referenced by
`app/layout.tsx` (`icons`) plus `app/manifest.ts`:

  - `favicon.ico`          — 16/32/48, browser tab
  - `favicon-16x16.png`    — 16×16 PNG
  - `favicon-32x32.png`    — 32×32 PNG
  - `apple-touch-icon.png` — 180×180, white background (iOS)
  - `icon-192.png`         — 192×192 (Android / install)
  - `icon-512.png`         — 512×512 (Android / install)

To change the artwork, replace `public/tijaaret_favicon.png` and regenerate
those files (they are committed assets, not generated at build time).

Homepage artwork (replace these, keep the filenames):

  - `hero.jpg`   — wide 8:3 illustration, 1600×600, under 200 KB. Shown
                   uncropped on mobile and as a full-bleed background on sm+.
  - `blog-1.jpg` — 4:3 thumbnail (~480×360).
  - `blog-2.jpg` — 4:3 thumbnail (~480×360).
  - `blog-3.jpg` — 4:3 thumbnail (~480×360).

The `blog-*.jpg` files are only used as fallbacks until the blog has three
approved posts with cover images.
