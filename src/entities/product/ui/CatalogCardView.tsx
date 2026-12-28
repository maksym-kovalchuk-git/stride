import Link from 'next/link'

import { formatMoney } from '@/shared/lib/format'
import { productImageUrl } from '@/shared/lib/productImageUrl'

import type { CatalogCard } from '../model/types'

// Картка каталогу: один колір товару. Веде на сторінку саме цього кольору.
// Розпроданий колір — приглушений і з позначкою, а не прихований: його показує кінець списку
export function CatalogCardView({ card }: { card: CatalogCard }) {
  return (
    <Link href={`/product/${card.productSlug}/${card.colorSlug}`}>
      <div style={{ border: '1px solid #eee', padding: 16, opacity: card.inStock ? 1 : 0.5 }}>
        {card.coverPath ? (
          // eslint-disable-next-line @next/next/no-img-element -- готовий розмір 600 з публічного bucket'а
          <img
            src={productImageUrl(card.coverPath, 600)}
            alt={`${card.productName}, ${card.colorName}`}
            style={{ width: '100%', aspectRatio: '1 / 1', objectFit: 'cover' }}
          />
        ) : (
          <div aria-hidden style={{ width: '100%', aspectRatio: '1 / 1', background: '#f2f2f2' }} />
        )}
        <h3>{card.productName}</h3>
        <p>{card.brandName}</p>
        <p style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          {/* Кружечок — лише якщо в довіднику задано hex */}
          {card.colorHex && (
            <span
              aria-hidden
              style={{
                width: 12,
                height: 12,
                borderRadius: '50%',
                background: card.colorHex,
                border: '1px solid #ccc',
              }}
            />
          )}
          {card.colorName}
        </p>
        {/* Найнижча ціна серед розмірів. «від» — лише коли розміри кольору коштують по-різному
            (власна ціна варіанта); однакові ціни — просто ціна */}
        <p>
          {card.minPrice < card.maxPrice ? 'від ' : ''}
          {formatMoney(card.minPrice)}
        </p>
        {!card.inStock && <p style={{ color: '#c00', fontWeight: 600 }}>Немає в наявності</p>}
      </div>
    </Link>
  )
}
