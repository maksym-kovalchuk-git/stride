import Link from 'next/link'

import type { ColorOption } from '../model/productImages'

type Props = {
  productSlug: string
  options: ColorOption[]
  currentColorId: string
}

// Кольори товару — посилання на сусідні сторінки: колір задає адреса, а не стан.
// Розпродані — у кінці, приглушені, але клікабельні: там є фото, і видно, що колір буває
export function ColorSwitcher({ productSlug, options, currentColorId }: Props) {
  return (
    <div style={{ marginBottom: 16 }}>
      <p style={{ fontWeight: 600, marginBottom: 8 }}>Колір</p>
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
        {options.map(({ color, inStock }) => {
          const current = color.id === currentColorId
          return (
            <Link
              key={color.id}
              href={`/product/${productSlug}/${color.slug}`}
              aria-current={current ? 'page' : undefined}
              // Перемикання кольору не кидає сторінку нагору: перемикач і розміри лишаються на місці
              scroll={false}
              style={{
                padding: '6px 12px',
                display: 'flex',
                alignItems: 'center',
                gap: 6,
                border: current ? '2px solid black' : '1px solid #ccc',
                opacity: inStock ? 1 : 0.5,
                color: 'inherit',
                textDecoration: 'none',
              }}
            >
              {/* Кружечок — лише якщо в довіднику задано hex (необов'язковий, 0019) */}
              {color.hex && (
                <span
                  aria-hidden
                  style={{ width: 12, height: 12, borderRadius: '50%', background: color.hex, border: '1px solid #ccc' }}
                />
              )}
              {color.name}
              {!inStock && <small>· немає в наявності</small>}
            </Link>
          )
        })}
      </div>
    </div>
  )
}
