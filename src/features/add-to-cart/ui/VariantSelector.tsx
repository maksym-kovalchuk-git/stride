'use client'

import { useMemo, useState, type ReactNode } from 'react'
import { useDispatch } from 'react-redux'

import { addItem } from '@/entities/cart/model/cartSlice'
import type { Color } from '@/entities/color/model/types'
import { getVariantPrice } from '@/entities/product/model/getVariantPrice'
import { getColorImages } from '@/entities/product/model/productImages'
import type { ProductWithRelations } from '@/entities/product/model/types'
import { formatMoney } from '@/shared/lib/format'
import { productImageUrl } from '@/shared/lib/productImageUrl'

type VariantSelectorProps = {
  product: ProductWithRelations
  // Колір задає адреса (/product/<slug>/<color>) — тут лише розміри цього кольору
  color: Color
  // Перемикач кольорів (серверні посилання) — між ціною й розмірами
  colorSwitcher?: ReactNode
}

// Ціна, розміри й «Додати в кошик» для одного кольору. Ціна тут, а не в шапці сторінки:
// після вибору розміру вона стає ціною саме цього варіанта, а розмір — стан цього компонента
export function VariantSelector({ product, color, colorSwitcher }: VariantSelectorProps) {
  const dispatch = useDispatch()

  const variants = useMemo(
    () => product.variants.filter((v) => v.color.id === color.id).sort((a, b) => a.size - b.size),
    [product.variants, color.id],
  )
  const prices = useMemo(() => variants.map((v) => getVariantPrice(v, product)), [variants, product])
  const minPrice = Math.min(...prices)
  // «від» — лише коли розміри цього кольору коштують по-різному
  const pricesDiffer = prices.some((price) => price !== minPrice)

  const [selectedSize, setSelectedSize] = useState<number | null>(null)
  const selectedVariant = variants.find((v) => v.size === selectedSize)

  const handleSizeClick = (size: number) => {
    // Повторний клік по вже обраному розміру — знімає вибір
    setSelectedSize((prev) => (prev === size ? null : size))
  }

  const handleAddToCart = () => {
    if (!selectedVariant) return

    // Прев'ю в кошику — перше фото цього кольору; немає фото — порожній рядок, кошик покаже заглушку
    const preview = getColorImages(product.images, color.id)[0]

    dispatch(
      addItem({
        variant_id: selectedVariant.id,
        product_id: product.id,
        name: product.name,
        brand_name: product.brand.name,
        image_url: preview ? productImageUrl(preview.storage_path, 600) : '',
        size: selectedVariant.size,
        // Знімок назви для показу в кошику, як і name товару
        color: color.name,
        price: getVariantPrice(selectedVariant, product),
        stock: selectedVariant.stock,
      }),
    )
  }

  const canAdd = selectedVariant !== undefined && selectedVariant.stock > 0

  return (
    <div>
      <p style={{ fontSize: 20, fontWeight: 600, marginBottom: 16 }}>
        {selectedVariant
          ? formatMoney(getVariantPrice(selectedVariant, product))
          : `${pricesDiffer ? 'від ' : ''}${formatMoney(minPrice)}`}
      </p>

      {colorSwitcher}

      <div style={{ marginBottom: 16 }}>
        <p style={{ fontWeight: 600, marginBottom: 8 }}>Розмір</p>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          {variants.map((variant) => {
            const available = variant.stock > 0
            return (
              <button
                key={variant.id}
                onClick={() => handleSizeClick(variant.size)}
                disabled={!available}
                style={{
                  padding: '6px 12px',
                  border: selectedSize === variant.size ? '2px solid black' : '1px solid #ccc',
                  opacity: available ? 1 : 0.4,
                  cursor: available ? 'pointer' : 'not-allowed',
                }}
              >
                {variant.size}
              </button>
            )
          })}
        </div>
      </div>

      {selectedVariant && (
        <p style={{ marginBottom: 12, color: selectedVariant.stock > 0 ? 'green' : 'red' }}>
          {selectedVariant.stock > 0 ? `В наявності: ${selectedVariant.stock} шт.` : 'Немає в наявності'}
        </p>
      )}
      {/* Увесь колір розпродано — пояснюємо, чому кнопка неактивна */}
      {variants.every((v) => v.stock === 0) && (
        <p style={{ marginBottom: 12, color: '#c00' }}>Цього кольору немає в наявності</p>
      )}

      <button
        onClick={handleAddToCart}
        disabled={!canAdd}
        style={{
          padding: '12px 24px',
          background: canAdd ? 'black' : '#ccc',
          color: 'white',
          border: 'none',
          cursor: canAdd ? 'pointer' : 'not-allowed',
        }}
      >
        Додати в кошик
      </button>
    </div>
  )
}
