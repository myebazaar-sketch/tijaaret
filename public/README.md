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

Favicon: put a 512×512 PNG at `app/icon.png` and it becomes the browser tab
icon automatically (Next.js App Router file convention).

Homepage artwork (replace these, keep the filenames):

  - `hero.jpg`   — 4:3 illustration, ~1200×900, under 200 KB. Rendered at
                   up to 380 px tall in the hero.
  - `blog-1.jpg` — 4:3 thumbnail (~480×360).
  - `blog-2.jpg` — 4:3 thumbnail (~480×360).
  - `blog-3.jpg` — 4:3 thumbnail (~480×360).

The `blog-*.jpg` files are only used as fallbacks until the blog has three
approved posts with cover images.
