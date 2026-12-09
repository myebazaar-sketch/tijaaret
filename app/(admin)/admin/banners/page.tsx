import type { Metadata } from 'next';
import { requireAdmin } from '@/lib/auth/session';
import { createSupabaseServerClient } from '@/lib/supabaseServer';
import { listAllBanners } from '@/lib/queries/admin';
import { noIndexMetadata } from '@/lib/seo';
import { BannerForm } from '@/components/admin/BannerForm';
import { BannerRowActions } from '@/components/admin/BannerRowActions';

export const metadata: Metadata = noIndexMetadata(
  'Homepage banners',
  'Manage the homepage hero banners.',
  '/admin/banners',
);

export const dynamic = 'force-dynamic';

export default async function AdminBannersPage() {
  const { user } = await requireAdmin();

  const db = await createSupabaseServerClient();
  const banners = await listAllBanners(db);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-ink">Homepage banners</h1>
        <p className="mt-1 text-sm text-ink-mute">
          The homepage hero reads these from the database. With no active banner it falls back to
          the brand tagline block.
        </p>
      </div>

      <div className="card p-5">
        <h2 className="text-base font-bold text-ink">Add a banner</h2>
        <div className="mt-3">
          <BannerForm userId={user.id} />
        </div>
      </div>

      {banners.length === 0 ? (
        <p className="card px-4 py-10 text-center text-sm text-ink-mute">
          No banners yet — the homepage is showing the default tagline hero.
        </p>
      ) : (
        <ul className="grid gap-4 sm:grid-cols-2">
          {banners.map((banner) => (
            <li key={banner.id} className="card overflow-hidden">
              <div className="relative aspect-[16/6] bg-stone-100">
                {banner.image ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={banner.image}
                    alt={banner.title}
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <span className="grid h-full place-items-center text-xs text-ink-mute">
                    No image
                  </span>
                )}
                {!banner.is_active && (
                  <span className="badge absolute left-2 top-2 bg-stone-800/85 text-white">
                    Hidden
                  </span>
                )}
              </div>

              <div className="flex items-start justify-between gap-3 p-4">
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold text-ink">{banner.title}</p>
                  {banner.subtitle && (
                    <p className="truncate text-xs text-ink-mute">{banner.subtitle}</p>
                  )}
                  <p className="mt-1 text-xs text-ink-mute">
                    {banner.link ? `Links to ${banner.link}` : 'No link'} · order {banner.sort_order}
                  </p>
                </div>
                <BannerRowActions bannerId={banner.id} isActive={banner.is_active} />
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
