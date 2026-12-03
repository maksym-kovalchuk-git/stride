import Link from 'next/link'
import { notFound } from 'next/navigation'
import { z } from 'zod'

import { getProductFormOptions } from '@/features/admin-products/api/getProductFormOptions'
import { getProductVariants } from '@/features/admin-products/api/getProductVariants'
import type { ProductFormValues } from '@/features/admin-products/model/productForm'
import { AddVariantForm } from '@/features/admin-products/ui/AddVariantForm'
import { EditVariantForm } from '@/features/admin-products/ui/EditVariantForm'
import { ProductForm } from '@/features/admin-products/ui/ProductForm'
import { VariantsTable } from '@/features/admin-products/ui/VariantsTable'
import { createClient } from '@/shared/lib/supabase/server'

// Редагування товару. Читання серверним клієнтом під RLS: адмін бачить і приховані товари
// ("Admins can manage products"). Під формою — варіанти з резервом, їх додавання, зміна й видалення

type ProductRow = {
  id: string
  name: string
  slug: string
  description: string | null
  base_price: number
  brand_id: string | null
  category_id: string | null
  material: string | null
  season: string | null
  gender: string | null
  is_active: boolean | null
}

export default async function AdminProductPage({ params, searchParams }: PageProps<'/admin/products/[id]'>) {
  const { id } = await params
  // Не uuid → 404: інакше Postgres кине помилку типу, і адмін побачить 500.
  // guid(), а не uuid(): засіяні вручну id товарів не відповідають RFC-версії, але Postgres їх приймає
  const parsedId = z.guid().safeParse(id)
  if (!parsedId.success) notFound()

  const supabase = await createClient()
  const [productResult, options, variants] = await Promise.all([
    supabase
      .from('products')
      .select('id, name, slug, description, base_price, brand_id, category_id, material, season, gender, is_active')
      .eq('id', parsedId.data)
      .maybeSingle(),
    getProductFormOptions(),
    // Неіснуючий товар дасть порожній список, а 404 нижче вирішує запит товару
    getProductVariants(parsedId.data),
  ])

  if (productResult.error) {
    console.error('admin product: failed to load product', productResult.error)
    throw new Error('Failed to load product')
  }
  const product = productResult.data as ProductRow | null
  if (!product) notFound()

  // ?variant=<id> відкриває форму редагування. Чужий, видалений чи кривий id — просто без форми:
  // шукаємо лише серед варіантів цього товару
  const variantParam = (await searchParams).variant
  const editedVariant =
    typeof variantParam === 'string' ? variants.find((variant) => variant.id === variantParam) : undefined

  // Значення форми — рядки; null з бази стає порожнім полем
  const initial: ProductFormValues = {
    id: product.id,
    name: product.name,
    slug: product.slug,
    description: product.description ?? '',
    base_price: String(product.base_price),
    brand_id: product.brand_id ?? '',
    category_id: product.category_id ?? '',
    material: product.material ?? '',
    season: product.season ?? '',
    gender: product.gender ?? '',
    // null — прихований: політика каталогу пускає лише is_active = true
    is_active: product.is_active === true,
  }

  return (
    <div>
      <Link href="/admin/products">← До списку</Link>
      <h1>{product.name}</h1>
      {product.is_active === true && (
        <p>
          <a href={`/product/${product.slug}`} target="_blank" rel="noopener noreferrer">
            Відкрити в каталозі
          </a>
        </p>
      )}
      <ProductForm
        // key за товаром: /admin/products/A → B — та сама сторінка, і без key форма лишила б
        // поля й повідомлення від товару A
        key={product.id}
        initial={initial}
        hasStock={variants.some((variant) => variant.stock > 0)}
        brands={options.brands}
        categories={options.categories}
      />

      <h2>Варіанти</h2>
      <VariantsTable productId={product.id} variants={variants} basePrice={Number(product.base_price)} />

      {editedVariant && (
        <>
          <h3>Змінити варіант</h3>
          {/* key: перехід ?variant=A → B — та сама сторінка; без key лишились би поля варіанта A */}
          <EditVariantForm key={editedVariant.id} productId={product.id} variant={editedVariant} />
        </>
      )}

      <h3>Новий варіант</h3>
      <AddVariantForm productId={product.id} colors={options.colors} />
    </div>
  )
}
