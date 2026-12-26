'use client'

import { useState, useMemo } from 'react'
import { useDispatch } from 'react-redux'

import type { ProductWithRelations } from '@/entities/product/model/types'
import { getVariantPrice } from '@/entities/product/model/getVariantPrice'
import { getColorImages, getUniqueColors } from '@/entities/product/model/productImages'
import { productImageUrl } from '@/shared/lib/productImageUrl'

import { addItem } from '@/entities/cart/model/cartSlice'

type VariantSelectorProps = {
  product: ProductWithRelations
  // Обраний колір тримає батько: за ним же галерея показує фото кольору
  selectedColorId: string | null
  onSelectColor: (colorId: string) => void
}

export function VariantSelector({ product, selectedColorId, onSelectColor }: VariantSelectorProps) {
  const variants = product.variants
  const dispatch = useDispatch()

  const uniqueSizes = useMemo(
    () => [...new Set(variants.map((v) => v.size))].sort((a, b) => a - b),
    [variants]
  )
  const uniqueColors = useMemo(() => getUniqueColors(variants), [variants])

  const [selectedSize, setSelectedSize] = useState<number | null>(null)

  const selectedVariant = variants.find(
    (v) => v.size === selectedSize && v.color.id === selectedColorId
  )

  const isSizeAvailable = (size: number) =>
    variants.some(
      (v) => v.size === size && (!selectedColorId || v.color.id === selectedColorId) && v.stock > 0
    )

  const isColorAvailable = (colorId: string) =>
    variants.some((v) => v.color.id === colorId && v.stock > 0)

  const handleSizeClick = (size: number) => {
    // Повторний клік по вже обраному розміру — знімає вибір
    setSelectedSize((prev) => (prev === size ? null : size))
  }

  const handleColorClick = (colorId: string) => {
    // Колір завжди має бути обраним — повторний клік нічого не знімає,
    // лише перемикання на інший колір скидає розмір
    if (colorId === selectedColorId) return
    onSelectColor(colorId)
    setSelectedSize(null)
  }

  const handleAddToCart = () => {
    if (!selectedVariant) return

    // Прев'ю в кошику — перше фото кольору цього варіанта; немає фото — порожній рядок, кошик покаже заглушку
    const preview = getColorImages(product.images, selectedVariant.color.id)[0]

    const cartItem = {
      variant_id: selectedVariant.id,
      product_id: product.id,
      name: product.name,
      brand_name: product.brand.name,
      image_url: preview ? productImageUrl(preview.storage_path, 600) : '',
      size: selectedVariant.size,
      // Знімок назви для показу в кошику, як і name товару. Старі кошики з 'black' показуються як були
      color: selectedVariant.color.name,
      price: getVariantPrice(selectedVariant, product),
      stock: selectedVariant.stock,
    }

    dispatch(addItem(cartItem))
  }

  return (
    <div>
      <div style={{ marginBottom: 16 }}>
        <p style={{ fontWeight: 600, marginBottom: 8 }}>Колір</p>
        <div style={{ display: 'flex', gap: 8 }}>
          {uniqueColors.map((color) => (
            <button
              key={color.id}
              onClick={() => handleColorClick(color.id)}
              disabled={!isColorAvailable(color.id)}
              style={{
                padding: '6px 12px',
                display: 'flex',
                alignItems: 'center',
                gap: 6,
                border: selectedColorId === color.id ? '2px solid black' : '1px solid #ccc',
                opacity: isColorAvailable(color.id) ? 1 : 0.4,
                cursor: isColorAvailable(color.id) ? 'pointer' : 'not-allowed',
              }}
            >
              {/* Кружечок — лише якщо в довіднику задано hex (необов'язковий, 0019) */}
              {color.hex && (
                <span
                  aria-hidden
                  style={{
                    width: 12,
                    height: 12,
                    borderRadius: '50%',
                    background: color.hex,
                    border: '1px solid #ccc',
                  }}
                />
              )}
              {color.name}
            </button>
          ))}
        </div>
      </div>

      <div style={{ marginBottom: 16 }}>
        <p style={{ fontWeight: 600, marginBottom: 8 }}>Розмір</p>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          {uniqueSizes.map((size) => (
            <button
              key={size}
              onClick={() => handleSizeClick(size)}
              disabled={!isSizeAvailable(size)}
              style={{
                padding: '6px 12px',
                border: selectedSize === size ? '2px solid black' : '1px solid #ccc',
                opacity: isSizeAvailable(size) ? 1 : 0.4,
                cursor: isSizeAvailable(size) ? 'pointer' : 'not-allowed',
              }}
            >
              {size}
            </button>
          ))}
        </div>
      </div>

      {selectedVariant && (
        <p style={{ marginBottom: 12, color: selectedVariant.stock > 0 ? 'green' : 'red' }}>
          {selectedVariant.stock > 0
            ? `В наявності: ${selectedVariant.stock} шт.`
            : 'Немає в наявності'}
        </p>
      )}

      <button
        onClick={handleAddToCart}
        disabled={!selectedVariant || selectedVariant.stock === 0}
        style={{
          padding: '12px 24px',
          background: selectedVariant && selectedVariant.stock > 0 ? 'black' : '#ccc',
          color: 'white',
          border: 'none',
          cursor: selectedVariant && selectedVariant.stock > 0 ? 'pointer' : 'not-allowed',
        }}
      >
        Додати в кошик
      </button>
    </div>
  )
}
