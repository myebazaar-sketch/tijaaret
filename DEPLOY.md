# Deploy walkthrough

Three steps, in this order: **GitHub → Supabase → Vercel**.

---

## Step 1 — Create the GitHub repo and push

The workspace is already a git repo with `origin` pointing at
`https://github.com/myebazaar-sketch/tijaaret`. If you want a *new* repo, drop the old
remote first.

### Option A — with the `gh` CLI (fastest)

```bash
# from the project root
git add .
git commit -m "feat: marketplace foundation (schema, RLS, SEO, auth, middleware)"

# create + push a brand new repo in one shot (omit if using the existing repo)
gh repo create tijaaret --private --source=. --remote=origin --push
```

### Option B — with the GitHub website

1. <https://github.com/new> → name it `tijaaret` → **Private** → *do not* add a README,
   `.gitignore` or licence (this repo already has them).
2. Then locally:

```bash
git add .
git commit -m "feat: marketplace foundation (schema, RLS, SEO, auth, middleware)"
git branch -M main

# point at the new repo (replace USER/REPO)
git remote set-url origin https://github.com/USER/REPO.git

git push -u origin main
```

### Verify before pushing

```bash
git status --short          # .env.local must NOT appear
git ls-files | grep -i env  # only .env.example should print
```

`.gitignore` already excludes `.env`, `.env.local`, `.env*.local`, `.next/`, `node_modules/`
and `.vercel/`. **Never commit real keys.**

---

## Step 2 — Create the Supabase project and run the SQL

1. <https://supabase.com/dashboard> → **New project**
   - Name: `tijaaret`
   - Database password: store it in a password manager
   - Region: closest to your buyers (e.g. `Mumbai / ap-south-1`)
2. **Project Settings → API** — copy three values:
   - `Project URL` → `NEXT_PUBLIC_SUPABASE_URL`
   - `anon public` key → `NEXT_PUBLIC_SUPABASE_ANON_KEY`
   - `service_role` secret → `SUPABASE_SERVICE_ROLE_KEY` (server-only, never in the browser)
3. **SQL Editor → New query** → paste the entire contents of `supabase/schema.sql` → **Run**.
   Expected: `Success. No rows returned`. The script is idempotent, so you can re-run it after
   any schema change.
   - Upgrading an existing database? Also run `supabase/addresses.sql` once to add the buyer
     address book (fresh installs already include it in `schema.sql`).
   - Upgrading an existing database? Also run `supabase/product-seo.sql` once to add the
     seller-controlled SEO columns to `products`.
   - Enabling Google sign-in? Also run `supabase/google-auth.sql` once to add
     `profiles.email` and Google metadata handling.
   - Adding YouTube product videos? Also run `supabase/product-video.sql` once.
   - Letting sellers state a preparation / dispatch time? Also run
     `supabase/product-preparation-time.sql` once.
   - Admin review notes + automatic re-review after a seller edit? Also run
     `supabase/product-review-notes.sql` once.
   - Adding verified reviews? Also run `supabase/reviews-verified.sql` once.
   - Adding the blog? Also run `supabase/blog.sql` once.
   - Selling used items (the `/used` marketplace + listing comments)? Also run
     `supabase/used-items.sql` once.
   - Letting sellers collect payments directly on their own UPI ID / QR? Also run
     `supabase/seller-payments.sql` once.
   - Seller cart-value shipping slabs (Store settings → Shipping charges)? Also run
     `supabase/seller-shipping-slabs.sql` once.
   - Free WhatsApp order messages (seller WhatsApp number)? Also run
     `supabase/seller-whatsapp.sql` once.
4. **Storage** — the script creates `product-images`, `seller-assets` and `avatars`
   (public read, owner-scoped writes). Confirm all three exist.
