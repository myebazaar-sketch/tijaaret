'use client';

/**
 * The ONLY cart implementation in the app.
 *
 * Storage: `localStorage["tijaaret_cart"]`, a JSON array of `CartItem`.
 * Access:  `useCart()` — never read localStorage directly anywhere else.
 *
 * Why React state mirrors localStorage:
 *  - the header badge, cart page and checkout page all subscribe to the same
 *    context, so the count updates instantly without a refresh;
 *  - every mutation writes straight back to localStorage, so a reload or a
 *    second tab sees the same cart.
 */

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import {
  CART_STORAGE_KEY,
  DELIVERY_METHOD_STORAGE_KEY,
  summariseCart,
  type CartGroup,
  type CartItem,
  type CartProductInput,
  type DeliveryMethod,
  type SellerShippingRates,
} from '@/lib/cart';
import { getCartFacts, type CartFact } from '@/lib/actions/cart';
import type { SellingType } from '@/lib/types';

/* -------------------------------------------------------------------------- */
/*  Public contract                                                          */
/* -------------------------------------------------------------------------- */

// Re-exported so every consumer can `import { … } from '@/context/CartContext'`.
export { CART_STORAGE_KEY, DELIVERY_METHOD_STORAGE_KEY, summariseCart };
export type { CartGroup, CartItem, CartProductInput, DeliveryMethod };
/** What `syncCart()` changed, so the page can tell the buyer. */
export interface CartSyncResult {
  /** Rows whose price, stock or delivery rules moved. */
  updated: number;
  /** Rows dropped because the listing is gone, paused or sold out. */
  removed: number;
}

interface CartContextValue {
  items: CartItem[];
  /** The cart grouped by seller, each priced with its chosen delivery method. */
  groups: CartGroup[];
  /** False until localStorage has been read (first client render). */
  ready: boolean;
  cartCount: number;
  cartTotal: number;
  subtotal: number;
  deliveryFee: number;
  grandTotal: number;
  /** Explicit per-store choices only — `groups[].method` has the resolved value. */
  deliveryMethods: Record<string, DeliveryMethod>;
  setDeliveryMethod: (sellerId: string, method: DeliveryMethod) => void;
  /** True while the cart rows are being re-checked against the database. */
  syncing: boolean;
  /** What the last refresh changed, or null when nothing changed yet. */
  lastSync: CartSyncResult | null;
  /**
   * Re-reads every cart row from the database and patches the snapshot.
   * Call it when a page mounts (cart / checkout) so a seller changing prices,
   * selling type or the local delivery charge can never leave the cart stale.
   * Returns `null` when there is nothing to do or the refresh failed.
   */
  syncCart: () => Promise<CartSyncResult | null>;
  addToCart: (product: CartProductInput, qty?: number) => void;
  removeFromCart: (id: string) => void;
  updateQty: (id: string, qty: number) => void;
  clearCart: () => void;
}

/* -------------------------------------------------------------------------- */
/*  Helpers                                                                  */
/* -------------------------------------------------------------------------- */

function parseShippingRates(value: unknown): SellerShippingRates | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const row = value as Record<string, unknown>;
  const under100 = Number(row.under100);
  const from100To499 = Number(row.from100To499);
  const from500To999 = Number(row.from500To999);
  const from1000Plus = Number(row.from1000Plus);
  if (![under100, from100To499, from500To999, from1000Plus].every(Number.isFinite)) {
    return null;
  }
  return {
    under100: Math.max(0, under100),
    from100To499: Math.max(0, from100To499),
    from500To999: Math.max(0, from500To999),
    from1000Plus: Math.max(0, from1000Plus),
  };
}

function sameShipping(
  a: SellerShippingRates | null | undefined,
  b: SellerShippingRates | null | undefined,
): boolean {
  if (!a && !b) return true;
  if (!a || !b) return false;
  return (
    a.under100 === b.under100 &&
    a.from100To499 === b.from100To499 &&
    a.from500To999 === b.from500To999 &&
    a.from1000Plus === b.from1000Plus
  );
}

