'use client'

import { startTransition, useActionState, useState, type SubmitEvent } from 'react'

import {
  GENDER_LABELS,
  PRODUCT_GENDERS,
  PRODUCT_SEASONS,
  SEASON_LABELS,
} from '@/entities/product/model/attributes'

import { saveProduct } from '../api/saveProduct'
import { slugify } from '@/shared/lib/slug'

import type { ProductFormValues, SaveProductState } from '../model/productForm'

const initialState: SaveProductState = { kind: 'idle' }

type Option = { id: string; name: string }

type Props = {
  initial: ProductFormValues
  // Чи є хоч один варіант із залишком > 0. Новий товар варіантів ще не має
  hasStock: boolean
  brands: Option[]
  categories: Option[]
}

const fieldStyle = { display: 'flex', flexDirection: 'column', gap: 4 } as const

// Спільна форма для створення (/admin/products/new) і редагування (/admin/products/[id])
export function ProductForm({ initial, hasStock, brands, categories }: Props) {
  const [state, formAction, pending] = useActionState(saveProduct, initialState)
  const isNew = !initial.id

  const [name, setName] = useState(initial.name)
  const [slug, setSlug] = useState(initial.slug)
  // Slug іде за назвою лише в новому товарі й лише поки адмін не змінив його сам.
  // Для наявного товару slug — частина адреси, яку могли вже поширити, тож сам не міняється
  const [slugTouched, setSlugTouched] = useState(!isNew)

  // Як в адмінці замовлень: не <form action>, щоб при помилці введене не стиралося
  function handleSubmit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault()
    const formData = new FormData(event.currentTarget)
    startTransition(() => formAction(formData))
  }

  return (
    <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 12, maxWidth: 560 }}>
      <input type="hidden" name="id" value={initial.id} />

      <label style={fieldStyle}>
        Назва
        <input
          name="name"
          value={name}
          maxLength={200}
          disabled={pending}
          onChange={(event) => {
            setName(event.target.value)
            if (!slugTouched) setSlug(slugify(event.target.value))
          }}
        />
      </label>

      <label style={fieldStyle}>
        Slug (адреса: /product/{slug || '…'})
        <input
          name="slug"
          value={slug}
          maxLength={120}
          disabled={pending}
          onChange={(event) => {
            setSlug(event.target.value)
            setSlugTouched(true)
          }}
        />
        {!isNew && <small>Зміна slug змінить адресу сторінки товару: старі посилання перестануть працювати.</small>}
      </label>

      <label style={fieldStyle}>
        Опис (Markdown)
        <textarea name="description" defaultValue={initial.description} rows={6} maxLength={5000} disabled={pending} />
      </label>

      <label style={fieldStyle}>
        Базова ціна, грн
        <input name="base_price" defaultValue={initial.base_price} inputMode="decimal" disabled={pending} />
      </label>

      <label style={fieldStyle}>
        Бренд
        <select name="brand_id" defaultValue={initial.brand_id} disabled={pending}>
          <option value="">— виберіть —</option>
          {brands.map((brand) => (
            <option key={brand.id} value={brand.id}>
              {brand.name}
            </option>
          ))}
        </select>
      </label>

      <label style={fieldStyle}>
        Категорія
        <select name="category_id" defaultValue={initial.category_id} disabled={pending}>
          <option value="">— виберіть —</option>
          {categories.map((category) => (
            <option key={category.id} value={category.id}>
              {category.name}
            </option>
          ))}
        </select>
      </label>

      <label style={fieldStyle}>
        Матеріал
        <input name="material" defaultValue={initial.material} maxLength={100} disabled={pending} />
      </label>

      <label style={fieldStyle}>
        Сезон
        <select name="season" defaultValue={initial.season} disabled={pending}>
          <option value="">— не вказано —</option>
          {PRODUCT_SEASONS.map((season) => (
            <option key={season} value={season}>
              {SEASON_LABELS[season]}
            </option>
          ))}
        </select>
      </label>

      <label style={fieldStyle}>
        Стать
        <select name="gender" defaultValue={initial.gender} disabled={pending}>
          <option value="">— не вказано —</option>
          {PRODUCT_GENDERS.map((gender) => (
            <option key={gender} value={gender}>
              {GENDER_LABELS[gender]}
            </option>
          ))}
        </select>
      </label>

      <label style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
        <input type="checkbox" name="is_active" defaultChecked={initial.is_active} disabled={pending} />
        Активний (видно покупцям у каталозі)
      </label>
      {/* Лише попередження, не заборона: заборону «активний без залишку» можна додати в базі пізніше */}
      {!hasStock && (
        <p style={{ color: '#b45309', margin: 0 }}>
          У товару немає варіантів у наявності: якщо зробити його активним, у каталозі його не можна
          буде купити.
        </p>
      )}

      <div>
        <button type="submit" disabled={pending}>
          {isNew ? 'Створити товар' : 'Зберегти'}
        </button>
      </div>

      <p aria-live="polite" style={{ minHeight: '1.5em', margin: 0 }}>
        {pending && 'Зберігаємо…'}
        {!pending && state.kind === 'error' && <span style={{ color: '#c00' }}>{state.message}</span>}
        {!pending && state.kind === 'ok' && 'Збережено'}
      </p>
    </form>
  )
}
