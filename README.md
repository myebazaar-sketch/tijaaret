# Tijaaret — multi-seller marketplace (foundation)

A general multi-seller marketplace for **all products, for all buyers in India** — fashion,
grocery, home, beauty, electronics and more. Multiple sellers register, list their own products
and manage orders; buyers browse, search and buy; admins approve sellers and products.

**Tagline:** Niyat Saaf, Deal Laajawab · **Domain:** Tijaaret.com · **Currency:** INR (₹)

> **Status:** foundation only. No product forms, cart or checkout yet — but the schema,
> security model, SEO layer, auth flow and folder structure are complete and build-clean.

---

## 1. Stack

| Layer      | Choice                                              |
| ---------- | --------------------------------------------------- |
| Framework  | Next.js 15 (App Router) + TypeScript                |
| Styling    | Tailwind CSS 3 (+ `clsx` / `tailwind-merge`)        |
| Database   | Supabase Postgres (RLS on every table)              |
| Auth       | Supabase Auth — Email OTP + Phone (SMS) OTP         |
| Storage    | Supabase Storage (3 public buckets)                 |
| Validation | Zod (server actions)                                |
| Hosting    | Vercel (Node runtime — **not** shared hosting)      |
| Repo       | GitHub                                              |

---

## 2. Folder structure

```
tijaaret/
├── app/
│   ├── (public)/                        # crawlable, cacheable marketing + catalogue
│   │   ├── layout.tsx                   # header + footer shell (no session reads)
│   │   ├── page.tsx                     # "/"            — home
│   │   ├── become-a-seller/page.tsx     # "/become-a-seller"
│   │   ├── category/[slug]/page.tsx     # "/category/[slug]"
│   │   ├── product/[slug]/page.tsx      # "/product/[slug]"
│   │   ├── search/page.tsx              # "/search?q="
│   │   └── seller/[store_slug]/page.tsx # "/seller/[store_slug]"  (public storefront)
│   ├── (auth)/
│   │   ├── login/page.tsx               # "/login"
│   │   └── signup/page.tsx              # "/signup"
│   ├── (buyer)/
│   │   ├── layout.tsx                   # account chrome + sidebar (auth-guarded)
│   │   ├── account/page.tsx             # "/account"           — buyer dashboard
│   │   ├── account/profile/page.tsx     # "/account/profile"
│   │   ├── account/addresses/page.tsx   # "/account/addresses"
│   │   ├── orders/page.tsx              # "/orders"            — order history
│   │   └── orders/[id]/page.tsx         # "/orders/[id]"       — order detail
│   ├── (seller)/seller/
│   │   ├── layout.tsx                   # guards + seller chrome
│   │   └── dashboard/page.tsx           # "/seller/dashboard"
│   ├── (admin)/admin/
│   │   ├── layout.tsx                   # guards + admin chrome
│   │   └── page.tsx                     # "/admin"
│   ├── api/health/route.ts              # uptime probe
│   ├── auth/callback/route.ts           # PKCE / OAuth code exchange
│   ├── auth/confirm/route.ts            # email token_hash confirmation
│   ├── layout.tsx                       # <html>, global metadata, Organization JSON-LD
│   ├── globals.css                      # Tailwind layers + design tokens
│   ├── not-found.tsx
│   ├── error.tsx
│   ├── robots.ts                        # "/robots.txt"
│   └── sitemap.ts                       # "/sitemap.xml" (dynamic, from Supabase)
├── components/
│   ├── JsonLd.tsx                       # Product / Organization / Breadcrumb / Store
│   ├── auth/OtpLoginForm.tsx            # client island (useActionState)
│   ├── auth/UserMenu.tsx                # client island (session-aware header button)
│   ├── product/ProductCard.tsx
│   ├── site/Header.tsx
│   ├── site/Footer.tsx
│   └── ui/EmptyState.tsx                # EmptyState + PageHeader
├── lib/
│   ├── auth/
│   │   ├── actions.ts                   # "use server" — OTP send/verify, sign out
│   │   ├── session.ts                   # getCurrentUser / requireSeller / requireAdmin
│   │   └── types.ts                     # shared action state
│   ├── queries/
│   │   ├── admin.ts                     # approval queue + counters
│   │   ├── categories.ts
│   │   ├── products.ts
│   │   └── sellers.ts
│   ├── env.ts                           # typed env access + site URL resolution
│   ├── seo.ts                           # buildMetadata() + JSON-LD builders
│   ├── supabaseAdmin.ts                 # service-role client (server only)
│   ├── supabaseClient.ts                # browser client
│   ├── supabaseServer.ts                # cookie client + stateless public client
│   ├── types.ts                         # domain types mirroring the schema
│   └── utils.ts                         # cn, slugify, formatPrice, storagePublicUrl
├── supabase/
│   └── schema.sql                       # paste into the Supabase SQL editor
├── middleware.ts                        # session refresh + route guards
├── .env.example
├── next.config.js
├── tailwind.config.js
├── postcss.config.js
├── tsconfig.json
└── package.json
```

