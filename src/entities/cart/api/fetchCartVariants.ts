import { getColorImages } from '@/entities/product/model/productImages'
import type { ProductImage } from '@/entities/product/model/types'
import { productImageUrl } from '@/shared/lib/productImageUrl'
import { createClient } from '@/shared/lib/supabase/client'

import type { FreshCartVariant } from '../model/types'

type Row = {
  id: string
  size: number
  stock: number
  price_override: number | null
  color_id: string
  color: { name: string } | null
  product: {
    id: string
    name: string
    base_price: number
    is_active: boolean | null
    brand: { name: string } | null
    images: ProductImage[]
  } | null
}

// Свіжі дані для варіантів кошика. Браузерним клієнтом напряму: це публічні дані вітрини під RLS,
// серверна дія для читання була б зайвим POST.
// Варіанта, якого немає у відповіді, у продажу немає: видалений, або товар приховано.
// products!inner: політика "Anyone can view active products" не віддає прихований товар, і варіант
// випадає разом із ним. Але адміну політика "Admins can manage products" віддає й приховані,
// а варіанти читаються всім (using (true)), тож is_active перевіряємо ще й тут
export async function fetchCartVariants(variantIds: string[]): Promise<FreshCartVariant[]> {
  const supabase = createClient()
  const { data, error } = await supabase
    .from('product_variants')
    .select(
      'id, size, stock, price_override, color_id, color:colors(name), ' +
        'product:products!inner(id, name, base_price, is_active, brand:brands(name), ' +
        'images:product_images(id, color_id, storage_path, position))',
    )
    .in('id', variantIds)

  if (error) throw error

  return ((data ?? []) as unknown as Row[])
    .filter((row) => row.product?.is_active === true)
    .map((row) => {
      const product = row.product!
      // Прев'ю — перше фото кольору цього варіанта, як і при додаванні у VariantSelector
      const image = getColorImages(product.images, row.color_id)[0]
      return {
        variant_id: row.id,
        product_id: product.id,
        name: product.name,
        brand_name: product.brand?.name ?? '',
        image_url: image ? productImageUrl(image.storage_path, 600) : '',
        size: Number(row.size),
        color: row.color?.name ?? '',
        // Як getVariantPrice: власна ціна варіанта або базова товару
        price: Number(row.price_override ?? product.base_price),
        stock: row.stock,
      }
    })
}
