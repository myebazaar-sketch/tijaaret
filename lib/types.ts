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

/**
 * Where a listing can be bought. Two modes only, on purpose.
 * `all_india` = Global (ships anywhere); `local_only` = Local (seller's city).
 */
export type SellingType = 'all_india' | 'local_only';

/** How a local buyer receives a local order. */
export type LocalDeliveryType = 'pickup_only' | 'seller_delivery' | 'both';

/**
 * Is this a brand-new product or a pre-owned one?
 *
 * Used items live on /used (OLX-style, local pickup only, no cart) and can be
 * listed only in categories that allow second-hand goods — never food,
 * medicine or health-care products.
 */
export type ItemCondition = 'new' | 'used';

/** Reach of a local sale, in kilometres or the whole city. */
export type LocalRadius = '5km' | '10km' | '25km' | 'city_only';

/**
 * How one store's parcel reaches the buyer.
 * `pickup` — buyer collects from the shop (₹0);
 * `local_delivery` — the seller delivers inside their city (seller's charge);
 * `standard` — courier shipping at the seller's per-product shipping charge.
 */
export type DeliveryMethod = 'pickup' | 'local_delivery' | 'standard';

export type OrderStatus =
  | 'pending'
  | 'confirmed'
  | 'packed'
  | 'shipped'
  | 'delivered'
  | 'cancelled'
  | 'refunded';

export type PaymentMethod = 'cod' | 'upi' | 'card' | 'netbanking';

/**
 * State of a direct-to-seller UPI payment on one seller order.
 * `unpaid` -> buyer pays the seller's UPI/QR -> `submitted` (UTR entered) ->
 * seller verifies -> `paid` or `rejected` (buyer can resubmit the UTR).
 */
export type PaymentStatus = 'unpaid' | 'submitted' | 'paid' | 'rejected';

/** Seller's cart-value shipping charges for standard (courier) delivery. */
export interface SellerShippingRates {
  /** Goods value under ₹100. */
  under100: number;
  /** ₹100 – ₹499. */
  from100To499: number;
  /** ₹500 – ₹999. */
  from500To999: number;
  /** ₹1,000 and above. */
  from1000Plus: number;
}

