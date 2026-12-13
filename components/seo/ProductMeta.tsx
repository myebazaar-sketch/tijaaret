/**
 * Open Graph product namespace tags (Facebook / Instagram shopping previews).
 *
 * These must use `property=`, not `name=`, which is why they are rendered as
 * real elements instead of `metadata.other` (Next.js emits `name=` there).
 * React hoists them into <head> automatically.
 */
export function ProductMeta({
  price,
  currency = 'INR',
  availability,
  condition,
  brand,
  retailerItemId,
}: {
  price: number | string;
  currency?: string;
  availability: 'in stock' | 'out of stock';
  condition: 'new' | 'used';
  brand: string;
  retailerItemId: string;
}) {
  return (
    <>
      <meta property="product:price:amount" content={String(price)} />
      <meta property="product:price:currency" content={currency} />
      <meta property="product:availability" content={availability} />
      <meta property="product:condition" content={condition} />
      <meta property="product:brand" content={brand} />
      <meta property="product:retailer_item_id" content={retailerItemId} />
    </>
  );
}