/** Never trust localStorage: coerce and drop anything malformed. */
function parseStoredCart(raw: string | null): CartItem[] {
  if (!raw) return [];

  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];

    return parsed.flatMap((entry): CartItem[] => {
      if (!entry || typeof entry !== 'object') return [];
      const row = entry as Record<string, unknown>;

      const id = typeof row.id === 'string' ? row.id : row.product_id;
      const price = Number(row.price);
      const qty = Number(row.qty);

      if (typeof id !== 'string' || !id || !Number.isFinite(price)) return [];
      if (!Number.isFinite(qty) || qty < 1) return [];

      const images = Array.isArray(row.images)
        ? row.images.filter((value): value is string => typeof value === 'string')
        : [];

      // Cart rows written before local delivery existed were all shipping-only.
      const sellingType: SellingType = row.selling_type === 'local_only' ? 'local_only' : 'all_india';
      const deliveryType =
        row.local_delivery_type === 'pickup_only' ||
        row.local_delivery_type === 'seller_delivery' ||
        row.local_delivery_type === 'both'
          ? row.local_delivery_type
          : null;

      return [
        {
          id,
          product_id: typeof row.product_id === 'string' ? row.product_id : id,
          name: typeof row.name === 'string' ? row.name : 'Product',
          slug: typeof row.slug === 'string' ? row.slug : '',
          price,
          mrp: Number.isFinite(Number(row.mrp)) && row.mrp !== null ? Number(row.mrp) : null,
          image:
            typeof row.image === 'string' ? row.image : (images[0] ?? null),
          images,
          seller_id: typeof row.seller_id === 'string' ? row.seller_id : '',
          store_name: typeof row.store_name === 'string' ? row.store_name : 'Store',
          qty: Math.min(Math.floor(qty), 99),
          stock: Number.isFinite(Number(row.stock)) ? Number(row.stock) : null,
          selling_type: sellingType,
          local_city: typeof row.local_city === 'string' ? row.local_city : null,
          local_delivery_type: deliveryType,
          delivery_charge: Number.isFinite(Number(row.delivery_charge))
            ? Math.max(0, Number(row.delivery_charge))
            : 0,
          seller_shipping: parseShippingRates(row.seller_shipping),
        },
      ];
    });
  } catch {
    return [];
  }
}

/** Never trust localStorage: keep only known delivery methods, keyed by seller. */
function parseStoredMethods(raw: string | null): Record<string, DeliveryMethod> {
  if (!raw) return {};

  try {
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};

    const entries = Object.entries(parsed as Record<string, unknown>).flatMap(
      ([sellerId, method]): [string, DeliveryMethod][] => {
        if (!sellerId) return [];
        if (method === 'pickup' || method === 'local_delivery' || method === 'standard') {
          return [[sellerId, method]];
        }
        return [];
      },
    );

    return Object.fromEntries(entries);
  } catch {
    return {};
  }
}

/** Compares the fields a server refresh can change. */
function cartFactsChanged(a: CartItem, b: CartItem): boolean {
  return (
    a.name !== b.name ||
    a.price !== b.price ||
    a.mrp !== b.mrp ||
    a.stock !== b.stock ||
    a.seller_id !== b.seller_id ||
    a.store_name !== b.store_name ||
    a.selling_type !== b.selling_type ||
    a.local_city !== b.local_city ||
    a.local_delivery_type !== b.local_delivery_type ||
    a.delivery_charge !== b.delivery_charge ||
    !sameShipping(a.seller_shipping, b.seller_shipping) ||
    (a.images[0] ?? a.image) !== (b.images[0] ?? b.image)
  );
}

/**
 * Applies the database's answer to one cart row — keeping only what belongs to
 * the buyer (id, slug, qty).
 */
function patchWithFact(item: CartItem, fact: CartFact): CartItem {
  return {
    ...item,
    name: fact.name,
    price: fact.price,
    mrp: fact.mrp,
    images: fact.images.length ? fact.images : item.images,
    image: fact.images[0] ?? item.image,
    stock: fact.stock,
    seller_id: fact.seller_id,
    store_name: fact.store_name,
    selling_type: fact.selling_type,
    local_city: fact.local_city,
    local_delivery_type: fact.local_delivery_type,
    delivery_charge: fact.delivery_charge,
    seller_shipping: fact.shipping_rates,
    // Stock may have dropped below what is in the cart.
    qty: Math.min(item.qty, Math.max(1, fact.stock)),
  };
}

/* -------------------------------------------------------------------------- */
/*  Context                                                                  */
/* -------------------------------------------------------------------------- */

const CartContext = createContext<CartContextValue | null>(null);