export interface Profile {
  id: string;
  role: UserRole;
  email: string | null;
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
  /** Pre-fills the "where do you want to sell?" block on new listings. */
  default_selling_type: SellingType;
  default_city: string | null;
  default_local_address: string | null;
  /** Seller's own UPI ID for direct payments (private to logged-out visitors). */
  upi_id: string | null;
  /** True when the seller accepts direct UPI payments. */
  accept_upi: boolean;
  /** Standard shipping slabs by the seller's cart goods value. */
  shipping_rate_under_100: number | string;
  shipping_rate_100_499: number | string;
  shipping_rate_500_999: number | string;
  shipping_rate_1000_plus: number | string;
  /** WhatsApp number for order chat (stored as 91XXXXXXXXXX). */
  whatsapp_number: string | null;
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
  /** One main search phrase the seller targets, e.g. "oud attar 12ml". */
  focus_keyword: string | null;
  /** Google title override (max 60 chars). */
  seo_title: string | null;
  /** Google snippet override (max 160 chars). */
  seo_description: string | null;
  /** Related search phrases, e.g. ["attar for men", "long lasting attar"]. */
  tags: string[] | null;
  /** Optional YouTube video (normal, Shorts or embed link). */
  video_url: string | null;
  /** Where this listing can be bought (all_india by default). */
  selling_type: SellingType;
  local_city: string | null;
  /**
   * Exact pickup point. PRIVATE for logged-out visitors: the anon role has no
   * SELECT privilege on this column. Buyers read it through a Server Action.
   */
  local_address: string | null;
  /** Pickup coordination number. Private in the same way as local_address. */
  local_phone: string | null;
  local_delivery_type: LocalDeliveryType | null;
  local_radius: LocalRadius | null;
  /** The one delivery price for this listing. 0 = free. */
  delivery_charge: number;
  /**
   * Optional seller-declared dispatch time in days, counted from the paid
   * order (0 = same day). Null means the seller did not state one.
   */
  preparation_days: number | null;
  /**
   * New or pre-owned. Defaults to 'new'; used items are local-pickup-only and
   * are sold through /used with comments instead of a cart.
   */
  item_condition: ItemCondition;
  /** Free-text condition details for a used item, e.g. "1 year old, minor scratches". */
  condition_note: string | null;
  /**
   * Seller consent to reveal the pickup point to signed-out shoppers (still
   * delivered by a Server Action, never in page HTML). Default false = city
   * only in public, full address after sign-in.
   */
  show_address_publicly: boolean;
  approval_status: ApprovalStatus;
  rejection_note: string | null;
  /**
   * Private note from an admin reviewer ("please add net weight", …). Loaded
   * only by the seller and admin queries; buyers never receive it.
   */
  admin_note: string | null;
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
  /** Direct seller UPI state. COD orders stay `unpaid`. */
  payment_status: PaymentStatus;
  /** Snapshot of the seller's UPI ID at order time (UPI orders only). */
  seller_upi_id: string | null;
  seller_upi_name: string | null;
  /** Buyer-entered UPI reference once they say they have paid. */
  payment_utr: string | null;
  payment_submitted_at: string | null;
  payment_verified_at: string | null;
  payment_note: string | null;
  /** Null only for orders placed before delivery methods existed. */
  delivery_method: DeliveryMethod | null;
  delivery_charge: number;
  /** Snapshot of the shop's pickup point — pickup orders only. */
  pickup_address: string | null;
  /** Snapshot of the coordination number — pickup orders only. */
  pickup_phone: string | null;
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

/** A saved delivery address in the buyer's address book. */
export interface Address {
  id: string;
  user_id: string;
  /** Home / Work / Other — free text, optional. */
  label: string | null;
  full_name: string;
  phone: string;
  line1: string;
  line2: string | null;
  city: string;
  state: string;
  pincode: string;
  country: string;
  is_default: boolean;
  created_at: string;
  updated_at: string;
}

/** Payload for creating or editing an address book entry. */
export interface AddressInput {
  /** Present when editing an existing address. */
  id?: string;
  label: string;
  fullName: string;
  phone: string;
  line1: string;
  line2: string;
  city: string;
  state: string;
  pincode: string;
  isDefault: boolean;
}

/** Payload for the buyer profile screen. */
export interface ProfileInput {
  name: string;
  /** 10-digit Indian mobile number, or an empty string. */
  phone: string;
  /** Public URL in the `avatars` bucket, or an empty string. */
  avatar: string;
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
  /** First name copied from the profile by a database trigger. */
  buyer_name?: string | null;
  rating: number;
  comment: string | null;
  /** True only for a Delivered purchase. Imported reviews are never verified. */
  is_verified: boolean;
  /** False until an admin approves the review. */
  is_approved: boolean;
  /** 'tijaaret' = on-platform buyer review; 'imported' = seller's other store. */
  source: 'tijaaret' | 'imported';
  created_at: string;
  updated_at: string;
}

/** One message in the comment thread of a used listing. */
export interface ProductComment {
  id: string;
  product_id: string;
  user_id: string;
  /** Display name captured when the comment was posted. */
  author_name: string;
  body: string;
  created_at: string;
}

/* -------------------------------------------------------------------------- */
/*  Blog                                                                      */
/* -------------------------------------------------------------------------- */

export type BlogPostStatus = 'pending' | 'approved' | 'rejected';

/** A blog post row. `content` is sanitised HTML. */
export interface BlogPost {
  id: string;
  author_id: string;
  author_name: string;
  title: string;
  slug: string;
  excerpt: string | null;
  content: string;
  cover_image: string | null;
  video_url: string | null;
  focus_keyword: string | null;
  seo_title: string | null;
  seo_description: string | null;
  tags: string[] | null;
  status: BlogPostStatus;
  rejection_note: string | null;
  published_at: string | null;
  created_at: string;
  updated_at: string;
}

/** Public blog card / article with optional author store. */
export interface BlogPostWithStore extends BlogPost {
  seller: { store_name: string; store_slug: string } | null;
}

/** Payload for creating/editing a blog post. */
export interface BlogPostInput {
  id?: string;
  title: string;
  slug: string;
  authorName: string;
  excerpt: string;
  /** Sanitised HTML from the editor. */
  content: string;
  coverImage: string;
  videoUrl: string;
  focusKeyword: string;
  seoTitle: string;
  seoDescription: string;
  tags: string[];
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
  /** Approved-review average attached by the listing queries. */
  rating_average?: number;
  /** Number of approved reviews attached by the listing queries. */
  rating_count?: number;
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
  /** Editable URL slug. Empty = derive from the name. */
  slug: string;
  categoryId: string;
  price: number;
  mrp: number | null;
  stock: number;
  shortDescription: string;
  /** Sanitised HTML from the rich-text editor. */
  description: string;
  images: string[];
  attributes: Record<string, string>;
  isHalal: boolean;
  isVeg: VegStatus;
  isAlcoholFree: boolean;
  certificationNote: string;
  isActive: boolean;
  // ------------------------------- SEO -----------------------------------
  focusKeyword: string;
  seoTitle: string;
  seoDescription: string;
  tags: string[];
  /** Optional YouTube watch / Shorts / embed URL. */
  videoUrl: string;
  // ---------------------------- Local selling ----------------------------
  /** Local selling control — see `SellingType`. */
  sellingType: SellingType;
  localCity: string;
  localAddress: string;
  localPhone: string;
  localDeliveryType: LocalDeliveryType | null;
  localRadius: LocalRadius | null;
  /** The one delivery price for this listing. 0 = free. */
  deliveryCharge: number;
  /** Optional dispatch time in days (0 = same day). Null = not declared. */
  preparationDays: number | null;
  showAddressPublicly: boolean;
  // --------------------------- Used items --------------------------------
  /** 'new' (default) or 'used'. Used items are local pickup only. */
  itemCondition: ItemCondition;
  /** Condition details shown on the used listing, e.g. "6 months used". */
  conditionNote: string;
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
  /** Defaults applied to every new listing. */
  defaultSellingType: SellingType;
  defaultCity: string;
  defaultLocalAddress: string;
  /** Direct UPI collection settings. */
  acceptUpi: boolean;
  upiId: string;
  /** Shipping charges (₹) for standard delivery by cart goods value. */
  shippingUnder100: number;
  shipping100To499: number;
  shipping500To999: number;
  shipping1000Plus: number;
  /** WhatsApp number for order chat (optional). */
  whatsappNumber: string;
}

/* -------------------------------------------------------------------------- */
/*  Local selling — client/server contract for the product page                */
/* -------------------------------------------------------------------------- */

/** Who is looking at the product page, resolved server-side. */
export interface LocalViewerState {
  authenticated: boolean;
  /** Buyer's city from their latest delivery address, when one exists. */
  buyerCity: string | null;
}

/** The private part of a local listing, released after the login check. */
export interface LocalPickupDetails {
  localCity: string;
  localAddress: string;
  /** Already masked server-side, e.g. "98XXX X3210". */
  localPhoneMasked: string | null;
  deliveryLabel: string | null;
  radiusLabel: string | null;
}

/** Result of asking for the pickup point. */
export type LocalDetailsResult =
  | { ok: true; data: LocalPickupDetails }
  | { ok: false; requiresLogin: boolean; error: string };
