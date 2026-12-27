import Link from 'next/link'
import { notFound } from 'next/navigation'
import { z } from 'zod'

import { getProductFormOptions } from '@/features/admin-products/api/getProductFormOptions'
import { getProductImages } from '@/features/admin-products/api/getProductImages'
import { getProductVariants } from '@/features/admin-products/api/getProductVariants'
import { getStockMovements } from '@/features/admin-products/api/getStockMovements'
import type { ProductFormValues } from '@/features/admin-products/model/productForm'
import { AddVariantForm } from '@/features/admin-products/ui/AddVariantForm'
import { AdjustStockForm } from '@/features/admin-products/ui/AdjustStockForm'
import { ColorImagesManager } from '@/features/admin-products/ui/ColorImagesManager'
import { EditVariantForm } from '@/features/admin-products/ui/EditVariantForm'
import { ProductForm } from '@/features/admin-products/ui/ProductForm'
import { StockMovementsTable } from '@/features/admin-products/ui/StockMovementsTable'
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
  const [productResult, options, variants, images] = await Promise.all([
    supabase
      .from('products')
      .select('id, name, slug, description, base_price, brand_id, category_id, material, season, gender, is_active')
      .eq('id', parsedId.data)
      .maybeSingle(),
    getProductFormOptions(),
    // Неіснуючий товар дасть порожній список, а 404 нижче вирішує запит товару
    getProductVariants(parsedId.data),
    getProductImages(parsedId.data),
  ])

  if (productResult.error) {
    console.error('admin product: failed to load product', productResult.error)
    throw new Error('Failed to load product')
  }
  const product = productResult.data as ProductRow | null
  if (!product) notFound()

  // ?variant=<id> відкриває форму редагування. Чужий, видалений чи кривий id — просто без форми:
  // шукаємо лише серед варіантів цього товару
  // ?stock=<id> — так само: форма руху складу й журнал варіанта
  const query = await searchParams
  const findVariant = (param: string | string[] | undefined) =>
    typeof param === 'string' ? variants.find((variant) => variant.id === param) : undefined
  const editedVariant = findVariant(query.variant)
  const stockVariant = findVariant(query.stock)
  // Журнал — лише для відкритого варіанта, і id уже звірений зі списком цього товару
  const movements = stockVariant ? await getStockMovements(stockVariant.id) : []

  // Блоки фото — за кольорами варіантів. Плюс кольори, у яких фото лишились, а варіантів уже немає
  // (видалили останній): інакше ці фото не було б як прибрати. Назви — з довідника кольорів
  const variantColorIds = new Set(variants.map((variant) => variant.colorId))
  const colorNames = new Map(options.colors.map((color) => [color.id, color.name]))
  const imageColorIds = [...new Set([...variantColorIds, ...images.map((image) => image.colorId)])]
  const colorBlocks = imageColorIds
    .map((colorId) => ({
      colorId,
      colorName: colorNames.get(colorId) ?? colorId.slice(0, 8),
      hasVariants: variantColorIds.has(colorId),
      images: images.filter((image) => image.colorId === colorId),
    }))
    .sort((a, b) => a.colorName.localeCompare(b.colorName, 'uk'))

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
      <p style={{ display: 'flex', gap: 16 }}>
        {product.is_active === true && (
          <a href={`/product/${product.slug}`} target="_blank" rel="noopener noreferrer">
            Відкрити в каталозі
          </a>
        )}
        {/* Лише записи самого товару; зміни варіантів і фото — окремі об'єкти журналу */}
        <Link href={`/admin/logs?entity=products&entity_id=${product.id}`}>Історія змін</Link>
      </p>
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

      {stockVariant && (
        <>
          <h3>
            Залишок: {stockVariant.size}, {stockVariant.colorName} ({stockVariant.sku})
          </h3>
          {/* key: перехід ?stock=A → B — без нього лишились би поля й «Готово» від варіанта A */}
          <AdjustStockForm key={stockVariant.id} productId={product.id} variant={stockVariant} />
          <h4>Журнал руху</h4>
          <StockMovementsTable movements={movements} />
          <p>
            <Link href={`/admin/products/${product.id}`}>Закрити</Link>
          </p>
        </>
      )}

      {editedVariant && (
        <>
          <h3>Змінити варіант</h3>
          {/* key: перехід ?variant=A → B — та сама сторінка; без key лишились би поля варіанта A */}
          <EditVariantForm key={editedVariant.id} productId={product.id} variant={editedVariant} />
        </>
      )}

      <h3>Новий варіант</h3>
      <AddVariantForm productId={product.id} colors={options.colors} />

      <h2>Фото</h2>
      {colorBlocks.length === 0 ? (
        <p>Фото додаються до кольору: спершу створіть варіант.</p>
      ) : (
        colorBlocks.map((block) => (
          <ColorImagesManager
            // key за кольором: інакше стан блоку (помилки, прогрес) переїхав би на інший колір
            key={block.colorId}
            productId={product.id}
            colorId={block.colorId}
            colorName={block.colorName}
            images={block.images}
            hasVariants={block.hasVariants}
          />
        ))
      )}
    </div>
  )
}
