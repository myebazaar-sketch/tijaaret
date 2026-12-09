import type { Metadata } from 'next';
import { requireSeller } from '@/lib/auth/session';
import { createSupabaseServerClient } from '@/lib/supabaseServer';
import { getSellerEarnings } from '@/lib/queries/seller-dashboard';
import { formatPrice } from '@/lib/utils';
import { noIndexMetadata } from '@/lib/seo';

export const metadata: Metadata = noIndexMetadata(
  'Payouts',
  'Earnings, commission and payout history for your store.',
  '/seller/dashboard/payouts',
);

export const dynamic = 'force-dynamic';

export default async function SellerPayoutsPage() {
  const { seller } = await requireSeller();
  const db = await createSupabaseServerClient();
  const earnings = await getSellerEarnings(db, seller.id);

  const paidCount = earnings.history.filter((row) => row.status === 'paid').length;

  const cards = [
    {
      label: 'Total Earnings',
      value: formatPrice(earnings.netEarnings),
      hint: 'after commission, from delivered orders',
    },
    {
      label: 'Commission Deducted',
      value: formatPrice(earnings.commission),
      hint: `${earnings.commissionRate}% of ${formatPrice(earnings.deliveredRevenue)}`,
    },
    {
      label: 'Pending Payout',
      value: formatPrice(earnings.pendingPayout),
      hint: 'waiting to be settled',
      highlight: true,
    },
    {
      label: 'Paid To Date',
      value: formatPrice(earnings.paidTotal),
      hint: `${paidCount} settlement${paidCount === 1 ? '' : 's'}`,
    },
  ];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-ink">Payouts</h1>
        <p className="mt-1 text-sm text-ink-mute">
          Earnings accrue from delivered orders. {earnings.deliveredOrders} delivered order
          {earnings.deliveredOrders === 1 ? '' : 's'} so far.
        </p>
      </div>

      <ul className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        {cards.map((card) => (
          <li
            key={card.label}
            className={`rounded-xl border p-4 ${
              card.highlight ? 'border-gold-300 bg-gold-50' : 'border-stone-200 bg-white'
            }`}
          >
            <p className="text-xs font-medium uppercase tracking-wide text-ink-mute">{card.label}</p>
            <p className="mt-1 text-2xl font-bold text-ink">{card.value}</p>
            <p className="mt-0.5 text-xs text-ink-mute">{card.hint}</p>
          </li>
        ))}
      </ul>

      <section>
        <h2 className="text-lg font-bold text-ink">Payout history</h2>

        <div className="mt-4">
          {earnings.history.length === 0 ? (
            <p className="card px-4 py-10 text-center text-sm text-ink-mute">
              No payouts yet. Your first settlement appears here once Admin marks it paid.
            </p>
          ) : (
            <div className="card overflow-x-auto">
              <table className="w-full min-w-[560px] text-left text-sm">
                <thead className="border-b border-stone-200 bg-stone-50 text-xs uppercase tracking-wide text-ink-mute">
                  <tr>
                    <th scope="col" className="px-4 py-3 font-medium">
                      Date
                    </th>
                    <th scope="col" className="px-4 py-3 font-medium">
                      Amount
                    </th>
                    <th scope="col" className="px-4 py-3 font-medium">
                      Status
                    </th>
                    <th scope="col" className="px-4 py-3 font-medium">
                      Settled on
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-100">
                  {earnings.history.map((payout) => (
                    <tr key={payout.id}>
                      <td className="px-4 py-3 text-ink-mute">
                        {new Date(payout.created_at).toLocaleDateString('en-IN', {
                          day: '2-digit',
                          month: 'short',
                          year: 'numeric',
                        })}
                      </td>
                      <td className="px-4 py-3 font-semibold text-ink">
                        {formatPrice(payout.amount)}
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`badge capitalize ${
                            payout.status === 'paid'
                              ? 'bg-brand-50 text-brand-800'
                              : 'bg-gold-50 text-gold-800'
                          }`}
                        >
                          {payout.status}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-ink-mute">
                        {payout.paid_at
                          ? new Date(payout.paid_at).toLocaleDateString('en-IN', {
                              day: '2-digit',
                              month: 'short',
                              year: 'numeric',
                            })
                          : '—'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </section>

      <p className="text-xs leading-relaxed text-ink-mute">
        Payout = delivered revenue − {earnings.commissionRate}% commission − amounts already paid.
        Only orders marked <strong className="text-ink">Delivered</strong> are counted.
      </p>
    </div>
  );
}
