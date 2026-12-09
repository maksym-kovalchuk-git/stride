export type ProductImageSize = 600 | 1600

// Публічний bucket: посилання — просто рядок, без запиту до Supabase.
// Працює і на сервері, і в браузері. path — storage_path з product_images (без розміру й розширення)
export function productImageUrl(path: string, size: ProductImageSize): string {
  return `${process.env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/public/product-images/${path}-${size}.webp`
}