export function CartProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<CartItem[]>([]);
  const [methods, setMethods] = useState<Record<string, DeliveryMethod>>({});
  const [ready, setReady] = useState(false);
  /** True while the cart is being re-checked against the database. */
  const [syncing, setSyncing] = useState(true);
  /** What the last refresh changed — drives the "prices updated" notice. */
  const [lastSync, setLastSync] = useState<CartSyncResult | null>(null);

  /*
   * Latest committed cart, readable from callbacks.
   *
   * Assigned during render ON PURPOSE: React runs a child's effects BEFORE the
   * parent's effects, so an effect-based mirror is still one commit behind when
   * the cart page asks for a refresh — the refresh then reads an empty cart and
   * silently does nothing.
   */
  const itemsRef = useRef<CartItem[]>([]);
  itemsRef.current = items;

  /**
   * Products the buyer removed by hand. An in-flight refresh must never put
   * them back, and a mark is cleared only when the product is added again.
   */
  const removedRef = useRef<Set<string>>(new Set());

  /**
   * The single write path: state and localStorage change in the same tick, so a
   * reload one moment after a click can never restore the previous cart.
   */
  const commit = useCallback((next: CartItem[]) => {
    itemsRef.current = next;
    setItems(next);
    try {
      window.localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Quota or private-mode failures must never break the UI.
    }
  }, []);

  /**
   * Re-checks cart rows against the database and merges the answer in.
   *
   * The list is passed in explicitly so this never depends on render timing.
   */
  const refreshFromServer = useCallback(
    async (list: CartItem[]): Promise<CartSyncResult | null> => {
      const ids = [...new Set(list.map((item) => item.product_id || item.id))];
      if (!ids.length) return null;

      setSyncing(true);

      let result: Awaited<ReturnType<typeof getCartFacts>>;
      try {
        result = await getCartFacts(ids);
      } catch {
        // Offline or the action failed: keep the snapshot, never break the page.
        setSyncing(false);
        return null;
      }
      if (!result.ok) {
        setSyncing(false);
        return null;
      }

      const facts = new Map(result.data.map((fact) => [fact.id, fact]));
      const requested = new Set(ids);

      // Counted from the request snapshot — pure, so React may re-run it.
      let updated = 0;
      let removed = 0;
      for (const item of list) {
        const fact = facts.get(item.product_id || item.id);
        if (!fact || !fact.available) {
          removed += 1;
        } else if (cartFactsChanged(item, patchWithFact(item, fact))) {
          updated += 1;
        }
      }

      if (updated > 0 || removed > 0) {
        // Merge inside a functional update, against the NEWEST state.
        //
        // This is what makes "Remove" stick: a refresh that was already in
        // flight when the buyer removed a row can no longer write that row
        // back, because `prev` no longer contains it.
        setItems((prev) =>
          prev.flatMap((item): CartItem[] => {
            const id = item.product_id || item.id;

            // Removed by the buyer mid-request → stays removed.
            if (removedRef.current.has(id)) return [];

            // Added while the request was in flight → not part of the answer.
            if (!requested.has(id)) return [item];

            const fact = facts.get(id);
            // Gone, paused, unapproved or sold out — must not reach checkout.
            if (!fact || !fact.available) return [];

            return [patchWithFact(item, fact)];
          }),
        );
      }

      const summary = { updated, removed };
      setLastSync(summary);
      setSyncing(false);
      return summary;
    },
    [],
  );

  const syncCart = useCallback(
    () => refreshFromServer(itemsRef.current),
    [refreshFromServer],
  );

  /* ---- hydrate from localStorage once, then refresh it from the database -- */
  useEffect(() => {
    const stored = parseStoredCart(window.localStorage.getItem(CART_STORAGE_KEY));
    setItems(stored);
    setMethods(parseStoredMethods(window.localStorage.getItem(DELIVERY_METHOD_STORAGE_KEY)));
    setReady(true);

    // Refresh from the exact list we just read, immediately. A seller may have
    // changed the price, the selling type or the local delivery charge since
    // the item was added, and a stale snapshot breaks checkout.
    if (stored.length === 0) setSyncing(false);
    else void refreshFromServer(stored);
  }, [refreshFromServer]);

  /* ---- persist on every change (only after hydration) ------------------- */
  useEffect(() => {
    if (!ready) return;
    try {
      window.localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(items));
      window.localStorage.setItem(DELIVERY_METHOD_STORAGE_KEY, JSON.stringify(methods));
    } catch {
      // Quota or private-mode failures must never break the UI.
    }
  }, [items, methods, ready]);

  /* ---- keep other tabs in sync ----------------------------------------- */
  useEffect(() => {
    const onStorage = (event: StorageEvent) => {
      if (event.key === CART_STORAGE_KEY) {
        // Another tab may still be holding the pre-removal list: never let a
        // write from it resurrect a row this tab deleted on purpose.
        setItems(
          parseStoredCart(event.newValue).filter(
            (item) =>
              !removedRef.current.has(item.id) && !removedRef.current.has(item.product_id),
          ),
        );
      }
      if (event.key === DELIVERY_METHOD_STORAGE_KEY) setMethods(parseStoredMethods(event.newValue));
    };

    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);

  const setDeliveryMethod = useCallback((sellerId: string, method: DeliveryMethod) => {
    if (!sellerId) return;
    setMethods((current) => ({ ...current, [sellerId]: method }));
  }, []);

  const addToCart = useCallback(
    (product: CartProductInput, qty = 1) => {
      const amount = Math.max(1, Math.floor(qty));
      const images = (product.images ?? []).filter(Boolean);
      const stock = product.stock ?? null;
      const cap = stock !== null && stock > 0 ? stock : 99;

      // Adding it again lifts any earlier "removed" mark.
      removedRef.current.delete(product.id);

      const current = itemsRef.current;
      const existing = current.find(
        (item) => item.product_id === product.id || item.id === product.id,
      );

      if (existing) {
        commit(
          current.map((item) =>
            item === existing
              ? { ...item, qty: Math.min(item.qty + amount, cap) }
              : item,
          ),
        );
        return;
      }

      const next: CartItem = {
        id: product.id,
        product_id: product.id,
        name: product.name,
        slug: product.slug,
        price: Number(product.price),
        mrp: product.mrp === null || product.mrp === undefined ? null : Number(product.mrp),
        image: images[0] ?? null,
        images,
        seller_id: product.seller_id,
        store_name: product.store_name,
        qty: Math.min(amount, cap),
        stock,
        selling_type: product.sellingType === 'local_only' ? 'local_only' : 'all_india',
        local_city: product.localCity?.trim() ? product.localCity.trim() : null,
        local_delivery_type: product.localDeliveryType ?? null,
        delivery_charge: Math.max(0, Number(product.deliveryCharge) || 0),
        seller_shipping: product.sellerShipping ?? null,
      };

      commit([...current, next]);
    },
    [commit],
  );

  const removeFromCart = useCallback(
    (id: string) => {
      // 1. Mark it gone (both id forms), so a refresh that is already in flight
      //    cannot restore it.
      for (const item of itemsRef.current) {
        if (item.id === id || item.product_id === id) {
          removedRef.current.add(item.id);
          removedRef.current.add(item.product_id);
        }
      }
      // 2. Drop it from state AND localStorage in the same tick.
      commit(itemsRef.current.filter((item) => item.id !== id && item.product_id !== id));
    },
    [commit],
  );

  const updateQty = useCallback(
    (id: string, qty: number) => {
      const nextQty = Math.floor(Number(qty));

      // 0 (or less) means "remove" — the cart UI's − button at qty 1.
      if (!Number.isFinite(nextQty) || nextQty < 1) {
        for (const item of itemsRef.current) {
          if (item.id === id || item.product_id === id) {
            removedRef.current.add(item.id);
            removedRef.current.add(item.product_id);
          }
        }
        commit(itemsRef.current.filter((item) => item.id !== id && item.product_id !== id));
        return;
      }

      commit(
        itemsRef.current.map((item) => {
          if (item.id !== id && item.product_id !== id) return item;

          const cap = item.stock !== null && item.stock > 0 ? item.stock : 99;
          return { ...item, qty: Math.min(nextQty, cap, 99) };
        }),
      );
    },
    [commit],
  );

  const clearCart = useCallback(() => {
    removedRef.current.clear();
    commit([]);
    setMethods({});
    try {
      window.localStorage.removeItem(DELIVERY_METHOD_STORAGE_KEY);
    } catch {
      // ignore
    }
  }, [commit]);

  const value = useMemo<CartContextValue>(() => {
    const groups = summariseCart(items, methods);
    const subtotal = groups.reduce((sum, group) => sum + group.subtotal, 0);
    const deliveryFee = groups.reduce((sum, group) => sum + group.deliveryCharge, 0);

    return {
      items,
      groups,
      ready,
      // Count = number of units, which is what shoppers expect on the badge.
      cartCount: items.reduce((sum, item) => sum + item.qty, 0),
      cartTotal: subtotal + deliveryFee,
      subtotal,
      deliveryFee,
      grandTotal: subtotal + deliveryFee,
      deliveryMethods: methods,
      setDeliveryMethod,
      syncing,
      lastSync,
      syncCart,
      addToCart,
      removeFromCart,
      updateQty,
      clearCart,
    };
  }, [
    items,
    methods,
    ready,
    syncing,
    lastSync,
    setDeliveryMethod,
    syncCart,
    addToCart,
    removeFromCart,
    updateQty,
    clearCart,
  ]);

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}

export function useCart(): CartContextValue {
  const context = useContext(CartContext);
  if (!context) {
    throw new Error('useCart() must be used inside <CartProvider> (see app/layout.tsx).');
  }
  return context;
}
