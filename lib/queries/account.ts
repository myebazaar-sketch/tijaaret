/**
 * Buyer account read models: address book + dashboard counters.
 *
 * Every query runs through the user-scoped client, so RLS limits the rows to
 * the signed-in buyer. Missing tables (e.g. before the addresses migration is
 * applied) degrade to empty data instead of crashing the page.
 */

import type { DbClient } from '@/lib/supabaseServer';
import { OPEN_ORDER_STATUSES } from '@/lib/order-flow';
import type { Address } from '@/lib/types';

export interface BuyerOverview {
  totalOrders: number;
  openOrders: number;
  deliveredOrders: number;
  totalAddresses: number;
}

/** Counts shown on the dashboard overview cards. */
export async function getBuyerOverview(
  db: DbClient,
  buyerId: string,
): Promise<BuyerOverview> {
  const [total, open, delivered, addresses] = await Promise.all([
    db
      .from('orders')
      .select('id', { count: 'exact', head: true })
      .eq('buyer_id', buyerId),
    db
      .from('orders')
      .select('id', { count: 'exact', head: true })
      .eq('buyer_id', buyerId)
      .in('status', OPEN_ORDER_STATUSES),
    db
      .from('orders')
      .select('id', { count: 'exact', head: true })
      .eq('buyer_id', buyerId)
      .eq('status', 'delivered'),
    db
      .from('addresses')
      .select('id', { count: 'exact', head: true })
      .eq('user_id', buyerId),
  ]);

  return {
    totalOrders: total.count ?? 0,
    openOrders: open.count ?? 0,
    deliveredOrders: delivered.count ?? 0,
    totalAddresses: addresses.count ?? 0,
  };
}

/** The buyer's saved addresses, default first then newest. */
export async function listBuyerAddresses(
  db: DbClient,
  buyerId: string,
): Promise<Address[]> {
  const { data, error } = await db
    .from('addresses')
    .select('*')
    .eq('user_id', buyerId)
    .order('is_default', { ascending: false })
    .order('created_at', { ascending: false });

  if (error) {
    console.error('[account.listBuyerAddresses]', error.message);
    return [];
  }

  return (data ?? []) as Address[];
}

export async function getBuyerAddress(
  db: DbClient,
  buyerId: string,
  addressId: string,
): Promise<Address | null> {
  const { data, error } = await db
    .from('addresses')
    .select('*')
    .eq('user_id', buyerId)
    .eq('id', addressId)
    .maybeSingle();

  if (error) {
    console.error('[account.getBuyerAddress]', error.message);
    return null;
  }

  return (data as Address | null) ?? null;
}
