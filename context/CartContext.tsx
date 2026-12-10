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
  DELIVERY_FEE,
  DELIVERY_METHOD_STORAGE_KEY,
  FREE_DELIVERY_THRESHOLD,
  deliveryFeeFor,
  summariseCart,
  type CartGroup,
  type CartItem,
  type CartProductInput,
  type DeliveryMethod,
} from '@/lib/cart';
import { getCartFacts } from '@/lib/actions/cart';

/* -------------------------------------------------------------------------- */
/*  Public contract                                                          */
/* -------------------------------------------------------------------------- */

// Re-exported so every consumer can `import { … } from '@/context/CartContext'`.
export {
  CART_STORAGE_KEY,
  DELIVERY_FEE,
  DELIVERY_METHOD_STORAGE_KEY,
  FREE_DELIVERY_THRESHOLD,
  deliveryFeeFor,
  summariseCart,
};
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
      const sellingType =
        row.selling_type === 'local_only' || row.selling_type === 'both'
          ? row.selling_type
          : 'all_india';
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
          local_delivery_charge: Number.isFinite(Number(row.local_delivery_charge))
            ? Math.max(0, Number(row.local_delivery_charge))
            : 0,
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
    a.local_delivery_charge !== b.local_delivery_charge ||
    (a.images[0] ?? a.image) !== (b.images[0] ?? b.image)
  );
}

/* -------------------------------------------------------------------------- */
/*  Context                                                                  */
/* -------------------------------------------------------------------------- */

const CartContext = createContext<CartContextValue | null>(null);

export function CartProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<CartItem[]>([]);
  const [methods, setMethods] = useState<Record<string, DeliveryMethod>>({});
  const [ready, setReady] = useState(false);

  // Mirror of `items` for callbacks that must not be re-created on every edit.
  const itemsRef = useRef<CartItem[]>([]);
  useEffect(() => {
    itemsRef.current = items;
  }, [items]);

  /* ---- hydrate from localStorage once, on mount ------------------------- */
  useEffect(() => {
    setItems(parseStoredCart(window.localStorage.getItem(CART_STORAGE_KEY)));
    setMethods(parseStoredMethods(window.localStorage.getItem(DELIVERY_METHOD_STORAGE_KEY)));
    setReady(true);
  }, []);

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
      if (event.key === CART_STORAGE_KEY) setItems(parseStoredCart(event.newValue));
      if (event.key === DELIVERY_METHOD_STORAGE_KEY) setMethods(parseStoredMethods(event.newValue));
    };

    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);

  const setDeliveryMethod = useCallback((sellerId: string, method: DeliveryMethod) => {
    if (!sellerId) return;
    setMethods((current) => ({ ...current, [sellerId]: method }));
  }, []);

  /**
   * The cart is a snapshot, so it has to be re-checked against the database.
   * Without this, a seller switching a listing to "Local Only" (or changing the
   * local delivery charge) leaves the buyer looking at the old ₹49 standard
   * price and the order is rejected at checkout.
   */
  const syncCart = useCallback(async (): Promise<CartSyncResult | null> => {
    const current = itemsRef.current;
    if (current.length === 0) return null;

    const ids = [...new Set(current.map((item) => item.product_id || item.id))];

    let result: Awaited<ReturnType<typeof getCartFacts>>;
    try {
      result = await getCartFacts(ids);
    } catch {
      // Offline or the action failed: keep the snapshot, never break the page.
      return null;
    }
    if (!result.ok) return null;

    const facts = new Map(result.data.map((fact) => [fact.id, fact]));
    let updated = 0;
    let removed = 0;

    const next = current.flatMap((item): CartItem[] => {
      const fact = facts.get(item.product_id || item.id);

      // Gone, paused, unapproved or sold out — it must not reach checkout.
      if (!fact || !fact.available) {
        removed += 1;
        return [];
      }

      const patched: CartItem = {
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
        local_delivery_charge: fact.local_delivery_charge,
        // Stock may have dropped below what is in the cart.
        qty: Math.min(item.qty, Math.max(1, fact.stock)),
      };

      if (patched.qty !== item.qty || cartFactsChanged(item, patched)) updated += 1;
      return [patched];
    });

    if (updated > 0 || removed > 0) {
      itemsRef.current = next;
      setItems(next);
    }

    return { updated, removed };
  }, []);

  const addToCart = useCallback((product: CartProductInput, qty = 1) => {
    const amount = Math.max(1, Math.floor(qty));
    const images = (product.images ?? []).filter(Boolean);
    const stock = product.stock ?? null;
    const cap = stock !== null && stock > 0 ? stock : 99;

    setItems((current) => {
      const existing = current.find(
        (item) => item.product_id === product.id || item.id === product.id,
      );

      if (existing) {
        return current.map((item) =>
          item === existing
            ? { ...item, qty: Math.min(item.qty + amount, cap) }
            : item,
        );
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
        selling_type:
          product.sellingType === 'local_only' || product.sellingType === 'both'
            ? product.sellingType
            : 'all_india',
        local_city: product.localCity?.trim() ? product.localCity.trim() : null,
        local_delivery_type: product.localDeliveryType ?? null,
        local_delivery_charge: Math.max(0, Number(product.localDeliveryCharge) || 0),
      };

      return [...current, next];
    });
  }, []);

  const removeFromCart = useCallback((id: string) => {
    setItems((current) =>
      current.filter((item) => item.id !== id && item.product_id !== id),
    );
  }, []);

  const updateQty = useCallback((id: string, qty: number) => {
    const nextQty = Math.floor(Number(qty));

    setItems((current) =>
      current.flatMap((item) => {
        if (item.id !== id && item.product_id !== id) return [item];

        // 0 (or less) means "remove" — the cart UI's − button at qty 1.
        if (!Number.isFinite(nextQty) || nextQty < 1) return [];

        const cap = item.stock !== null && item.stock > 0 ? item.stock : 99;
        return [{ ...item, qty: Math.min(nextQty, cap, 99) }];
      }),
    );
  }, []);

  const clearCart = useCallback(() => {
    setItems([]);
    setMethods({});
    try {
      window.localStorage.removeItem(CART_STORAGE_KEY);
      window.localStorage.removeItem(DELIVERY_METHOD_STORAGE_KEY);
    } catch {
      // ignore
    }
  }, []);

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
