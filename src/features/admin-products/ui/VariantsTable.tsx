import Link from 'next/link'

import { formatMoney } from '@/shared/lib/format'

import type { AdminVariant } from '../api/getProductVariants'
import { DeleteVariantButton } from './DeleteVariantButton'

type Props = {
  productId: string
  variants: AdminVariant[]
  basePrice: number
}

// Мінімальні стилі, щоб колонки не злипались
const cell = { padding: '4px 12px', textAlign: 'left' } as const
const num = { ...cell, textAlign: 'right' } as const

// Варіанти товару для звірки складу. Залишок і журнал — за ?stock=<id>, зміна SKU й ціни —
// за ?variant=<id>, видалення — лише порожніх
export function VariantsTable({ productId, variants, basePrice }: Props) {
  if (variants.length === 0) return <p>Варіантів ще немає</p>

  // Розмір, потім колір. У JS: сортувати запит за колонкою вбудованої таблиці colors незручно
  const sorted = [...variants].sort(
    (a, b) => a.size - b.size || a.colorName.localeCompare(b.colorName, 'uk'),
  )

  return (
    <table style={{ borderCollapse: 'collapse' }}>
      <thead>
        <tr>
          <th style={cell}>Розмір</th>
          <th style={cell}>Колір</th>
          <th style={cell}>SKU</th>
          <th style={num}>Ціна</th>
          <th style={num}>У продажу</th>
          <th style={num}>Зарезервовано</th>
          <th style={num}>Має бути на полиці</th>
          <th style={cell} />
        </tr>
      </thead>
      <tbody>
        {sorted.map((variant) => {
          // Немає ні в продажу, ні в замовленнях — на полиці теж нічого
          const empty = variant.stock === 0 && variant.reserved === 0
          return (
            <tr key={variant.id} style={empty ? { opacity: 0.5 } : undefined}>
              <td style={cell}>{variant.size}</td>
              <td style={cell}>{variant.colorName}</td>
              <td style={cell}>{variant.sku}</td>
              <td style={num}>
                {formatMoney(variant.priceOverride ?? basePrice)}
                {variant.priceOverride !== null && <small> (власна)</small>}
              </td>
              <td style={num}>{variant.stock}</td>
              <td style={num}>{variant.reserved}</td>
              {/* Це число звіряють з полицею при перерахунку */}
              <td style={num}>{variant.stock + variant.reserved}</td>
              <td style={cell}>
                {/* flex усередині, а не на td: display: flex на клітинці виводить її з таблиці */}
                <div style={{ display: 'flex', gap: 8, alignItems: 'start' }}>
                  <Link href={`/admin/products/${productId}?stock=${variant.id}`}>Залишок</Link>
                  <Link href={`/admin/products/${productId}?variant=${variant.id}`}>Змінити</Link>
                  {/* Пари на складі — спершу списати коригуванням; база (0020) теж не дасть */}
                  {variant.stock === 0 && (
                    <DeleteVariantButton
                      productId={productId}
                      variantId={variant.id}
                      label={`${variant.size} ${variant.colorName} (${variant.sku})`}
                    />
                  )}
                </div>
              </td>
            </tr>
          )
        })}
      </tbody>
    </table>
  )
}
