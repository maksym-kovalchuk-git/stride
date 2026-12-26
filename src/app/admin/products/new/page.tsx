import Link from 'next/link'

import { getProductFormOptions } from '@/features/admin-products/api/getProductFormOptions'
import { EMPTY_PRODUCT_FORM } from '@/features/admin-products/model/productForm'
import { ProductForm } from '@/features/admin-products/ui/ProductForm'

// Новий товар. Після створення серверна дія переводить на /admin/products/[id],
// де додаються варіанти й залишки
export default async function AdminNewProductPage() {
  const { brands, categories } = await getProductFormOptions()

  return (
    <div>
      <Link href="/admin/products">← До списку</Link>
      <h1>Новий товар</h1>
      <ProductForm initial={EMPTY_PRODUCT_FORM} hasStock={false} brands={brands} categories={categories} />
    </div>
  )
}
