/**
 * Domain types mirroring `supabase/schema.sql`.
 *
 * Hand-written on purpose: stable, readable, and lets the app compile without a
 * generated file. You can later replace this with
 * `supabase gen types typescript --project-id <ref> > lib/database.types.ts`.
 */

export type UserRole = 'admin' | 'seller' | 'buyer';

/** Approval lifecycle for a listing. `is_approved` is derived from this. */
export type ApprovalStatus = 'pending' | 'approved' | 'rejected';

/** Dietary marker shown on food listings. `na` = not applicable (hidden). */
export type VegStatus = 'veg' | 'non_veg' | 'na';

export type OrderStatus =
  | 'pending'
  | 'confirmed'
  | 'packed'
  | 'shipped'
  | 'delivered'
  | 'cancelled'
  | 'refunded';

export type PaymentMethod = 'cod' | 'upi' | 'card' | 'netbanking';

export interface Profile {
  id: string;
  role: UserRole;
  name: string | null;
  phone: string | null;
  avatar: string | null;
  created_at: string;
  updated_at: string;
}

export interface Seller {
  id: string;
  user_id: string;
  store_name: string;
  store_slug: string;
  owner_name: string | null;
  description: string | null;
  logo: string | null;
  banner: string | null;
  city: string | null;
  state: string | null;
  /** Optional business identifiers collected at registration. */
  gst: string | null;
  fssai: string | null;
  /** Platform commission on delivered revenue, in percent (default 8). */
  commission_rate: number;
  /** Populated when an admin rejects the store application. */
  rejection_note: string | null;
  is_approved: boolean;
  rating: number;
  created_at: string;
  updated_at: string;
}

export interface Category {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  image: string | null;
  created_at: string;
  updated_at: string;
}

export interface Product {
  id: string;
  seller_id: string;
  category_id: string | null;
  name: string;
  slug: string;
  short_description: string | null;
  description: string | null;
  price: number;
  mrp: number | null;
  stock: number;
  images: string[];
  /** Category-specific specs, e.g. { net_weight: '500 g', colour: 'Ivory' }. */
  attributes: Record<string, string>;
  /** Seller-declared trust markers. Never inferred by the platform. */
  is_halal: boolean;
  is_veg: VegStatus;
  is_alcohol_free: boolean;
  certification_note: string | null;
  approval_status: ApprovalStatus;
  rejection_note: string | null;
  /** Derived from approval_status by a database trigger. */
  is_approved: boolean;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface Order {
  id: string;
  buyer_id: string;
  seller_id: string;
  total: number;
  status: OrderStatus;
  payment_method: PaymentMethod;
  address: ShippingAddress;
  created_at: string;
  updated_at: string;
}

export interface ShippingAddress {
  full_name?: string;
  phone?: string;
  line1?: string;
  line2?: string;
  city?: string;
  state?: string;
  pincode?: string;
  country?: string;
}

export interface OrderItem {
  id: string;
  order_id: string;
  product_id: string;
  qty: number;
  price: number;
}

export interface Review {
  id: string;
  product_id: string;
  buyer_id: string;
  rating: number;
  comment: string | null;
  created_at: string;
  updated_at: string;
}

/* -------------------------------------------------------------------------- */
/*  Joined / view models used by server components                            */
/* -------------------------------------------------------------------------- */

/** Public seller card (no private columns like user_id). */
export type PublicSeller = Pick<
  Seller,
  | 'id'
  | 'store_name'
  | 'store_slug'
  | 'description'
  | 'logo'
  | 'banner'
  | 'city'
  | 'state'
  | 'rating'
>;

/** A product with the store + category it belongs to. */
export interface ProductWithRelations extends Product {
  seller: Pick<Seller, 'id' | 'store_name' | 'store_slug' | 'logo' | 'city' | 'state'> | null;
  category: Pick<Category, 'id' | 'name' | 'slug'> | null;
}

/** Row shape for the seller dashboard listing (includes drafts). */
export interface SellerProductRow extends Product {
  category: Pick<Category, 'name' | 'slug'> | null;
}

/** Minimal category shape passed to client forms. */
export interface CategorySummary {
  id: string;
  name: string;
  slug: string;
}

/** Everything a public product page needs in one round-trip. */
export interface ProductPageData {
  product: ProductWithRelations;
  seller: PublicSeller;
  category: Pick<Category, 'id' | 'name' | 'slug'> | null;
  ratingAverage: number;
  ratingCount: number;
}

/* -------------------------------------------------------------------------- */
/*  Server action payloads / results                                          */
/* -------------------------------------------------------------------------- */

/** Uniform result envelope returned by every mutating server action. */
export type ActionResult<T = null> =
  | { ok: true; data: T }
  | { ok: false; error: string; fieldErrors?: Record<string, string> };

/** Payload for creating or updating a listing (already-uploaded image URLs). */
export interface ProductInput {
  /** Present when editing an existing product. */
  id?: string;
  name: string;
  categoryId: string;
  price: number;
  mrp: number | null;
  stock: number;
  shortDescription: string;
  description: string;
  images: string[];
  attributes: Record<string, string>;
  isHalal: boolean;
  isVeg: VegStatus;
  isAlcoholFree: boolean;
  certificationNote: string;
  isActive: boolean;
}

/** Payload for `/seller/register` (logo/banner already uploaded to Storage). */
export interface StoreRegisterInput {
  storeName: string;
  storeSlug: string;
  ownerName: string;
  phone: string;
  email: string;
  city: string;
  state: string;
  description: string;
  logo: string;
  banner: string;
  gst: string;
  fssai: string;
}

/** Payload for the store settings screen. */
export interface StoreSettingsInput {
  storeName: string;
  ownerName: string;
  description: string;
  city: string;
  state: string;
  phone: string;
  logo: string;
  banner: string;
  gst: string;
  fssai: string;
}