5. **Authentication → Providers**
   - **Email**: enabled by default. The app verifies the **one-time code** (`verifyOtp`), so the
     email must *contain* that code. Go to **Authentication → Email Templates → Magic Link**
     and replace the body with:

     ```html
     <img src="https://tijaaret.com/logo.png" alt="Tijaaret" width="147" height="48"
          style="display:block;margin:0 0 20px;height:48px;width:auto;border:0">
     <h2>Your Tijaaret code</h2>
     <p>Enter this code on the login page:</p>
     <p style="font-size:28px;letter-spacing:6px;font-weight:bold">{{ .Token }}</p>
     <p>The code expires in 10 minutes. If you did not ask for it, ignore this email.</p>
     ```

     The logo is served by the app itself (`public/logo.png`), so the `src` must be an
     **absolute production URL** — replace `https://tijaaret.com` with your own domain.
     Prefer it over `{{ .SiteURL }}`: if the auth **Site URL** is ever the default
     `*.vercel.app` host, that host answers image requests with a 302 to Vercel's SSO
     login page (deployment protection), and the logo renders as a broken image.
     Until the absolute URL is in place, the image in auth emails is broken.

     Delete the `{{ .ConfirmationURL }}` link if you want code-only logins (recommended — a
     click-through link signs in whatever browser opens it). Keep the link only if you want
     buyers to have the choice; the `{{ .Token }}` must stay either way.

     Also check **Authentication → Providers → Email**: `Confirm email` may stay on — the same
     code confirms a new account, so sign-up and sign-in are one step. **Email OTP Length**
     (6–10 digits) is whatever you prefer; the login form accepts any length in that range.

     > Until this template is updated, users receive the default *link*, even though the app
     > is asking them for a code.
   - **Phone**: add Twilio (or MessageBird / Vonage) credentials. Phone OTP will not send
     without an SMS provider.
5b. **Authentication → Sessions** — the app keeps a login for **24 hours**
   (`NEXT_PUBLIC_SESSION_MAX_AGE_SECONDS`, default `86400`; the access token itself lasts one
   hour and is refreshed silently by `middleware.ts`). The dashboard only needs a change if you
   want a hard cap: **Time-box user sessions = 86400** signs everyone out exactly 24 h after
   login, and **Inactivity timeout = 86400** signs out after a day of no activity. Leave both
   off to let an active user stay signed in indefinitely.