`legacy-php/` holds the previous static PHP site that used to live at the repo root.
It is dead code kept only for reference — delete it once you no longer need it.

---

## 3. URL structure

| URL                        | Rendering                       | Indexable | Purpose                                    |
| -------------------------- | ------------------------------- | --------- | ------------------------------------------ |
| `/`                        | Static + ISR (5 min)            | ✅        | Home, categories, new arrivals, stores     |
| `/category/[slug]`         | SSG + ISR (10 min)              | ✅        | Category listing                           |
| `/seller/[store_slug]`     | SSG + ISR (10 min)              | ✅        | Storefront                                 |
| `/product/[slug]`          | SSG + ISR (15 min)              | ✅        | Product detail (Product JSON-LD)           |
| `/search?q=`               | Dynamic                         | ❌ noindex | Search results (thin/duplicate risk)       |
| `/login`                   | Dynamic                         | ❌        | Email / phone OTP + Google                 |
| `/signup`                  | Dynamic                         | ❌        | Create account with OTP or Google          |
| `/account`                 | Dynamic, auth-guarded           | ❌        | Buyer dashboard (stats + recent orders)    |
| `/account/profile`         | Dynamic, auth-guarded           | ❌        | Name, mobile number, avatar                |
| `/account/addresses`       | Dynamic, auth-guarded           | ❌        | Address book + default address             |
| `/orders`                  | Dynamic, auth-guarded           | ❌        | Order history with status filters          |
| `/orders/[id]`             | Dynamic, auth-guarded           | ❌        | Order detail, tracking + reviews           |
| `/seller/dashboard`        | Dynamic, auth-guarded           | ❌        | Seller home                                |
| `/admin`                   | Dynamic, auth-guarded           | ❌        | Approval queue                             |
| `/sitemap.xml`             | Static + ISR (1 h)              | ✅        | Every public product / store / category    |
| `/robots.txt`              | Static                          | —         | Crawl rules + sitemap pointer              |

**Conflict note:** the public storefront and the private seller area share the `/seller`
prefix. `middleware.ts` therefore protects only a reserved set of second segments
(`dashboard`, `products`, `orders`, `settings`, `new`, `store`), and the database rejects
those words as store slugs (`sellers_slug_not_reserved`).

---

## 4. Database

Run `supabase/schema.sql` in the Supabase SQL editor. It is idempotent (safe to re-run).

**Tables:** `profiles`, `sellers`, `categories`, `products`, `orders`, `order_items`, `addresses`, `reviews`.

Existing projects created before the address book was added should also run
`supabase/addresses.sql` (safe to re-run; fresh installs already include it in `schema.sql`).

Existing projects created before product SEO fields were added should run
`supabase/product-seo.sql` once. It adds `focus_keyword`, `seo_title`,
`seo_description` and `tags` to `products` and keeps them publicly readable.

Existing projects enabling Google sign-in should run `supabase/google-auth.sql`
once. It adds `profiles.email` and teaches the signup trigger about Google’s
`full_name` / `avatar_url` metadata.

Existing projects adding product videos should run `supabase/product-video.sql`
once. It adds the optional `products.video_url` column used by the gallery.

Existing projects letting sellers declare a preparation time should run
`supabase/product-preparation-time.sql` once. It adds the optional
`products.preparation_days` column (0 = same-day dispatch, `null` = not stated),
which is shown next to the price. The queries tolerate the column being absent,
so the site keeps working between deploy and migration.

Existing projects using the product review queue should run
`supabase/product-review-notes.sql` once. It adds `products.admin_note` (a
private reviewer note the seller sees, never granted to anon) and makes a seller
edit of an approved/rejected listing go back to `pending`. Pausing or resuming a
listing, and no-op saves, do not trigger a review.

Existing projects adding verified reviews should run `supabase/reviews-verified.sql`
once. It adds `is_verified`, `is_approved` and `source` to `reviews`, enforces
the Delivered-purchase rule in the database, and hides unapproved reviews.

