import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import ReactMarkdown from 'react-markdown'

import { getProductBySlug } from '@/entities/product/api/getProductBySlug'
import { GENDER_LABELS, SEASON_LABELS } from '@/entities/product/model/attributes'
import { getColorImages, getColorOptions } from '@/entities/product/model/productImages'
import { ColorSwitcher } from '@/entities/product/ui/ColorSwitcher'
import { ProductGallery } from '@/entities/product/ui/ProductGallery'
import { VariantSelector } from '@/features/add-to-cart/ui/VariantSelector'

// Сторінка одного кольору товару: /product/<slug>/<color>. Кожен колір — окрема адреса
// (каталог веде на неї з картки кольору) і окрема сторінка для пошукових систем.
// Колір шукаємо серед кольорів варіантів цього товару: slug, що є в довіднику, але не в товарі, — 404

async function loadPage(slug: string, colorSlug: string) {
  // getProductBySlug обгорнутий у cache — generateMetadata і сторінка читають товар один раз
  const product = await getProductBySlug(slug)
  if (!product) return null
  const options = getColorOptions(product.variants)
  const current = options.find((option) => option.color.slug === colorSlug)
  if (!current) return null
  return { product, options, color: current.color }
}

export async function generateMetadata({ params }: PageProps<'/product/[slug]/[color]'>): Promise<Metadata> {
  const { slug, color } = await params
  const page = await loadPage(slug, color)
  if (!page) return {}
  return { title: `${page.product.name} — ${page.color.name}` }
}

const label = { padding: '8px 0', color: '#666' } as const
const value = { padding: '8px 0', fontWeight: 500 } as const

export default async function ProductColorPage({ params }: PageProps<'/product/[slug]/[color]'>) {
  const { slug, color: colorSlug } = await params
  const page = await loadPage(slug, colorSlug)
  if (!page) notFound()
  const { product, options, color } = page

  return (
    <div style={{ padding: 40, display: 'flex', gap: 40 }}>
      <div style={{ flex: 1 }}>
        {/* key за кольором: інша сторінка кольору — галерея знову з першого фото */}
        <ProductGallery
          key={color.id}
          images={getColorImages(product.images, color.id)}
          alt={`${product.name}, ${color.name}`}
        />
      </div>

      <div style={{ flex: 1 }}>
        <p style={{ color: '#666' }}>{product.brand.name}</p>
        <h1>{product.name}</h1>

        {/* key: перехід на інший колір скидає вибраний розмір */}
        <VariantSelector
          key={color.id}
          product={product}
          color={color}
          colorSwitcher={<ColorSwitcher productSlug={product.slug} options={options} currentColorId={color.id} />}
        />

        {/* Таблиця характеристик */}
        <table style={{ width: '100%', marginTop: 24, borderCollapse: 'collapse' }}>
          <tbody>
            <tr style={{ borderTop: '1px solid #eee' }}>
              <td style={label}>Бренд</td>
              <td style={value}>{product.brand.name}</td>
            </tr>
            <tr style={{ borderTop: '1px solid #eee' }}>
              <td style={label}>Категорія</td>
              <td style={value}>{product.category.name}</td>
            </tr>
            <tr style={{ borderTop: '1px solid #eee' }}>
              <td style={label}>Колір</td>
              <td style={value}>{color.name}</td>
            </tr>
            {product.gender && (
              <tr style={{ borderTop: '1px solid #eee' }}>
                <td style={label}>Стать</td>
                <td style={value}>{GENDER_LABELS[product.gender]}</td>
              </tr>
            )}
            {product.season && (
              <tr style={{ borderTop: '1px solid #eee' }}>
                <td style={label}>Сезон</td>
                <td style={value}>{SEASON_LABELS[product.season]}</td>
              </tr>
            )}
            {product.material && (
              <tr style={{ borderTop: '1px solid #eee', borderBottom: '1px solid #eee' }}>
                <td style={label}>Матеріал</td>
                <td style={value}>{product.material}</td>
              </tr>
            )}
          </tbody>
        </table>

        {/* Markdown-опис */}
        {product.description && (
          <div style={{ marginTop: 24 }}>
            <ReactMarkdown>{product.description}</ReactMarkdown>
          </div>
        )}
      </div>
    </div>
  )
}