6. **Transactional email — order updates** (`lib/email/`, sent through Resend's REST API)
   Visitors receive email when they place an order, when the seller confirms / packs / ships /
   delivers / cancels it, and when tracking details are added. Sellers receive a "new order"
   alert. The logo and all links come from `NEXT_PUBLIC_SITE_URL`.

   1. <https://resend.com> → **Sign up** (free tier: 3,000 emails/month, 100/day).
   2. **Domains → Add Domain** → add `tijaaret.com` and publish the DNS records it shows
      (SPF, DKIM, DMARC). Wait for **Verified**.
   3. **API Keys → Create** → permission *Sending access* → copy the `re_…` key.
   4. Add these env vars (Vercel + `.env.local`):

      | Name             | Value                                          |
      | ---------------- | ---------------------------------------------- |
      | `RESEND_API_KEY` | `re_…` (**Sensitive**, server-only)            |
      | `EMAIL_FROM`     | `Tijaaret <orders@tijaaret.com>` (verified)    |

   5. Without `RESEND_API_KEY` the app still works — emails are skipped and a warning is logged
      once. `onboarding@resend.dev` (the default sender) only delivers to your own Resend
      account address, so it is fine for testing but never for buyers.
7. **Authentication → URL Configuration** — Site URL: `http://localhost:3000` for now (change
   to your Vercel domain in step 3); Redirect URLs: add `http://localhost:3000/auth/callback`
   and `https://your-domain.com/auth/callback`.
8. **Make yourself admin** — sign up once through `/login`, then run:

```sql
update public.profiles
set role = 'admin'
where id = (select id from auth.users where email = 'you@example.com');
```

8. **Seed categories** (real categories only — no dummy products):
```sql
insert into public.categories (name, slug, description) values
  ('Whole Spices',      'whole-spices',  'Cardamom, cloves, cinnamon and more'),
  ('Ground Spices',     'ground-spices', 'Freshly milled masalas'),
  ('Dry Fruits',        'dry-fruits',    'Almonds, cashews, pistachios'),
  ('Pickles',           'pickles',       'Traditional achar'),
  ('Teas & Infusions',  'teas',          'Loose leaf and herbal blends')
on conflict (slug) do nothing;
```

### Sanity check the RLS model

In the SQL editor you run as `postgres` and bypass RLS, so test as a real user:

```sql
-- Should return 0 rows in the browser/anon context (no approved products yet)
select count(*) from public.products;
```

---

## Step 3 — Connect Vercel

1. <https://vercel.com/new> → **Import Git Repository** → pick `tijaaret`.
2. Framework preset: **Next.js** (auto-detected). Build command `next build`, output
   `.next` — leave the defaults. Root directory: `./` (the app is at the repo root).
3. **Environment Variables** — add all of these for *Production*, *Preview* and *Development*:

   | Name                             | Value                                    |
   | -------------------------------- | ---------------------------------------- |
   | `NEXT_PUBLIC_SUPABASE_URL`       | `https://xxxx.supabase.co`               |
   | `NEXT_PUBLIC_SUPABASE_ANON_KEY`  | anon public key                          |
   | `SUPABASE_SERVICE_ROLE_KEY`      | service_role key (**Sensitive** ✔)       |
   | `NEXT_PUBLIC_SITE_URL`           | `https://your-domain.com`                |
   | `NEXT_PUBLIC_SITE_NAME`          | `Tijaaret`                               |
   | `NEXT_PUBLIC_SITE_TAGLINE`       | `Niyat Saaf, Deal Laajawab`              |
   | `RESEND_API_KEY`                 | `re_…` (**Sensitive** ✔)                  |
   | `EMAIL_FROM`                     | `Tijaaret <orders@tijaaret.com>`         |
   | `NEXT_PUBLIC_SESSION_MAX_AGE_SECONDS` | `86400` (optional, 24 h default)    |
   | `NEXT_PUBLIC_GTM_ID`             | `GTM-PMBPNNQ3` (optional, live default)  |
   | `NEXT_PUBLIC_GA_MEASUREMENT_ID`  | `G-…` (optional, only if GA4 is not in GTM) |
   | `NEXT_PUBLIC_META_PIXEL_ID`      | Meta Pixel id (optional)                 |
   | `NEXT_PUBLIC_RETURN_WINDOW_DAYS` | e.g. `7` once a returns policy exists (optional) |
   | `NEXT_PUBLIC_CONTACT_EMAIL`      | `admin@tijaarte.com` (footer + /contact) |
   | `NEXT_PUBLIC_CONTACT_PHONE`      | `+918796509342` (tel: link)              |
   | `NEXT_PUBLIC_INSTAGRAM_URL`      | Instagram profile (footer + /contact)    |
   | `NEXT_PUBLIC_FACEBOOK_URL`       | Facebook page (footer + /contact)        |

   `NEXT_PUBLIC_SITE_URL` must be the **final** domain (no trailing slash) — it drives
   canonical tags, `sitemap.xml` and `robots.txt`.

4. **Deploy**.
5. Add your domain (**Settings → Domains**), then update `NEXT_PUBLIC_SITE_URL` to that
   domain and **redeploy** so canonicals and the sitemap use it.
6. Go back to **Supabase → Authentication → URL Configuration** and set the Site URL /
   redirect URLs to the production domain.
7. Verify:
   - `https://your-domain.com/api/health` → `{"ok":true,"supabaseConfigured":true}`
   - `https://your-domain.com/sitemap.xml` → real product/store/category URLs
   - `https://your-domain.com/robots.txt` → sitemap pointer present
   - `/product/<slug>` view-source → `<script type="application/ld+json">` with `"@type":"Product"`
   - `/seller/dashboard` while signed out → redirects to `/login?next=%2Fseller%2Fdashboard`
   - Google Tag Manager → open DevTools → **Network**/**Elements** and confirm
     `googletagmanager.com/gtm.js?id=GTM-PMBPNNQ3` loads (the loader is injected after
     hydration by `next/script`) and the GTM `<noscript>` iframe sits right after `<body>`.
     Extra pixels (Meta, TikTok, Clarity…) go in `components/analytics/extra-tags.tsx`;
     IDs live in env vars.
8. **Google Search Console** → add the domain → submit `/sitemap.xml`
   (Bing Webmaster Tools too, if you want). Add the verification token to the env vars
   (`NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION`, `NEXT_PUBLIC_BING_SITE_VERIFICATION`) and redeploy.

---

## Optional — Supabase CLI (migrations instead of copy-paste)

```bash
npm i -g supabase
supabase login
supabase link --project-ref <your-project-ref>
cp supabase/schema.sql supabase/migrations/0001_init.sql
supabase db push
```

This keeps the schema versioned alongside the code, which matters once more than one person
touches the database.

---

## Known next milestones

1. Seller onboarding form (`/become-a-seller` → creates the `sellers` row).
2. Product create/edit with image upload to `product-images`.
3. Admin approve/reject server actions on `/admin`.
4. Cart + checkout (order split per seller) and buyer order history.
5. Verified-purchase reviews on the product page.
