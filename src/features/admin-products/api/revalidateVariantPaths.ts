import 'server-only'

import { revalidatePath } from 'next/cache'

// Спільне для saveVariant і deleteVariant: варіант видно в адмінці (сторінка товару й сума
// залишків у списку), у каталозі (розміри, кольори, наявність) і на сторінці товару
export function revalidateVariantPaths(productId: string) {
  revalidatePath('/admin/products')
  revalidatePath(`/admin/products/${productId}`)
  revalidatePath('/catalog')
  revalidatePath('/product/[slug]', 'layout')
}
