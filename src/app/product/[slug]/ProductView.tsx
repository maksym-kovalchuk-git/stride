'use client'

import { useState, type ReactNode } from 'react'

import { getColorImages, getUniqueColors } from '@/entities/product/model/productImages'
import type { ProductWithRelations } from '@/entities/product/model/types'
import { ProductGallery } from '@/entities/product/ui/ProductGallery'
import { VariantSelector } from '@/features/add-to-cart/ui/VariantSelector'

type Props = {
  product: ProductWithRelations
  // Серверна розмітка над вибором варіанта (бренд, назва, ціна) і під ним (характеристики, опис)
  header: ReactNode
  children: ReactNode
}

// Обраний колір спільний для галереї й вибору варіанта, тож живе тут, а не у VariantSelector
export function ProductView({ product, header, children }: Props) {
  const [selectedColorId, setSelectedColorId] = useState<string | null>(
    () => getUniqueColors(product.variants)[0]?.id ?? null,
  )
  const images = getColorImages(product.images, selectedColorId)

  return (
    <div style={{ padding: 40, display: 'flex', gap: 40 }}>
      <div style={{ flex: 1 }}>
        {/* key за кольором: новий колір — галерея знову з першого фото */}
        <ProductGallery key={selectedColorId} images={images} alt={product.name} />
      </div>

      <div style={{ flex: 1 }}>
        {header}
        <VariantSelector product={product} selectedColorId={selectedColorId} onSelectColor={setSelectedColorId} />
        {children}
      </div>
    </div>
  )
}