Existing projects adding the blog should run `supabase/blog.sql` once. It creates
`blog_posts`, adds the `blog-images` storage bucket, moderation policies and the
public read rules.

**Indexes:** unique on `sellers.store_slug`, `categories.slug`, `products.slug`;
B-tree on `products.seller_id`, `products.category_id`, `orders.buyer_id`,
`orders.seller_id`, `order_items.order_id/product_id`, `reviews.product_id`;
partial index on the public catalogue shape; GIN trigram indexes for `/search`.

**RLS summary**

| Table         | anon                              | buyer                        | seller                                | admin |
| ------------- | --------------------------------- | ---------------------------- | ------------------------------------- | ----- |
| `profiles`    | —                                 | own row (read/update)        | own row                               | all   |
| `sellers`     | approved only                     | approved only                | own row (cannot self-approve)         | all   |
| `categories`  | read                              | read                         | read                                  | write |
| `products`    | approved **and** active           | approved and active          | own rows incl. drafts (no self-approve) | all |
| `orders`      | —                                 | own orders                   | orders for own store                  | all   |
| `order_items` | —                                 | items of own orders          | items of own store's orders            | all   |
| `addresses`   | —                                 | own addresses                | —                                     | all   |
| `reviews`     | read (public products only)       | read; insert after delivery  | read                                  | all   |

**Beyond RLS**, guard triggers close the holes that policies cannot express:

- `profiles_guard_role` — only an admin may change `role` (no self-promotion).
- `sellers_guard_approval` — sellers cannot flip `is_approved` or edit `rating`.
- `products_guard_approval` — sellers cannot approve listings or move them between stores, and
  editing an approved/rejected listing sends it back to `pending` for another look.
- `orders_guard_fields` — buyers/sellers cannot rewrite `total`, `buyer_id`, `seller_id`, `address`.
- `handle_new_user` — creates the `profiles` row for every new auth user.

**Storage buckets:** `product-images`, `seller-assets`, `avatars` (all public-read,
writes restricted to `<bucket>/<auth.uid()>/…`).

---

## 5. Authentication flow

```
                    ┌────────────────────────────────────────────┐
  /login            │ OtpLoginForm (client)                      │
  ────────────────► │  step 1: email | phone                     │
                    └───────────────┬────────────────────────────┘
                                    │ Server Action
                                    ▼
                    requestEmailOtp / requestPhoneOtp
                       supabase.auth.signInWithOtp()
                                    │  (one-time code by email / SMS)
                                    ▼
                    verifyEmailOtp / verifyPhoneOtp
                       supabase.auth.verifyOtp()
                                    │  Set-Cookie (session)
                                    ▼
                    redirect → next | /  (+ middleware sees the user)
```

- **No passwords.** The same form creates the account (`shouldCreateUser: true`).
- Session cookies are written by `lib/supabaseServer.ts`, refreshed on every request by
  `middleware.ts` (`getUser()`, not `getSession()`).
- Session lifetime: **24 hours** (`lib/auth/session-config.ts`, overridable with
  `NEXT_PUBLIC_SESSION_MAX_AGE_SECONDS`). The access token inside it lasts 1 hour and is
  refreshed silently, so this reads as "24 hours after the last activity". Turn on Supabase
  *Time-box user sessions* = 86400 for an absolute 24-hour cap.
- `lib/auth/session.ts` exposes `getCurrentUser`, `getCurrentProfile`, `getCurrentSeller`,
  `requireUser`, `requireSeller`, `requireAdmin` — all request-cached via `react/cache`.
- Sign-in links: `/auth/callback` (PKCE / OAuth) and `/auth/confirm` (`token_hash`).
- `next` parameters are validated to be same-origin relative paths (no open redirect).

**Supabase dashboard requirement:** Email Templates → **Magic Link** must show `{{ .Token }}`
(the one-time code). With the default template the user gets a click-through link instead, which
the form cannot accept. The code length comes from Providers → Email → **Email OTP Length**
(6–10 digits) and the form accepts all of them. Configure an SMS provider before phone OTP
will work.

---

## 5b. Transactional email (orders)

Provider: **Resend**, called over its REST API with `fetch` — no SDK dependency
(`lib/email/client.ts`). Configure `RESEND_API_KEY` and `EMAIL_FROM`; without them emails are
skipped with a single warning and the app keeps working.

