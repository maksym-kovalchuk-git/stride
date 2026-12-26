import 'server-only'

import { requireAdmin } from '@/shared/lib/auth/requireAdmin'

export type AdminProductImage = {
  id: string
  colorId: string
  storagePath: string
  position: number
}

type ImageRow = { id: string; color_id: string; storage_path: string; position: number }

// Фото товару для адмінки, по порядку. Групуються за кольором на сторінці
export async function getProductImages(productId: string): Promise<AdminProductImage[]> {
  const admin = await requireAdmin()
  if (!admin) throw new Error('getProductImages: admin required')

  const { data, error } = await admin.supabase
    .from('product_images')
    .select('id, color_id, storage_path, position')
    .eq('product_id', productId)
    .order('position')

  if (error) {
    console.error('getProductImages: failed to load images', error)
    throw new Error('Failed to load product images')
  }

  return ((data ?? []) as ImageRow[]).map((row) => ({
    id: row.id,
    colorId: row.color_id,
    storagePath: row.storage_path,
    position: row.position,
  }))
}
