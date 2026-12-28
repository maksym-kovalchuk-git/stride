import { notFound, redirect } from 'next/navigation'

import { getProductBySlug } from '@/entities/product/api/getProductBySlug'
import { getColorOptions } from '@/entities/product/model/productImages'

// /product/<slug> без кольору — редирект на сторінку кольору: перший у наявності, а якщо
// розпродано все — перший узагалі (порядок getColorOptions, як у перемикачі).
// Через цей редирект працюють старі посилання й «Відкрити в каталозі» з адмінки.
// redirect, а не permanentRedirect: перший колір змінюється разом із залишками
export default async function ProductPage({ params }: PageProps<'/product/[slug]'>) {
  const { slug } = await params
  const product = await getProductBySlug(slug)
  if (!product) notFound()

  const first = getColorOptions(product.variants)[0]
  // Товар без варіантів: показати нічого, і в каталозі його картки теж немає
  if (!first) notFound()

  redirect(`/product/${product.slug}/${first.color.slug}`)
}
