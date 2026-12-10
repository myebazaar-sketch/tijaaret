/**
 * Status stepper for one order — server-safe (no hooks), so the seller detail
 * page can render it directly.
 *
 * Pickup orders do not "ship": the fourth step is shown as "Ready".
 */

import { statusLabelFor } from '@/lib/order-flow';
import type { DeliveryMethod, OrderStatus } from '@/lib/types';

const STEPS: OrderStatus[] = ['pending', 'confirmed', 'packed', 'shipped', 'delivered'];

export function OrderProgress({
  status,
  deliveryMethod,
}: {
  status: OrderStatus;
  deliveryMethod: DeliveryMethod | null;
}) {
  if (status === 'cancelled' || status === 'refunded') {
    return (
      <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-700">
        This order was {status}. No further action is needed.
      </div>
    );
  }

  const currentIndex = STEPS.indexOf(status);

  return (
    <ol className="flex flex-wrap items-center gap-x-2 gap-y-2 text-xs">
      {STEPS.map((step, index) => {
        const done = index <= currentIndex;
        const active = index === currentIndex;

        return (
          <li key={step} className="flex items-center gap-2">
            <span
              className={`grid h-6 w-6 shrink-0 place-items-center rounded-full text-[11px] font-bold ${
                done
                  ? 'bg-brand-600 text-white'
                  : 'border border-stone-300 bg-white text-stone-400'
              }`}
              aria-hidden
            >
              {done ? '✓' : index + 1}
            </span>
            <span
              className={
                active ? 'font-semibold text-ink' : done ? 'text-ink-soft' : 'text-ink-mute'
              }
            >
              {statusLabelFor(step, deliveryMethod)}
            </span>
            {index < STEPS.length - 1 && (
              <span
                className={`hidden h-px w-6 sm:block ${done ? 'bg-brand-300' : 'bg-stone-200'}`}
                aria-hidden
              />
            )}
          </li>
        );
      })}
    </ol>
  );
}
