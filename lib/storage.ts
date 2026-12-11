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

const ALLOWED_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/avif'];
const MAX_BYTES = 5 * 1024 * 1024; // 5 MB

export function validateImageFile(file: File): string | null {
  if (!ALLOWED_TYPES.includes(file.type)) {
    return `${file.name}: only JPG, PNG, WebP or AVIF images are allowed.`;
  }
  if (file.size > MAX_BYTES) {
    return `${file.name}: must be smaller than 5 MB.`;
  }
  return null;
}

function extensionFor(file: File): string {
  const fromName = file.name.split('.').pop()?.toLowerCase();
  if (fromName && /^[a-z0-9]{2,5}$/.test(fromName)) return fromName;
  const fromType = file.type.split('/').pop()?.toLowerCase();
  return fromType || 'jpg';
}

/**
 * Uploads one image and returns its public URL.
 * Throws with a readable message on failure so the form can show it.
 */
export async function uploadImage(
  bucket: BucketName,
  file: File,
  userId: string,
): Promise<string> {
  const invalid = validateImageFile(file);
  if (invalid) throw new Error(invalid);

  const supabase = getSupabaseBrowserClient();
  const path = `${userId}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${extensionFor(file)}`;

  const { error } = await supabase.storage.from(bucket).upload(path, file, {
    cacheControl: '31536000',
    upsert: false,
    contentType: file.type,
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
