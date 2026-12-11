import Link from 'next/link';
import type { Metadata } from 'next';
import { requireUser } from '@/lib/auth/session';
import { createSupabaseServerClient } from '@/lib/supabaseServer';
import { listBuyerAddresses } from '@/lib/queries/account';
import { noIndexMetadata } from '@/lib/seo';
import { AddressForm } from '@/components/account/AddressForm';
import { AddressActions } from '@/components/account/AddressActions';

export const metadata: Metadata = noIndexMetadata(
  'Saved addresses',
  'Add, edit and choose a default delivery address.',
  '/account/addresses',
);

export const dynamic = 'force-dynamic';

interface PageProps {
  searchParams: Promise<{ new?: string; edit?: string }>;
}

export default async function AddressesPage({ searchParams }: PageProps) {
  const user = await requireUser('/account/addresses');
  const params = await searchParams;

  const db = await createSupabaseServerClient();
  const addresses = await listBuyerAddresses(db, user.id);

  const editing = params.edit ? addresses.find((row) => row.id === params.edit) : undefined;
  const showForm = Boolean(editing) || params.new === '1' || addresses.length === 0;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-ink">Saved addresses</h1>
          <p className="mt-1 text-sm text-ink-mute">
            Keep your delivery details ready so checkout is one step quicker.
          </p>
        </div>
        {!showForm && (
          <Link href="/account/addresses?new=1" className="btn-primary !py-2 !text-xs">
            Add a new address
          </Link>
        )}
      </div>

      {showForm && (
        <section className="card p-5 sm:p-6">
          <AddressForm key={editing?.id ?? 'new'} address={editing} />
        </section>
      )}

      {addresses.length === 0 ? (
        !showForm && (
          <p className="text-sm text-ink-mute">
            You have not saved any addresses yet. Add one above to use it at checkout.
          </p>
        )
      ) : (
        <section className="grid gap-4 sm:grid-cols-2">
          {addresses.map((address) => (
            <article key={address.id} className="card flex flex-col p-4">
              <div className="flex flex-wrap items-center gap-2">
                <span className="badge bg-stone-100 text-stone-700">
                  {address.label || 'Address'}
                </span>
                {address.is_default && (
                  <span className="badge bg-brand-50 text-brand-800">Default</span>
                )}
              </div>

              <p className="mt-3 text-sm font-semibold text-ink">{address.full_name}</p>
              <address className="mt-1 flex-1 text-sm not-italic leading-relaxed text-ink-soft">
                {[address.line1, address.line2, address.city, address.state, address.pincode]
                  .filter(Boolean)
                  .join(', ')}
                <br />
                <span className="text-xs text-ink-mute">Phone {address.phone}</span>
              </address>

              <div className="mt-3 flex flex-wrap items-center justify-between gap-3 border-t border-stone-100 pt-3">
                <AddressActions addressId={address.id} isDefault={address.is_default} />
                <Link
                  href={`/account/addresses?edit=${address.id}`}
                  className="text-xs font-semibold text-ink-soft hover:text-ink"
                >
                  Edit
                </Link>
              </div>
            </article>
          ))}
        </section>
      )}
    </div>
  );
}