| Trigger | Receiver | Template |
| --- | --- | --- |
| `placeOrder` | buyer | order received + items, total, delivery method |
| `placeOrder` | seller | "New order" alert with the items and a dashboard link |
| seller confirms / packs / ships / delivers / cancels | buyer | delivery-aware status email (shipped includes the AWB) |
| `saveSellerOrderTracking` (values actually changed) | buyer | tracking email with courier, AWB and "Track parcel" link |
| admin changes a status | buyer | same status email |

Implementation notes:
- Emails are queued with `after()` from `next/server`, so the checkout response is never blocked
  by the mail provider and a failure cannot roll back an order.
- Recipients are resolved with the service-role client (`auth.users` holds the address;
  `profiles` does not), which is why `lib/email/order-emails.ts` is server-only.
- Templates are table-based HTML with inline CSS and the site logo resolved by
  `emailLogoUrl()` (`lib/email/client.ts`): `${NEXT_PUBLIC_SITE_URL}/logo.png` — the same
  `public/logo.png` as the header — or the `EMAIL_LOGO_URL` override when emails are sent
  from a host mail clients cannot reach (Vercel preview / `*.vercel.app` URLs are behind
  deployment protection and return an SSO redirect instead of the image).
- Supabase Auth templates (OTP code) need the same absolute URL for their `<img>`; see
  `DEPLOY.md` step 5.

---

## 6. SEO foundation

- `app/layout.tsx` — `metadataBase`, title template, description, keywords, Open Graph,
  Twitter card, robots directives, verification tags.
- `lib/seo.ts` — one `buildMetadata()` factory used by every `generateMetadata()`; plus
  `absoluteUrl`, `truncate`, and the JSON-LD builders.
- `components/JsonLd.tsx` — `OrganizationJsonLd`, `ProductJsonLd`, `BreadcrumbJsonLd`,
  `SellerJsonLd` (escapes `<` to prevent HTML breakout).
- `app/sitemap.ts` — dynamic: every approved product, store and category straight from
  Supabase, regenerated hourly.
- `app/robots.ts` — allows the catalogue, blocks `/admin`, `/account`, `/auth`, `/api`,
  `/search` and the seller dashboard paths.
- Server Components by default; `revalidate` on public routes; client JS only for
  `OtpLoginForm` and `UserMenu`.

---

## 6b. Branding (site logo)

- The header logo is `public/logo.png`, imported directly by `components/site/BrandLogo.tsx`
  (`import logo from '@/public/logo.png'`). Replace that file to change the artwork.
  Do **not** detect it with `fs.existsSync()` at render time: on Vercel `public/` is served
  from the CDN and is missing from the serverless bundle, so dynamic pages and ISR
  re-renders would silently drop the logo and fall back to the letter badge.
- Recommended export: transparent PNG, 72–96 px tall (rendered at 44 px, so 2× for retina),
  under 200 KB.
- Favicon artwork is `public/tijaaret_favicon.png`; the committed sizes (`favicon.ico`, 16/32 px PNGs, `apple-touch-icon.png`, `icon-192/512.png`) are wired through `metadata.icons` in `app/layout.tsx` and `app/manifest.ts`. Regenerate them if the artwork changes.
- Uploads are web-optimised **in the browser before they reach Storage**: `optimizeImage()` in `lib/storage.ts` fits each file inside its bucket's longest-edge cap (products 1600 px, logos/avatars 512 px, store banners 1600 px, blog covers 1600 px, homepage banners 1920 px) and re-encodes it as WebP (q 0.82). A failed decode falls back to the original file so a seller is never blocked.
- Product imagery renders with `object-contain` (cards, gallery, cart, dashboards), so a photo is always shown in full instead of being cropped to the card shape.
- Seller store logos are separate: they are uploaded per store from `/seller/dashboard/settings`
  and live in the `seller-assets` Supabase Storage bucket.
- Seller artwork sizes are shown in both branding forms (`SELLER_LOGO_SPEC` / `SELLER_BANNER_SPEC`
  in `lib/storage.ts`): logo 512 × 512 px (1:1, ≤2 MB), banner 1600 × 400 px (4:1, ≤5 MB).
  The storefront renders the banner in a 4:1 box on desktop (3:1 on phones), so exports are
  never cropped on desktop.

---

## 7. Local development

```bash
npm install
cp .env.example .env.local     # then fill in your Supabase keys
npm run dev                    # http://localhost:3000
```

Useful scripts: `npm run build`, `npm run typecheck`, `npm run lint`.

Public pages render empty states until Supabase is connected — there is **no dummy data**
anywhere in the app; every list comes from the database.

---

## 8. Deploy

See **`DEPLOY.md`** for the step-by-step GitHub → Supabase → Vercel walkthrough.
