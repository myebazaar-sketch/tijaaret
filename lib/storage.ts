'use client';

/**
 * Supabase Storage helpers used by the seller forms.
 *
 * Object path convention (enforced by the storage policies):
 *   <bucket>/<auth.uid()>/<timestamp>-<random>.<ext>
 *
 * The bucket policies only allow a signed-in user to write inside their own
 * uid folder, so the first path segment is not optional.
 */

import { getSupabaseBrowserClient } from '@/lib/supabaseClient';

export const BUCKETS = {
  productImages: 'product-images',
  sellerLogos: 'seller-logos',
  sellerBanners: 'seller-banners',
  avatars: 'avatars',
  banners: 'banners',
  blogImages: 'blog-images',
} as const;

export type BucketName = (typeof BUCKETS)[keyof typeof BUCKETS];

/** Product galleries are capped at 5 images (first one is the main image). */
export const MAX_PRODUCT_IMAGES = 5;

/**
 * Recommended artwork sizes, shown in the seller branding blocks so nobody has
 * to guess. The store banner is rendered 4:1 on desktop (3:1 on phones) and the
 * logo sits in a rounded square, so these exports never need cropping:
 *
 *   banner 1600 × 400 px (4:1)  -> crisp on retina, ~1/8 of the file size limit
 *   logo   512 × 512 px (1:1)   -> sharp at the 80 px store-header size
 */
export const SELLER_BANNER_SPEC = '1600 × 400 px (4:1)';
export const SELLER_LOGO_SPEC = '512 × 512 px (1:1)';

const ALLOWED_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/avif'];
const MAX_BYTES = 5 * 1024 * 1024; // 5 MB

/**
 * Longest-edge cap per bucket. Anything larger is scaled down before upload, so
 * a 12 MP phone photo lands around 1600 px instead of 4000 px.
 */
const MAX_EDGE: Record<BucketName, number> = {
  [BUCKETS.productImages]: 1600,
  [BUCKETS.sellerLogos]: 512,
  [BUCKETS.sellerBanners]: 1600,
  [BUCKETS.avatars]: 512,
  [BUCKETS.banners]: 1920,
  [BUCKETS.blogImages]: 1600,
};

/** WebP quality for the re-encode — visually lossless at these sizes. */
const WEBP_QUALITY = 0.82;

/** Shown in the seller forms so the behaviour is not a surprise. */
export const IMAGE_OPTIMISE_NOTE =
  'Upload any size — images are resized to 1600 px and compressed automatically.';

export function validateImageFile(file: File): string | null {
  if (!ALLOWED_TYPES.includes(file.type)) {
    return `${file.name}: only JPG, PNG, WebP or AVIF images are allowed.`;
  }
  if (file.size > MAX_BYTES) {
    return `${file.name}: must be smaller than 5 MB.`;
  }
  return null;
}

interface DecodedImage {
  source: CanvasImageSource;
  width: number;
  height: number;
  release: () => void;
}

/** Decode through createImageBitmap when possible (EXIF orientation handled). */
async function decodeImage(file: File): Promise<DecodedImage> {
  if (typeof createImageBitmap === 'function') {
    try {
      const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
      return {
        source: bitmap,
        width: bitmap.width,
        height: bitmap.height,
        release: () => bitmap.close(),
      };
    } catch {
      // Older browsers: fall through to the <img> path below.
    }
  }

  const url = URL.createObjectURL(file);
  try {
    const image = await new Promise<HTMLImageElement>((resolve, reject) => {
      const element = new window.Image();
      element.onload = () => resolve(element);
      element.onerror = () => reject(new Error('Could not read this image.'));
      element.src = url;
    });

    return {
      source: image,
      width: image.naturalWidth,
      height: image.naturalHeight,
      release: () => URL.revokeObjectURL(url),
    };
  } catch (error) {
    URL.revokeObjectURL(url);
    throw error;
  }
}

function canvasToBlob(
  canvas: HTMLCanvasElement,
  type: string,
  quality: number,
): Promise<Blob | null> {
  return new Promise((resolve) => canvas.toBlob(resolve, type, quality));
}

function extensionForType(type: string): string {
  if (type === 'image/webp') return 'webp';
  if (type === 'image/jpeg') return 'jpg';
  if (type === 'image/avif') return 'avif';
  return 'png';
}

/**
 * Resize and re-encode in the browser before the file reaches Storage.
 *
 * The photo is fitted inside `maxEdge × maxEdge` — aspect ratio kept, nothing
 * cropped — and written as WebP when the browser can. A failure of any kind
 * returns the original file: a seller should never be blocked from publishing
 * because a browser could not decode a photo.
 */
export async function optimizeImage(file: File, maxEdge = 1600): Promise<File> {
  try {
    const decoded = await decodeImage(file);
    const longest = Math.max(decoded.width, decoded.height);
    const scale = longest > 0 ? Math.min(1, maxEdge / longest) : 1;

    // Already small enough and already compressed — upload as-is.
    if (scale === 1 && (file.type === 'image/jpeg' || file.type === 'image/webp')) {
      decoded.release();
      return file;
    }

    const width = Math.max(1, Math.round(decoded.width * scale));
    const height = Math.max(1, Math.round(decoded.height * scale));

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;

    const context = canvas.getContext('2d');
    if (!context) {
      decoded.release();
      return file;
    }

    context.imageSmoothingEnabled = true;
    context.imageSmoothingQuality = 'high';
    context.drawImage(decoded.source, 0, 0, width, height);
    decoded.release();

    const blob =
      (await canvasToBlob(canvas, 'image/webp', WEBP_QUALITY)) ??
      (await canvasToBlob(canvas, 'image/jpeg', WEBP_QUALITY));

    // Encoding gained nothing (or grew the file) — keep the original.
    if (!blob || blob.size >= file.size) return file;

    const type = blob.type || 'image/png';
    const base = file.name.replace(/\.[^.]+$/, '') || 'image';
    return new File([blob], `${base}.${extensionForType(type)}`, {
      type,
      lastModified: Date.now(),
    });
  } catch {
    return file;
  }
}

function extensionFor(file: File): string {
  const fromName = file.name.split('.').pop()?.toLowerCase();
  if (fromName && /^[a-z0-9]{2,5}$/.test(fromName)) return fromName;
  const fromType = file.type.split('/').pop()?.toLowerCase();
  return fromType || 'jpg';
}

/**
 * Uploads one image and returns its public URL.
 *
 * The file is resized + compressed in the browser first (see `optimizeImage`),
 * so what lands in Storage is already web-sized.
 * Throws with a readable message on failure so the form can show it.
 */
export async function uploadImage(
  bucket: BucketName,
  file: File,
  userId: string,
): Promise<string> {
  const invalid = validateImageFile(file);
  if (invalid) throw new Error(invalid);

  const optimised = await optimizeImage(file, MAX_EDGE[bucket]);

  const supabase = getSupabaseBrowserClient();
  const path = `${userId}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${extensionFor(optimised)}`;

  const { error } = await supabase.storage.from(bucket).upload(path, optimised, {
    cacheControl: '31536000',
    upsert: false,
    contentType: optimised.type || file.type,
  });

  if (error) throw new Error(error.message);

  const { data } = supabase.storage.from(bucket).getPublicUrl(path);
  return data.publicUrl;
}

/** Upload several images sequentially (keeps error attribution simple). */
export async function uploadImages(
  bucket: BucketName,
  files: File[],
  userId: string,
): Promise<string[]> {
  const urls: string[] = [];
  for (const file of files) {
    urls.push(await uploadImage(bucket, file, userId));
  }
  return urls;
}
