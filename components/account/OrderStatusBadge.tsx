import { statusLabelFor } from '@/lib/order-flow';
import type { DeliveryMethod, OrderStatus } from '@/lib/types';

const STATUS_STYLES: Record<OrderStatus, string> = {
  pending: 'bg-gold-50 text-gold-800',
  confirmed: 'bg-brand-50 text-brand-800',
  packed: 'bg-brand-50 text-brand-800',
  shipped: 'bg-brand-50 text-brand-800',
  delivered: 'bg-brand-100 text-brand-900',
  cancelled: 'bg-stone-100 text-stone-600',
  refunded: 'bg-red-50 text-red-700',
};

/** Delivery-aware status pill used on the dashboard and order history. */
export function OrderStatusBadge({
  status,
  method,
}: {
  status: OrderStatus;
  method: DeliveryMethod | null;
}) {
  return (
    <span className={`badge capitalize ${STATUS_STYLES[status] ?? 'bg-stone-100 text-stone-600'}`}>
      {statusLabelFor(status, method)}
    </span>
  );
}
