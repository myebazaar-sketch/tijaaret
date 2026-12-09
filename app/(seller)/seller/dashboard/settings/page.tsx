import type { Metadata } from 'next';
import { requireSeller, getCurrentProfile } from '@/lib/auth/session';
import { noIndexMetadata } from '@/lib/seo';
import { StoreSettingsForm } from '@/components/seller/StoreSettingsForm';

export const metadata: Metadata = noIndexMetadata(
  'Store settings',
  'Update your store profile and branding.',
  '/seller/dashboard/settings',
);

export const dynamic = 'force-dynamic';

export default async function StoreSettingsPage() {
  const { seller, user } = await requireSeller();
  const profile = await getCurrentProfile();

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-ink">Store settings</h1>
        <p className="mt-1 text-sm text-ink-mute">
          Changes to your store name, description and branding appear on your public store page.
        </p>
      </div>

      <StoreSettingsForm
        seller={seller}
        userId={user.id}
        phone={profile?.phone ?? user.phone ?? ''}
      />
    </div>
  );
}
