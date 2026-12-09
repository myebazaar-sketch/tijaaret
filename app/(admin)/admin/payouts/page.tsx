import type { Metadata } from 'next';
import { requireAdmin } from '@/lib/auth/session';
import { createSupabaseServerClient } from '@/lib/supabaseServer';
import { getPayoutOverview } from '@/lib/queries/admin';
import { formatPrice } from '@/lib/utils';
import { noIndexMetadata } from '@/lib/seo';
import { PayoutAction } from '@/components/admin/PayoutAction';

export const metadata: Metadata = noIndexMetadata(
  'Payouts',
  'Commission and seller settlements.',
  '/admin/payouts',
);

export const dynamic = 'force-dynamic';

export default async function AdminPayoutsPage() {
  await requireAdmin();

  const db = await createSupabaseServerClient();
  const rows = await getPayoutOverview(db);

  const totalOutstanding = rows.reduce((sum, row) => sum + row.outstanding, 0);
  const totalCommission = rows.reduce((sum, row) => sum + row.commission, 0);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-ink">Commission &amp; payouts</h1>
        <p className="mt-1 text-sm text-ink-mute">
          Pending payout = delivered revenue − commission − already paid.
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <div className="card p-4">
          <p className="text-xs uppercase tracking-wide text-ink-mute">Sellers with revenue</p>
          <p className="mt-1 text-2xl font-bold text-ink">{rows.length}</p>
        </div>
        <div className="card p-4">
          <p className="text-xs uppercase tracking-wide text-ink-mute">Commission earned</p>
          <p className="mt-1 text-2xl font-bold text-ink">{formatPrice(totalCommission)}</p>
        </div>
        <div className="card border-gold-300 bg-gold-50 p-4">
          <p className="text-xs uppercase tracking-wide text-gold-700">Total outstanding</p>
          <p className="mt-1 text-2xl font-bold text-ink">{formatPrice(totalOutstanding)}</p>
        </div>
      </div>

      {rows.length === 0 ? (
        <p className="card px-4 py-10 text-center text-sm text-ink-mute">
          No delivered orders yet, so no seller earnings have accrued.
        </p>
      ) : (
        <div className="card overflow-x-auto">
          <table className="w-full min-w-[860px] text-left text-sm">
            <thead className="border-b border-stone-200 bg-stone-50 text-xs uppercase tracking-wide text-ink-mute">
              <tr>
                <th scope="col" className="px-4 py-3 font-medium">
                  Store
                </th>
                <th scope="col" className="px-4 py-3 font-medium">
                  Delivered
                </th>
                <th scope="col" className="px-4 py-3 font-medium">
                  Commission
                </th>
                <th scope="col" className="px-4 py-3 font-medium">
                  Net earnings
                </th>
                <th scope="col" className="px-4 py-3 font-medium">
                  Paid
                </th>
                <th scope="col" className="px-4 py-3 font-medium">
                  Pending payout
                </th>
                <th scope="col" className="px-4 py-3 text-right font-medium">
                  Action
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-100">
              {rows.map((row) => (
                <tr key={row.sellerId}>
                  <td className="px-4 py-3">
                    <span className="font-medium text-ink">{row.storeName}</span>
                    <span className="block text-xs text-ink-mute">
                      {row.deliveredOrders} orders · {row.commissionRate}%
                    </span>
                  </td>
                  <td className="px-4 py-3 text-ink-soft">{formatPrice(row.deliveredRevenue)}</td>
                  <td className="px-4 py-3 text-ink-soft">− {formatPrice(row.commission)}</td>
                  <td className="px-4 py-3 text-ink-soft">{formatPrice(row.netEarnings)}</td>
                  <td className="px-4 py-3 text-ink-soft">{formatPrice(row.paidTotal)}</td>
                  <td className="px-4 py-3 font-semibold text-ink">
                    {formatPrice(row.outstanding)}
                  </td>
                  <td className="px-4 py-3">
                    <PayoutAction
                      sellerId={row.sellerId}
                      storeName={row.storeName}
                      outstanding={row.outstanding}
                    />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <p className="text-xs text-ink-mute">
        Marking a payout paid writes a row to <code>payouts</code> with status{' '}
        <code>paid</code> and the settlement timestamp, so the seller sees it in their history.
      </p>
    </div>
  );
}
