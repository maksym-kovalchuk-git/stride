'use client'

import { useState } from 'react'

import { productImageUrl } from '@/shared/lib/productImageUrl'

import type { ProductImage } from '../model/types'

type Props = {
  // Фото одного кольору, уже за position
  images: ProductImage[]
  alt: string
}

// Велике фото й мініатюри під ним. Батько ставить key за кольором: зміна кольору — знову перше фото
export function ProductGallery({ images, alt }: Props) {
  const [index, setIndex] = useState(0)
  // Захист від індексу за межами, якщо фото стало менше без зміни key
  const current = images[Math.min(index, images.length - 1)]

  if (!current) {
    return (
      <div
        style={{
          aspectRatio: '1 / 1',
          background: '#f2f2f2',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          color: '#999',
        }}
      >
        Фото незабаром
      </div>
    )
  }

  return (
    <div>
      {/* eslint-disable-next-line @next/next/no-img-element -- готові розміри з публічного bucket'а */}
      <img
        src={productImageUrl(current.storage_path, 1600)}
        alt={alt}
        style={{ width: '100%', aspectRatio: '1 / 1', objectFit: 'contain', background: '#fafafa' }}
      />
      {images.length > 1 && (
        <div style={{ display: 'flex', gap: 8, marginTop: 8, flexWrap: 'wrap' }}>
          {images.map((image, i) => (
            <button
              key={image.id}
              type="button"
              onClick={() => setIndex(i)}
              aria-label={`Фото ${i + 1}`}
              aria-current={image.id === current.id}
              style={{
                padding: 0,
                border: image.id === current.id ? '2px solid black' : '1px solid #ddd',
                cursor: 'pointer',
                background: 'none',
              }}
            >
              {/* eslint-disable-next-line @next/next/no-img-element -- мініатюра 600 з bucket'а */}
              <img
                src={productImageUrl(image.storage_path, 600)}
                alt=""
                style={{ width: 72, height: 72, objectFit: 'cover', display: 'block' }}
              />
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
