import { ImageResponse } from 'next/og';
import sharp from 'sharp';
import { getProductBySlug } from '@/lib/queries/products';
import { env } from '@/lib/env';
import { discountPercent, formatPrice, primaryImage } from '@/lib/utils';

/**
 * 1200×630 product preview card for WhatsApp / Facebook / X link previews.
 *
 * WhatsApp often ignores raw storage images (wrong aspect ratio / large files),
 * so this route composes a proper OG card with the product photo, store name
 * and price. Cached for the same 15 minutes as the product page.
 */
export const revalidate = 900;

export const runtime = 'nodejs';

async function toDataUrl(url: string | null): Promise<string | null> {
  if (!url) return null;

  try {
    const response = await fetch(url, { next: { revalidate: 900 } });
    if (!response.ok) return null;

    const contentType = response.headers.get('content-type')?.split(';')[0]?.trim() ?? '';
    if (!contentType.startsWith('image/')) return null;

    const buffer = await response.arrayBuffer();
    if (buffer.byteLength > 5_000_000) return null;

    return `data:${contentType};base64,${Buffer.from(buffer).toString('base64')}`;
  } catch {
    return null;
  }
}

function cleanTitle(title: string): string {
  const value = title.replace(/\s+/g, ' ').trim();
  return value.length > 85 ? `${value.slice(0, 82).trimEnd()}…` : value;
}

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ slug: string }> },
) {
  const { slug } = await params;
  let product = null;
  try {
    product = await getProductBySlug(decodeURIComponent(slug));
  } catch {
    product = null;
  }

  const title = cleanTitle(product?.name ?? 'Shop on Tijaaret');
  const store = product?.seller?.store_name ?? env.siteName;
  // Satori's default font lacks the ₹ glyph — use "Rs" in the preview card.
  const price = product ? formatPrice(product.price).replace('₹', 'Rs ') : '';
  const mrp = product?.mrp ? Number(product.mrp) : null;
  const off = product ? discountPercent(Number(product.price), mrp) : 0;
  const imageSource = await toDataUrl(product ? primaryImage(product.images) : null);

  const card = new ImageResponse(
    (
      <div
        style={{
          width: '100%',
          height: '100%',
          display: 'flex',
          padding: '54px',
          background: 'linear-gradient(135deg, #eef9f3 0%, #ffffff 55%, #fbf7e9 100%)',
          fontFamily: 'sans-serif',
        }}
      >
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            flex: 1,
            minWidth: 0,
            paddingRight: '38px',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center' }}>
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                width: '52px',
                height: '52px',
                borderRadius: '16px',
                background: '#0F7A4D',
                color: '#ffffff',
                fontSize: '28px',
                fontWeight: 800,
              }}
            >
              T
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', marginLeft: '14px' }}>
              <span style={{ fontSize: '25px', fontWeight: 800, color: '#111827' }}>
                {env.siteName}
              </span>
              <span style={{ fontSize: '14px', color: '#0F7A4D', marginTop: '2px' }}>
                {env.siteTagline}
              </span>
            </div>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', marginTop: 'auto' }}>
            <span style={{ fontSize: '19px', fontWeight: 700, color: '#0F7A4D' }}>{store}</span>
            <span
              style={{
                marginTop: '12px',
                fontSize: '43px',
                lineHeight: 1.18,
                fontWeight: 800,
                color: '#111827',
              }}
            >
              {title}
            </span>

            {price && (
              <div style={{ display: 'flex', alignItems: 'center', marginTop: '22px' }}>
                <span style={{ fontSize: '38px', fontWeight: 800, color: '#111827' }}>{price}</span>
                {off > 0 && (
                  <span
                    style={{
                      marginLeft: '16px',
                      display: 'flex',
                      alignItems: 'center',
                      padding: '7px 15px',
                      borderRadius: '999px',
                      background: '#C9A227',
                      color: '#111827',
                      fontSize: '19px',
                      fontWeight: 700,
                    }}
                  >
                    {off}% OFF
                  </span>
                )}
              </div>
            )}
          </div>
        </div>

        <div
          style={{
            display: 'flex',
            width: '440px',
            height: '522px',
            borderRadius: '32px',
            background: '#ffffff',
            border: '2px solid #e5e7eb',
            alignItems: 'center',
            justifyContent: 'center',
            overflow: 'hidden',
            boxShadow: '0 18px 45px rgba(15, 122, 77, 0.14)',
          }}
        >
          {imageSource ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={imageSource}
              alt=""
              width={404}
              height={486}
              style={{ objectFit: 'contain' }}
            />
          ) : (
            <span style={{ fontSize: '120px', fontWeight: 800, color: '#0F7A4D' }}>T</span>
          )}
        </div>
      </div>
    ),
    {
      width: 1200,
      height: 630,
    },
  );

  const cacheHeaders = {
    'Cache-Control': 'public, max-age=900, s-maxage=86400, stale-while-revalidate=604800',
  };

  // WhatsApp link previews are more reliable with a small JPEG (<300 KB).
  const png = Buffer.from(await card.arrayBuffer());
  try {
    const jpeg = await sharp(png).jpeg({ quality: 82, mozjpeg: true }).toBuffer();
    return new Response(new Uint8Array(jpeg), {
      headers: { 'Content-Type': 'image/jpeg', ...cacheHeaders },
    });
  } catch {
    return new Response(new Uint8Array(png), {
      headers: { 'Content-Type': 'image/png', ...cacheHeaders },
    });
  }
}
